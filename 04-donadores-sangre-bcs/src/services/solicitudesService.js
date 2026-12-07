// Solicitudes de sangre y su flujo de moderación.
//
//   pendiente ──(supervisor acepta)──▶ verificada  → visible en Inicio
//       └──────(supervisor rechaza)──▶ rechazada   → no se publica
//   verificada ─(meta cubierta, supervisor la cierra)──▶ completada → sale de Inicio
//   Cualquier solicitud puede eliminarse (baja definitiva).
//
// Contrato REST previsto (con VITE_API_URL configurada):
//   GET    /solicitudes?estado=verificada   lista pública
//   GET    /solicitudes?estado=pendiente    lista para el supervisor
//   GET    /solicitudes/:id                 detalle completo (supervisor)
//   POST   /solicitudes                     crea (con el paciente anidado)
//   PUT    /solicitudes/:id                 actualiza / verifica / rechaza
//   DELETE /solicitudes/:id                 elimina
// La API puede devolver las relaciones anidadas (paciente, hospital) o solo
// las llaves foráneas; mapSolicitud acepta ambas formas.
// Sin API (o si falla) se usa el respaldo local (localDb.js).
//
// PRIVACIDAD (LFPDPPP / NOM-253): el teléfono de contacto y el comprobante
// médico solo salen de este servicio en las funciones de supervisor. La
// lista pública los elimina aquí mismo, no en la vista.

import { api, isApiEnabled } from "./apiClient.js";
import * as localDb from "./localDb.js";
import { URGENCIAS, TIPOS_SANGRE, COMPONENTES, ESTADOS, MAX_UNIDADES } from "../utils/constants.js";
import { percent } from "../utils/format.js";

export { ESTADOS };

const byId = (rows = []) => new Map(rows.map((row) => [String(row.id), row]));

/** Fila de BD/API → modelo completo (incluye datos sensibles). */
export function mapSolicitud(row, lookups = {}) {
  const paciente = row.paciente ?? lookups.pacientes?.get(String(row.paciente_id)) ?? {};
  const hospital = row.hospital ?? lookups.hospitales?.get(String(row.hospital_id)) ?? {};
  const municipio =
    hospital.municipio ?? lookups.municipios?.get(String(hospital.municipio_id)) ?? { nombre: row.municipio ?? "" };
  const requeridas = Number(row.unidades_requeridas);
  const reunidas = Number(row.unidades_reunidas);

  return {
    id: row.id,
    estado: row.estado,
    verificada: row.estado === ESTADOS.VERIFICADA,
    tipoSangre: row.tipo_sangre,
    urgencia: row.urgencia,
    motivo: row.motivo,
    componente: row.componente,
    unidadesRequeridas: requeridas,
    unidadesReunidas: reunidas,
    porcentaje: percent(reunidas, requeridas),
    metaCubierta: requeridas > 0 && reunidas >= requeridas,
    creadaEn: row.creada_en,
    actualizadaEn: row.actualizada_en,
    verificadaEn: row.verificada_en ?? null,
    pacienteId: row.paciente_id ?? paciente.id,
    paciente: paciente.nombre_completo ?? "",
    hospitalId: row.hospital_id ?? hospital.id,
    hospital: hospital.nombre ?? "",
    horario: hospital.horario ?? "",
    municipio: typeof municipio === "string" ? municipio : municipio.nombre,
    // Sensibles: solo supervisor
    telefono: row.telefono_contacto ?? "",
    comprobante: row.comprobante ?? null,
    motivoRechazo: row.motivo_rechazo ?? "",
  };
}

/** Quita los datos que el público no debe ver. */
function soloPublico({ telefono, comprobante, motivoRechazo, ...publico }) {
  return publico;
}

/** Críticas primero; dentro de cada nivel, las más recientes. */
export const ordenarSolicitudes = (lista) =>
  [...lista].sort(
    (a, b) =>
      (URGENCIAS[a.urgencia]?.orden ?? 99) - (URGENCIAS[b.urgencia]?.orden ?? 99) ||
      Date.parse(b.creadaEn) - Date.parse(a.creadaEn),
  );

async function localLookups() {
  const db = await localDb.loadDb();
  return {
    db,
    lookups: { pacientes: byId(db.pacientes), hospitales: byId(db.hospitales), municipios: byId(db.municipios) },
  };
}

async function listar(estado) {
  if (isApiEnabled()) {
    try {
      // cache: el listado no trae teléfono ni comprobante, puede guardarse para usarlo sin conexión
      const rows = await api.get(`/solicitudes?estado=${encodeURIComponent(estado)}`, { cache: true });
      return ordenarSolicitudes(rows.map((row) => mapSolicitud(row)));
    } catch (error) {
      console.warn("API no disponible, se usan los datos locales:", error.message);
    }
  }
  const { db, lookups } = await localLookups();
  return ordenarSolicitudes(db.solicitudes.filter((s) => s.estado === estado).map((s) => mapSolicitud(s, lookups)));
}

/** Muro público de Inicio: solo verificadas y sin datos sensibles. */
export async function getSolicitudesPublicas() {
  return (await listar(ESTADOS.VERIFICADA)).map(soloPublico);
}

/** Supervisor: verificadas con todos los datos. */
export const getSolicitudesVerificadas = () => listar(ESTADOS.VERIFICADA);

/** Supervisor: solicitudes por revisar (las más antiguas primero: se atienden en orden). */
export async function getSolicitudesPendientes() {
  const lista = await listar(ESTADOS.PENDIENTE);
  return lista.sort((a, b) => Date.parse(a.creadaEn) - Date.parse(b.creadaEn));
}

/** Supervisor: detalle completo de una solicitud. */
export async function getSolicitud(id) {
  if (isApiEnabled()) {
    try {
      return mapSolicitud(await api.get(`/solicitudes/${encodeURIComponent(id)}`));
    } catch (error) {
      if (error.status === 404) return null;
      console.warn("API no disponible, se usan los datos locales:", error.message);
    }
  }
  const { db, lookups } = await localLookups();
  const row = db.solicitudes.find((s) => String(s.id) === String(id));
  return row ? mapSolicitud(row, lookups) : null;
}

/** Indicadores del panel de supervisor (sobre las solicitudes publicadas). */
export function calcularKpis(lista) {
  return {
    activas: lista.length,
    criticas: lista.filter((s) => s.urgencia === "critica").length,
    faltantes: lista.reduce((total, s) => total + Math.max(0, s.unidadesRequeridas - s.unidadesReunidas), 0),
  };
}

/* ───────────── Validación ───────────── */

export const TELEFONO_REGEX = /^\d{3}-\d{3}-\d{4}$/;

/** "6121234567" o "612 123 4567" → "612-123-4567" */
export function formatearTelefono(valor) {
  const d = String(valor ?? "").replace(/\D/g, "").slice(0, 10);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}-${d.slice(3)}`;
  return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
}

function validar({ paciente, solicitud }, { edicion = false } = {}) {
  const errores = [];
  const nombre = String(paciente?.nombre_completo ?? "").trim();
  if (nombre.length < 3 || nombre.length > 80) errores.push("Escribe el nombre completo del paciente (3 a 80 caracteres).");
  if (!TIPOS_SANGRE.includes(paciente?.tipo_sangre)) errores.push("Selecciona el tipo de sangre.");
  if (!COMPONENTES.includes(solicitud.componente)) errores.push("Selecciona el componente requerido.");

  const requeridas = Number(solicitud.unidades_requeridas);
  if (!Number.isInteger(requeridas) || requeridas < 1 || requeridas > MAX_UNIDADES) {
    errores.push(`Las unidades necesarias deben ser un número entre 1 y ${MAX_UNIDADES}.`);
  }
  if ("unidades_reunidas" in solicitud) {
    const reunidas = Number(solicitud.unidades_reunidas);
    if (!Number.isInteger(reunidas) || reunidas < 0 || reunidas > requeridas) {
      errores.push("Las unidades reunidas deben estar entre 0 y las unidades necesarias.");
    }
  }
  if (!solicitud.hospital_id) errores.push("Selecciona el hospital.");
  const motivo = String(solicitud.motivo ?? "").trim();
  if (motivo.length < 3 || motivo.length > 120) errores.push("Indica para qué se requiere la sangre (3 a 120 caracteres).");
  if (!URGENCIAS[solicitud.urgencia]) errores.push("Selecciona el nivel de urgencia.");
  if (!TELEFONO_REGEX.test(solicitud.telefono_contacto ?? "")) errores.push("El teléfono debe tener 10 dígitos (612-000-0000).");
  if (!edicion && !solicitud.comprobante?.dataUrl) errores.push("Adjunta la foto de la solicitud u orden del banco de sangre.");

  if (errores.length) throw new Error(errores.join(" "));
  return { nombre_completo: nombre.replace(/\s+/g, " "), tipo_sangre: paciente.tipo_sangre, motivo };
}

const ahora = () => new Date().toISOString();

/* ───────────── Escritura ───────────── */

/**
 * Registra una solicitud desde el formulario. Siempre queda PENDIENTE de
 * revisión, la envíe quien la envíe.
 * @param {{paciente: {nombre_completo, tipo_sangre}, solicitud: object}} datos
 */
export async function registrarSolicitud(datos) {
  const limpio = validar(datos);
  const paciente = { nombre_completo: limpio.nombre_completo, tipo_sangre: limpio.tipo_sangre };
  const solicitud = {
    hospital_id: datos.solicitud.hospital_id,
    tipo_sangre: limpio.tipo_sangre,
    urgencia: datos.solicitud.urgencia,
    motivo: limpio.motivo,
    componente: datos.solicitud.componente,
    unidades_requeridas: Number(datos.solicitud.unidades_requeridas),
    unidades_reunidas: 0,
    telefono_contacto: datos.solicitud.telefono_contacto,
    comprobante: datos.solicitud.comprobante,
    estado: ESTADOS.PENDIENTE,
    creada_en: ahora(),
    actualizada_en: ahora(),
  };

  if (isApiEnabled()) return mapSolicitud(await api.post("/solicitudes", { ...solicitud, paciente }));

  const nuevoPaciente = await localDb.insert("pacientes", paciente);
  try {
    const fila = await localDb.insert("solicitudes", { ...solicitud, paciente_id: nuevoPaciente.id });
    return (await getSolicitud(fila.id)) ?? mapSolicitud(fila);
  } catch (error) {
    await localDb.remove("pacientes", nuevoPaciente.id).catch(() => {}); // no dejar pacientes huérfanos
    throw error;
  }
}

/** Supervisor: edita datos del paciente y de la solicitud (no cambia el estado). */
export async function actualizarSolicitud(id, datos) {
  const actual = await getSolicitud(id);
  if (!actual) throw new Error("La solicitud ya no existe.");
  const limpio = validar(datos, { edicion: true });
  const paciente = { nombre_completo: limpio.nombre_completo, tipo_sangre: limpio.tipo_sangre };
  const cambios = {
    hospital_id: datos.solicitud.hospital_id,
    tipo_sangre: limpio.tipo_sangre,
    urgencia: datos.solicitud.urgencia,
    motivo: limpio.motivo,
    componente: datos.solicitud.componente,
    unidades_requeridas: Number(datos.solicitud.unidades_requeridas),
    unidades_reunidas: Number(datos.solicitud.unidades_reunidas ?? actual.unidadesReunidas),
    telefono_contacto: datos.solicitud.telefono_contacto,
    ...(datos.solicitud.comprobante !== undefined && { comprobante: datos.solicitud.comprobante }),
    actualizada_en: ahora(),
  };

  if (isApiEnabled()) {
    return mapSolicitud(await api.put(`/solicitudes/${encodeURIComponent(id)}`, { ...cambios, paciente }));
  }
  await localDb.update("pacientes", actual.pacienteId, paciente);
  await localDb.update("solicitudes", id, cambios);
  return getSolicitud(id);
}

async function cambiarEstado(id, cambios) {
  const fila = { ...cambios, actualizada_en: ahora() };
  if (isApiEnabled()) return mapSolicitud(await api.put(`/solicitudes/${encodeURIComponent(id)}`, fila));
  await localDb.update("solicitudes", id, fila);
  return getSolicitud(id);
}

/** Supervisor: aprueba la solicitud → se publica en Inicio. */
export const verificarSolicitud = (id) =>
  cambiarEstado(id, { estado: ESTADOS.VERIFICADA, verificada_en: ahora(), motivo_rechazo: null });

/** Supervisor: rechaza la solicitud con un motivo opcional. */
export const rechazarSolicitud = (id, motivo = "") =>
  cambiarEstado(id, {
    estado: ESTADOS.RECHAZADA,
    motivo_rechazo: String(motivo).trim().slice(0, 200) || null,
    rechazada_en: ahora(),
  });

/**
 * Supervisor: fija las unidades reunidas (botones − / +). El valor se acota a
 * 0…unidades_requeridas y se guarda con PUT /solicitudes/:id o en localStorage.
 */
export async function actualizarUnidadesReunidas(id, valor) {
  const actual = await getSolicitud(id);
  if (!actual) throw new Error("La solicitud ya no existe.");
  const n = Math.round(Number(valor));
  if (!Number.isFinite(n)) throw new Error("Cantidad de unidades no válida.");
  const reunidas = Math.min(actual.unidadesRequeridas, Math.max(0, n));
  if (reunidas === actual.unidadesReunidas) return actual;
  return cambiarEstado(id, { unidades_reunidas: reunidas });
}

/** Supervisor: cierra una solicitud con la meta cubierta → deja de mostrarse en Inicio. */
export async function completarSolicitud(id) {
  const actual = await getSolicitud(id);
  if (!actual) throw new Error("La solicitud ya no existe.");
  if (!actual.metaCubierta) throw new Error("Solo puedes completar una solicitud cuando su meta está cubierta.");
  return cambiarEstado(id, { estado: ESTADOS.COMPLETADA, completada_en: ahora() });
}

/** Supervisor: baja definitiva (borra la solicitud y el paciente si queda sin solicitudes). */
export async function eliminarSolicitud(id) {
  if (isApiEnabled()) {
    await api.delete(`/solicitudes/${encodeURIComponent(id)}`);
    return;
  }
  const db = await localDb.loadDb();
  const fila = db.solicitudes.find((s) => String(s.id) === String(id));
  if (!fila) throw new Error("La solicitud ya no existe.");
  await localDb.remove("solicitudes", id);
  const otras = (await localDb.loadDb()).solicitudes.some((s) => String(s.paciente_id) === String(fila.paciente_id));
  if (!otras) await localDb.remove("pacientes", fila.paciente_id).catch(() => {});
}
