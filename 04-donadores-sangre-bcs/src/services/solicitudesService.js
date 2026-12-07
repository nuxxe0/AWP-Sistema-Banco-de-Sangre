// Solicitudes de sangre.
//
// Contrato REST previsto (con VITE_API_URL configurada):
//   GET  /solicitudes?estado=activa  → lista de solicitudes
//   POST /solicitudes                → crea una solicitud
//   PUT  /solicitudes/:id            → actualiza una solicitud
// La API puede devolver las relaciones anidadas (paciente, hospital) o solo
// las llaves foráneas; mapSolicitud acepta ambas formas.
// Sin API (o si falla) se usa el respaldo local (localDb.js).

import { api, isApiEnabled } from "./apiClient.js";
import * as localDb from "./localDb.js";
import { URGENCIAS, TIPOS_SANGRE, COMPONENTES } from "../utils/constants.js";
import { percent } from "../utils/format.js";

const byId = (rows = []) => new Map(rows.map((row) => [String(row.id), row]));

/** Fila de BD/API → modelo que usan las vistas. */
export function mapSolicitud(row, lookups = {}) {
  const paciente = row.paciente ?? lookups.pacientes?.get(String(row.paciente_id)) ?? {};
  const hospital = row.hospital ?? lookups.hospitales?.get(String(row.hospital_id)) ?? {};
  const municipio =
    hospital.municipio ?? lookups.municipios?.get(String(hospital.municipio_id)) ?? { nombre: row.municipio ?? "" };

  return {
    id: row.id,
    tipoSangre: row.tipo_sangre,
    urgencia: row.urgencia,
    motivo: row.motivo,
    componente: row.componente,
    unidadesRequeridas: Number(row.unidades_requeridas),
    unidadesReunidas: Number(row.unidades_reunidas),
    porcentaje: percent(Number(row.unidades_reunidas), Number(row.unidades_requeridas)),
    verificada: Boolean(row.verificada),
    estado: row.estado,
    creadaEn: row.creada_en,
    pacienteId: row.paciente_id ?? paciente.id,
    paciente: paciente.nombre_completo ?? "",
    hospitalId: row.hospital_id ?? hospital.id,
    hospital: hospital.nombre ?? "",
    horario: hospital.horario ?? "",
    municipio: typeof municipio === "string" ? municipio : municipio.nombre,
  };
}

/** Críticas primero; dentro de cada nivel, las más recientes. */
export const ordenarSolicitudes = (lista) =>
  [...lista].sort(
    (a, b) =>
      (URGENCIAS[a.urgencia]?.orden ?? 99) - (URGENCIAS[b.urgencia]?.orden ?? 99) ||
      Date.parse(b.creadaEn) - Date.parse(a.creadaEn),
  );

async function getLocalActivas() {
  const db = await localDb.loadDb();
  const lookups = {
    pacientes: byId(db.pacientes),
    hospitales: byId(db.hospitales),
    municipios: byId(db.municipios),
  };
  return db.solicitudes.filter((s) => s.estado === "activa").map((s) => mapSolicitud(s, lookups));
}

/** GET /solicitudes — solicitudes activas, ordenadas. */
export async function getSolicitudes() {
  if (isApiEnabled()) {
    try {
      const rows = await api.get("/solicitudes?estado=activa");
      return ordenarSolicitudes(rows.map((row) => mapSolicitud(row)));
    } catch (error) {
      console.warn("API no disponible, se usan los datos locales:", error.message);
    }
  }
  return ordenarSolicitudes(await getLocalActivas());
}

/** Indicadores del panel de supervisor. */
export function calcularKpis(lista) {
  return {
    activas: lista.length,
    criticas: lista.filter((s) => s.urgencia === "critica").length,
    faltantes: lista.reduce((total, s) => total + Math.max(0, s.unidadesRequeridas - s.unidadesReunidas), 0),
  };
}

function validar(datos) {
  const errores = [];
  if (!datos.paciente_id) errores.push("Falta el paciente.");
  if (!datos.hospital_id) errores.push("Falta el hospital.");
  if (!TIPOS_SANGRE.includes(datos.tipo_sangre)) errores.push("Tipo de sangre no válido.");
  if (!URGENCIAS[datos.urgencia]) errores.push("Nivel de urgencia no válido.");
  if (!COMPONENTES.includes(datos.componente)) errores.push("Componente no válido.");
  const unidades = Number(datos.unidades_requeridas);
  if (!Number.isInteger(unidades) || unidades < 1) errores.push("Las unidades requeridas deben ser un entero mayor que 0.");
  if (errores.length) throw new Error(errores.join(" "));
}

/** POST /solicitudes */
export async function createSolicitud(datos) {
  validar(datos);
  const ahora = new Date().toISOString();
  const fila = {
    unidades_reunidas: 0,
    verificada: false,
    estado: "activa",
    ...datos,
    creada_en: ahora,
    actualizada_en: ahora,
  };
  if (isApiEnabled()) return api.post("/solicitudes", fila);
  return localDb.insert("solicitudes", fila);
}

/** PUT /solicitudes/:id */
export async function updateSolicitud(id, cambios) {
  const fila = { ...cambios, actualizada_en: new Date().toISOString() };
  if (isApiEnabled()) return api.put(`/solicitudes/${encodeURIComponent(id)}`, fila);
  return localDb.update("solicitudes", id, fila);
}
