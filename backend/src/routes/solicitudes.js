// /api/solicitudes — solicitudes de sangre y su flujo de moderación.
//
//   GET    /api/solicitudes?estado=verificada   público · listado SIN datos sensibles
//   GET    /api/solicitudes?estado=<otro>       🔒 supervisor (pendientes, rechazadas…)
//   GET    /api/solicitudes/:id                 🔒 supervisor · detalle completo (teléfono y comprobante)
//   POST   /api/solicitudes                     público · registra (siempre queda "pendiente")
//   PUT    /api/solicitudes/:id                 🔒 supervisor · aprobar · rechazar · completar · editar · unidades
//   DELETE /api/solicitudes/:id                 🔒 supervisor · baja definitiva
// 🔒 = requiere "Authorization: Bearer <token>" (auth.js).
//
// El JSON usa el mismo contrato que el frontend (solicitudesService.js):
// unidades_requeridas, telefono_contacto, paciente{…}, hospital{…}, comprobante{…}.
import { Router } from "express";
import { query, pool } from "../db.js";
import { requireSupervisor, esSupervisor, NoAutorizado } from "../auth.js";
import {
  TIPOS_SANGRE,
  COMPONENTES,
  URGENCIAS,
  ESTADOS_SOLICITUD,
  MAX_UNIDADES,
  TELEFONO_REGEX,
  TIPOS_COMPROBANTE,
  MAX_COMPROBANTE_CARACTERES,
  ErrorValidacion,
  NoEncontrado,
  texto,
} from "../constantes.js";

const router = Router();

/* ───────────── Fila de BD → JSON de la API ───────────── */

function aJson(row, { completo = false } = {}) {
  const json = {
    id: row.id,
    estado: row.estado,
    tipo_sangre: row.tipo_sangre,
    urgencia: row.urgencia,
    motivo: row.motivo,
    componente: row.componente,
    unidades_requeridas: row.unidades_totales,
    unidades_reunidas: row.unidades_reunidas,
    creada_en: row.created_at,
    actualizada_en: row.updated_at,
    verificada_en: row.verified_at,
    completada_en: row.completed_at,
    paciente: { nombre_completo: row.paciente_nombre, tipo_sangre: row.tipo_sangre },
    hospital_id: row.hospital_id,
    hospital: { id: row.hospital_id, nombre: row.hospital, horario: row.horario, municipio: { nombre: row.municipio } },
    tiene_comprobante: Boolean(row.tiene_comprobante ?? row.comprobante_url),
  };
  if (completo) {
    json.telefono_contacto = row.telefono;
    json.motivo_rechazo = row.motivo_rechazo;
    json.comprobante = row.comprobante_url
      ? { nombre: row.comprobante_nombre, tipo: row.comprobante_tipo, tamano: row.comprobante_tamano, dataUrl: row.comprobante_url }
      : null;
  }
  return json;
}

// Columnas del listado: sin teléfono ni comprobante (LFPDPPP)
const COLUMNAS_LISTADO = `
  id, estado, tipo_sangre, urgencia, motivo, componente, unidades_totales, unidades_reunidas,
  created_at, updated_at, verified_at, completed_at, paciente_nombre, hospital_id, hospital,
  horario, municipio, (comprobante_url IS NOT NULL) AS tiene_comprobante`;

const parseId = (valor) => {
  const id = Number(valor);
  if (!Number.isInteger(id) || id < 1) throw new NoEncontrado("La solicitud no existe.");
  return id;
};

/* ───────────── Validación ───────────── */

function validarComprobante(c, errores) {
  if (c === null) return null;
  const dataUrl = String(c?.dataUrl ?? "");
  const tipo = String(c?.tipo ?? "");
  if (!TIPOS_COMPROBANTE.includes(tipo) || !dataUrl.startsWith(`data:${tipo};base64,`)) {
    errores.push("El comprobante debe ser una imagen JPG/PNG o un PDF.");
    return null;
  }
  if (dataUrl.length > MAX_COMPROBANTE_CARACTERES) {
    errores.push("El comprobante es demasiado grande (máximo ~2 MB).");
    return null;
  }
  return {
    comprobante_url: dataUrl,
    comprobante_nombre: texto(c.nombre).slice(0, 255) || "comprobante",
    comprobante_tipo: tipo,
    comprobante_tamano: Number.isFinite(Number(c.tamano)) ? Math.round(Number(c.tamano)) : null,
  };
}

/** Valida la fila COMPLETA resultante (alta o edición). */
function validarFila(f) {
  const errores = [];
  if (f.paciente_nombre.length < 3 || f.paciente_nombre.length > 80) {
    errores.push("Escribe el nombre completo del paciente (3 a 80 caracteres).");
  }
  if (!TIPOS_SANGRE.includes(f.tipo_sangre)) errores.push("Tipo de sangre no válido.");
  if (!COMPONENTES.includes(f.componente)) errores.push("Componente no válido.");
  if (!Number.isInteger(f.unidades_totales) || f.unidades_totales < 1 || f.unidades_totales > MAX_UNIDADES) {
    errores.push(`Las unidades necesarias deben estar entre 1 y ${MAX_UNIDADES}.`);
  }
  if (!Number.isInteger(f.unidades_reunidas) || f.unidades_reunidas < 0 || f.unidades_reunidas > f.unidades_totales) {
    errores.push("Las unidades reunidas deben estar entre 0 y las unidades necesarias.");
  }
  if (f.motivo.length < 3 || f.motivo.length > 120) errores.push("El motivo debe tener de 3 a 120 caracteres.");
  if (!URGENCIAS.includes(f.urgencia)) errores.push("Nivel de urgencia no válido.");
  if (!TELEFONO_REGEX.test(f.telefono)) errores.push("El teléfono debe tener 10 dígitos (612-000-0000).");
  if (!ESTADOS_SOLICITUD.includes(f.estado)) errores.push("Estado no válido.");
  if (errores.length) throw new ErrorValidacion(errores);
}

async function buscarHospital(id) {
  const { rows } = await query(
    `SELECT h.id, h.nombre, h.horario, m.nombre AS municipio
       FROM hospitales h JOIN municipios m ON m.id = h.municipio_id
      WHERE h.id = $1`,
    [Number(id)],
  );
  if (!rows[0]) throw new ErrorValidacion("Selecciona un hospital válido.");
  return rows[0];
}

/* ───────────── Rutas ───────────── */

router.get("/", async (req, res) => {
  const { estado } = req.query;
  if (estado !== undefined && !ESTADOS_SOLICITUD.includes(estado)) {
    throw new ErrorValidacion(`estado debe ser uno de: ${ESTADOS_SOLICITUD.join(", ")}.`);
  }
  // Público: solo las verificadas. Pendientes, rechazadas o "todas" → supervisor
  if (estado !== "verificada" && !esSupervisor(req)) throw new NoAutorizado();
  const { rows } = estado
    ? await query(`SELECT ${COLUMNAS_LISTADO} FROM solicitudes WHERE estado = $1 ORDER BY created_at DESC`, [estado])
    : await query(`SELECT ${COLUMNAS_LISTADO} FROM solicitudes ORDER BY created_at DESC`);
  res.json(rows.map((row) => aJson(row)));
});

router.get("/:id", requireSupervisor, async (req, res) => {
  const { rows } = await query("SELECT * FROM solicitudes WHERE id = $1", [parseId(req.params.id)]);
  if (!rows[0]) throw new NoEncontrado("La solicitud no existe.");
  res.json(aJson(rows[0], { completo: true }));
});

router.post("/", async (req, res) => {
  const b = req.body ?? {};
  const errores = [];
  if (!b.hospital_id) errores.push("Selecciona el hospital.");
  if (!b.comprobante?.dataUrl) errores.push("Adjunta la foto de la solicitud u orden del banco de sangre.");
  const comprobante = b.comprobante?.dataUrl ? validarComprobante(b.comprobante, errores) : null;
  if (errores.length) throw new ErrorValidacion(errores);

  const hospital = await buscarHospital(b.hospital_id);
  const fila = {
    paciente_nombre: texto(b.paciente?.nombre_completo).replace(/\s+/g, " "),
    tipo_sangre: b.paciente?.tipo_sangre ?? b.tipo_sangre,
    componente: b.componente,
    unidades_totales: Number(b.unidades_requeridas),
    unidades_reunidas: 0, // siempre empieza en 0
    motivo: texto(b.motivo),
    urgencia: b.urgencia,
    telefono: texto(b.telefono_contacto),
    estado: "pendiente", // la publica un supervisor, no quien la envía
  };
  validarFila(fila);

  const { rows } = await query(
    `INSERT INTO solicitudes (paciente_nombre, tipo_sangre, componente, unidades_totales, unidades_reunidas,
                              hospital_id, hospital, municipio, horario, motivo, urgencia, estado, telefono,
                              comprobante_url, comprobante_nombre, comprobante_tipo, comprobante_tamano)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
     RETURNING *`,
    [
      fila.paciente_nombre, fila.tipo_sangre, fila.componente, fila.unidades_totales, fila.unidades_reunidas,
      hospital.id, hospital.nombre, hospital.municipio, hospital.horario, fila.motivo, fila.urgencia, fila.estado,
      fila.telefono, comprobante.comprobante_url, comprobante.comprobante_nombre, comprobante.comprobante_tipo,
      comprobante.comprobante_tamano,
    ],
  );
  res.status(201).json(aJson(rows[0], { completo: true }));
});

/**
 * Actualización PARCIAL: solo cambian los campos enviados.
 *   { estado: "verificada" }                  → aprobar (fija verified_at)
 *   { estado: "rechazada", motivo_rechazo }   → rechazar
 *   { estado: "completada" }                  → cerrar (requiere la meta cubierta)
 *   { unidades_reunidas: 3 }                  → botones − / +
 *   { paciente:{…}, hospital_id, motivo, … }  → editar datos
 * Las fechas (verified_at, updated_at…) las pone el servidor.
 */
router.put("/:id", requireSupervisor, async (req, res) => {
  const id = parseId(req.params.id);
  const b = req.body ?? {};
  const cliente = await pool.connect();
  try {
    await cliente.query("BEGIN");
    const { rows } = await cliente.query("SELECT * FROM solicitudes WHERE id = $1 FOR UPDATE", [id]);
    const actual = rows[0];
    if (!actual) throw new NoEncontrado("La solicitud no existe.");

    const f = { ...actual };
    const errores = [];
    if (b.paciente?.nombre_completo !== undefined) f.paciente_nombre = texto(b.paciente.nombre_completo).replace(/\s+/g, " ");
    if (b.paciente?.tipo_sangre !== undefined || b.tipo_sangre !== undefined) f.tipo_sangre = b.paciente?.tipo_sangre ?? b.tipo_sangre;
    if (b.componente !== undefined) f.componente = b.componente;
    if (b.unidades_requeridas !== undefined) f.unidades_totales = Number(b.unidades_requeridas);
    if (b.unidades_reunidas !== undefined) f.unidades_reunidas = Number(b.unidades_reunidas);
    if (b.motivo !== undefined) f.motivo = texto(b.motivo);
    if (b.urgencia !== undefined) f.urgencia = b.urgencia;
    if (b.telefono_contacto !== undefined) f.telefono = texto(b.telefono_contacto);
    if (b.hospital_id !== undefined && Number(b.hospital_id) !== actual.hospital_id) {
      const h = await buscarHospital(b.hospital_id);
      Object.assign(f, { hospital_id: h.id, hospital: h.nombre, municipio: h.municipio, horario: h.horario });
    }
    if (b.comprobante !== undefined) {
      Object.assign(
        f,
        validarComprobante(b.comprobante, errores) ?? {
          comprobante_url: null, comprobante_nombre: null, comprobante_tipo: null, comprobante_tamano: null,
        },
      );
    }

    if (b.estado !== undefined && b.estado !== actual.estado) {
      f.estado = b.estado;
      if (f.estado === "verificada") {
        Object.assign(f, { verified_at: new Date(), motivo_rechazo: null });
        res.locals.aprobada = true; // eventos.js lo anuncia en tiempo real (notificaciones)
      }
      if (f.estado === "rechazada") f.motivo_rechazo = texto(b.motivo_rechazo).slice(0, 200) || null;
      if (f.estado === "completada") {
        if (f.unidades_reunidas < f.unidades_totales) {
          errores.push("Solo puedes completar una solicitud cuando su meta está cubierta.");
        }
        f.completed_at = new Date();
      }
    }
    if (errores.length) throw new ErrorValidacion(errores);
    validarFila(f);

    const { rows: actualizada } = await cliente.query(
      `UPDATE solicitudes SET
         paciente_nombre=$2, tipo_sangre=$3, componente=$4, unidades_totales=$5, unidades_reunidas=$6,
         hospital_id=$7, hospital=$8, municipio=$9, horario=$10, motivo=$11, urgencia=$12, estado=$13,
         telefono=$14, comprobante_url=$15, comprobante_nombre=$16, comprobante_tipo=$17, comprobante_tamano=$18,
         motivo_rechazo=$19, verified_at=$20, completed_at=$21, updated_at=now()
       WHERE id=$1 RETURNING *`,
      [
        id, f.paciente_nombre, f.tipo_sangre, f.componente, f.unidades_totales, f.unidades_reunidas,
        f.hospital_id, f.hospital, f.municipio, f.horario, f.motivo, f.urgencia, f.estado,
        f.telefono, f.comprobante_url, f.comprobante_nombre, f.comprobante_tipo, f.comprobante_tamano,
        f.motivo_rechazo, f.verified_at, f.completed_at,
      ],
    );
    await cliente.query("COMMIT");
    res.json(aJson(actualizada[0], { completo: true }));
  } catch (error) {
    await cliente.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    cliente.release();
  }
});

router.delete("/:id", requireSupervisor, async (req, res) => {
  const { rowCount } = await query("DELETE FROM solicitudes WHERE id = $1", [parseId(req.params.id)]);
  if (!rowCount) throw new NoEncontrado("La solicitud no existe.");
  res.status(204).end();
});

export default router;
