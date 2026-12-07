// /api/publicaciones — campañas de donación y artículos informativos.
//
//   GET    /api/publicaciones        publicadas (campañas y artículos)
//   GET    /api/publicaciones/:id
//   POST   /api/publicaciones        🔒 supervisor · crear
//   PUT    /api/publicaciones/:id    🔒 supervisor · reemplazar (puede cambiar de tipo)
//   DELETE /api/publicaciones/:id    🔒 supervisor
// Los GET son públicos.
//
// Contrato JSON (el del frontend, publicacionesService.js):
//   campaña:  institucion, municipio, fecha "YYYY-MM-DD", hora_inicio "HH:MM", hora_fin, sede, descripcion
//   artículo: categoria, lectura_min, resumen, contenido
// En la BD: fecha + hora_inicio → fecha_horario; descripcion → contenido; lectura_min → tiempo_lectura.
import { Router } from "express";
import { query } from "../db.js";
import { requireSupervisor } from "../auth.js";
import {
  MUNICIPIOS,
  TIPOS_PUBLICACION,
  CATEGORIAS_ARTICULO,
  ErrorValidacion,
  NoEncontrado,
  hoyBCS,
  texto,
} from "../constantes.js";

const router = Router();

function aJson(row) {
  const base = {
    id: row.id,
    tipo: row.tipo,
    titulo: row.titulo,
    estado: row.estado,
    creada_en: row.created_at,
    actualizada_en: row.updated_at,
  };
  if (row.tipo === "articulo") {
    return { ...base, categoria: row.categoria, lectura_min: row.tiempo_lectura, resumen: row.resumen, contenido: row.contenido };
  }
  const [fecha = "", hora = ""] = String(row.fecha_horario ?? "").split(" ");
  return {
    ...base,
    institucion: row.institucion,
    municipio: row.municipio,
    fecha,
    hora_inicio: hora.slice(0, 5),
    hora_fin: String(row.hora_fin ?? "").slice(0, 5),
    fecha_horario: row.fecha_horario,
    sede: row.sede,
    descripcion: row.contenido,
  };
}

const parseId = (valor) => {
  const id = Number(valor);
  if (!Number.isInteger(id) || id < 1) throw new NoEncontrado("La publicación no existe.");
  return id;
};

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

function largo(errores, valor, min, max, campo) {
  if (valor.length < min) errores.push(`${campo}: escribe al menos ${min} caracteres.`);
  else if (valor.length > max) errores.push(`${campo}: máximo ${max} caracteres.`);
}

/** Cuerpo de la petición → columnas de la BD (validadas). */
function aFila(b, { nueva }) {
  const errores = [];
  const tipo = b?.tipo;
  if (!TIPOS_PUBLICACION.includes(tipo)) throw new ErrorValidacion("tipo debe ser 'campana' o 'articulo'.");
  const titulo = texto(b.titulo);
  largo(errores, titulo, 5, 100, "Título");

  const fila = {
    tipo, titulo,
    institucion: null, municipio: null, fecha_horario: null, hora_fin: null, sede: null,
    categoria: null, tiempo_lectura: null, resumen: null, contenido: "",
  };

  if (tipo === "campana") {
    fila.institucion = texto(b.institucion);
    fila.municipio = texto(b.municipio);
    fila.sede = texto(b.sede);
    fila.contenido = texto(b.descripcion ?? b.contenido);
    const fecha = texto(b.fecha);
    const inicio = texto(b.hora_inicio);
    const fin = texto(b.hora_fin);
    largo(errores, fila.institucion, 3, 100, "Institución");
    if (!MUNICIPIOS.includes(fila.municipio)) errores.push("Selecciona un municipio de BCS.");
    if (!FECHA.test(fecha) || Number.isNaN(Date.parse(fecha))) errores.push("Selecciona la fecha.");
    else if (nueva && fecha < hoyBCS()) errores.push("La fecha de una campaña nueva no puede estar en el pasado.");
    if (!HORA.test(inicio) || !HORA.test(fin)) errores.push("Indica la hora de inicio y de fin.");
    else if (fin <= inicio) errores.push("La hora de fin debe ser posterior a la de inicio.");
    largo(errores, fila.sede, 3, 120, "Sede exacta");
    largo(errores, fila.contenido, 20, 3000, "Descripción");
    fila.fecha_horario = `${fecha} ${inicio}`;
    fila.hora_fin = fin;
  } else {
    fila.categoria = texto(b.categoria);
    fila.tiempo_lectura = Number(b.lectura_min ?? b.tiempo_lectura);
    fila.resumen = texto(b.resumen);
    fila.contenido = texto(b.contenido);
    if (!CATEGORIAS_ARTICULO.includes(fila.categoria)) errores.push("Selecciona una categoría.");
    if (!Number.isInteger(fila.tiempo_lectura) || fila.tiempo_lectura < 1 || fila.tiempo_lectura > 60) {
      errores.push("El tiempo de lectura debe ser de 1 a 60 minutos.");
    }
    largo(errores, fila.resumen, 20, 200, "Resumen corto");
    largo(errores, fila.contenido, 50, 8000, "Contenido del artículo");
  }
  if (errores.length) throw new ErrorValidacion(errores);
  return fila;
}

const COLUMNAS = [
  "tipo", "titulo", "institucion", "municipio", "fecha_horario", "hora_fin", "sede",
  "categoria", "tiempo_lectura", "resumen", "contenido",
];

router.get("/", async (req, res) => {
  const { tipo } = req.query;
  if (tipo !== undefined && !TIPOS_PUBLICACION.includes(tipo)) throw new ErrorValidacion("tipo no válido.");
  const { rows } = tipo
    ? await query("SELECT * FROM publicaciones WHERE estado = 'publicada' AND tipo = $1 ORDER BY id", [tipo])
    : await query("SELECT * FROM publicaciones WHERE estado = 'publicada' ORDER BY id");
  res.json(rows.map(aJson));
});

router.get("/:id", async (req, res) => {
  const { rows } = await query("SELECT * FROM publicaciones WHERE id = $1 AND estado = 'publicada'", [parseId(req.params.id)]);
  if (!rows[0]) throw new NoEncontrado("La publicación no existe.");
  res.json(aJson(rows[0]));
});

router.post("/", requireSupervisor, async (req, res) => {
  const f = aFila(req.body, { nueva: true });
  const valores = COLUMNAS.map((c) => f[c]);
  const { rows } = await query(
    `INSERT INTO publicaciones (${COLUMNAS.join(", ")})
     VALUES (${COLUMNAS.map((_, i) => `$${i + 1}`).join(", ")}) RETURNING *`,
    valores,
  );
  res.status(201).json(aJson(rows[0]));
});

router.put("/:id", requireSupervisor, async (req, res) => {
  const id = parseId(req.params.id);
  const f = aFila(req.body, { nueva: false });
  const { rows } = await query(
    `UPDATE publicaciones SET ${COLUMNAS.map((c, i) => `${c} = $${i + 2}`).join(", ")}, updated_at = now()
     WHERE id = $1 RETURNING *`,
    [id, ...COLUMNAS.map((c) => f[c])],
  );
  if (!rows[0]) throw new NoEncontrado("La publicación no existe.");
  res.json(aJson(rows[0]));
});

router.delete("/:id", requireSupervisor, async (req, res) => {
  const { rowCount } = await query("DELETE FROM publicaciones WHERE id = $1", [parseId(req.params.id)]);
  if (!rowCount) throw new NoEncontrado("La publicación no existe.");
  res.status(204).end();
});

export default router;
