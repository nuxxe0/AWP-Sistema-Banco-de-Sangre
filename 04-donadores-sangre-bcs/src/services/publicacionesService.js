// Servicio de Información y Campañas (campañas de donación y artículos).
//
// Listo para un backend REST:
//   GET    /publicaciones         → lista (campañas y artículos)
//   GET    /publicaciones/:id
//   POST   /publicaciones         → crear   (solo supervisor)
//   PUT    /publicaciones/:id     → editar  (solo supervisor)
//   DELETE /publicaciones/:id     → eliminar (solo supervisor)
// Sin VITE_API_URL (o si la API no responde al leer) usa el respaldo local:
// public/data/publicaciones.json + localStorage ("dona-bcs:publicaciones").
import { api, isApiEnabled } from "./apiClient.js";
import { createLocalStore } from "./localDb.js";
import { MUNICIPIOS, TIPOS_PUBLICACION, CATEGORIAS_ARTICULO, ESTADOS_CAMPANA } from "../utils/constants.js";
import { diasHasta, fechaRelativa } from "../utils/fechas.js";

export { TIPOS_PUBLICACION, CATEGORIAS_ARTICULO, ESTADOS_CAMPANA };

const TABLA = "publicaciones";

const store = createLocalStore({
  key: "dona-bcs:publicaciones",
  seedFile: "publicaciones.json",
  version: 1,
  // Las fechas relativas del JSON ("dias_desde_hoy": 0 = hoy) se fijan al sembrar
  prepareSeed: (tables) => ({
    ...tables,
    publicaciones: tables.publicaciones.map(({ dias_desde_hoy, ...row }) =>
      dias_desde_hoy === undefined ? row : { ...row, fecha: fechaRelativa(dias_desde_hoy) },
    ),
  }),
});

/* ───────────── Mapeo y orden ───────────── */

/** Estado de una campaña según su fecha (hoy = en curso). */
export function estadoCampana(fecha, hoy = new Date()) {
  const dias = diasHasta(fecha, hoy);
  if (dias === 0) return ESTADOS_CAMPANA.EN_CURSO;
  return dias > 0 ? ESTADOS_CAMPANA.PROXIMA : ESTADOS_CAMPANA.FINALIZADA;
}

/** Fila (API o local, snake_case) → objeto para la vista (camelCase). */
export function mapPublicacion(row, hoy = new Date()) {
  const base = {
    id: row.id,
    tipo: row.tipo,
    titulo: row.titulo ?? "",
    creadaEn: row.creada_en ?? null,
    actualizadaEn: row.actualizada_en ?? null,
  };
  if (row.tipo === TIPOS_PUBLICACION.ARTICULO) {
    return {
      ...base,
      categoria: row.categoria ?? "",
      lecturaMin: Number(row.lectura_min) || 1,
      resumen: row.resumen ?? "",
      contenido: row.contenido ?? "",
    };
  }
  return {
    ...base,
    institucion: row.institucion ?? "",
    municipio: row.municipio ?? "",
    fecha: row.fecha ?? "",
    horaInicio: row.hora_inicio ?? "",
    horaFin: row.hora_fin ?? "",
    sede: row.sede ?? "",
    descripcion: row.descripcion ?? "",
    estado: estadoCampana(row.fecha, hoy),
  };
}

const ORDEN_ESTADO = {
  [ESTADOS_CAMPANA.EN_CURSO]: 0,
  [ESTADOS_CAMPANA.PROXIMA]: 1,
  [ESTADOS_CAMPANA.FINALIZADA]: 2,
};

/** En curso → próximas (la más cercana primero) → finalizadas (la más reciente primero). */
function ordenarCampanas(lista) {
  return [...lista].sort((a, b) => {
    const porEstado = ORDEN_ESTADO[a.estado] - ORDEN_ESTADO[b.estado];
    if (porEstado) return porEstado;
    const clave = (c) => `${c.fecha} ${c.horaInicio}`;
    return a.estado === ESTADOS_CAMPANA.FINALIZADA
      ? clave(b).localeCompare(clave(a))
      : clave(a).localeCompare(clave(b));
  });
}

const ordenarArticulos = (lista) => [...lista].sort((a, b) => Number(a.id) - Number(b.id));

/* ───────────── Lectura ───────────── */

async function leerFilas() {
  if (isApiEnabled()) {
    try {
      return await api.get("/publicaciones", { cache: true });
    } catch (error) {
      console.warn("API no disponible, se usan las publicaciones locales:", error.message);
    }
  }
  return (await store.load())[TABLA];
}

/** @returns {Promise<{campanas: object[], articulos: object[]}>} */
export async function getPublicaciones() {
  const lista = (await leerFilas()).map((row) => mapPublicacion(row));
  return {
    campanas: ordenarCampanas(lista.filter((p) => p.tipo === TIPOS_PUBLICACION.CAMPANA)),
    articulos: ordenarArticulos(lista.filter((p) => p.tipo === TIPOS_PUBLICACION.ARTICULO)),
  };
}

export async function getPublicacion(id) {
  if (isApiEnabled()) {
    try {
      return mapPublicacion(await api.get(`/publicaciones/${encodeURIComponent(id)}`));
    } catch (error) {
      if (error.status === 404) return null;
      console.warn("API no disponible, se usan las publicaciones locales:", error.message);
    }
  }
  const row = (await store.load())[TABLA].find((p) => String(p.id) === String(id));
  return row ? mapPublicacion(row) : null;
}

/* ───────────── Validación ───────────── */

const texto = (v) => String(v ?? "").trim();
const HORA_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const FECHA_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function largo(errores, valor, min, max, campo) {
  if (valor.length < min) errores.push(`${campo}: escribe al menos ${min} caracteres.`);
  else if (valor.length > max) errores.push(`${campo}: máximo ${max} caracteres.`);
}

/** Limpia los datos del formulario y deja solo los campos de su tipo. */
function normalizar(datos) {
  const tipo = datos.tipo;
  if (tipo === TIPOS_PUBLICACION.ARTICULO) {
    return {
      tipo,
      titulo: texto(datos.titulo),
      categoria: texto(datos.categoria),
      lectura_min: Number(datos.lectura_min),
      resumen: texto(datos.resumen),
      contenido: texto(datos.contenido),
    };
  }
  return {
    tipo,
    titulo: texto(datos.titulo),
    institucion: texto(datos.institucion),
    municipio: texto(datos.municipio),
    fecha: texto(datos.fecha),
    hora_inicio: texto(datos.hora_inicio),
    hora_fin: texto(datos.hora_fin),
    sede: texto(datos.sede),
    descripcion: texto(datos.descripcion),
  };
}

function validar(p, { nueva = true } = {}) {
  const errores = [];
  if (!Object.values(TIPOS_PUBLICACION).includes(p.tipo)) {
    throw new Error("Elige si es una campaña o un artículo informativo.");
  }
  largo(errores, p.titulo, 5, 100, "Título");

  if (p.tipo === TIPOS_PUBLICACION.CAMPANA) {
    largo(errores, p.institucion, 3, 100, "Institución");
    if (!MUNICIPIOS.includes(p.municipio)) errores.push("Selecciona un municipio de BCS.");
    if (!FECHA_REGEX.test(p.fecha) || Number.isNaN(Date.parse(p.fecha))) errores.push("Selecciona la fecha.");
    else if (nueva && diasHasta(p.fecha) < 0) errores.push("La fecha de una campaña nueva no puede estar en el pasado.");
    if (!HORA_REGEX.test(p.hora_inicio) || !HORA_REGEX.test(p.hora_fin)) errores.push("Indica la hora de inicio y de fin.");
    else if (p.hora_fin <= p.hora_inicio) errores.push("La hora de fin debe ser posterior a la de inicio.");
    largo(errores, p.sede, 3, 120, "Sede exacta");
    largo(errores, p.descripcion, 20, 3000, "Descripción");
  } else {
    if (!CATEGORIAS_ARTICULO.includes(p.categoria)) errores.push("Selecciona una categoría.");
    if (!Number.isInteger(p.lectura_min) || p.lectura_min < 1 || p.lectura_min > 60) {
      errores.push("El tiempo de lectura debe ser de 1 a 60 minutos.");
    }
    largo(errores, p.resumen, 20, 200, "Resumen corto");
    largo(errores, p.contenido, 50, 8000, "Contenido del artículo");
  }
  if (errores.length) throw new Error(errores.join(" "));
}

/* ───────────── Escritura (supervisor) ───────────── */

export async function crearPublicacion(datos) {
  const p = normalizar(datos);
  validar(p, { nueva: true });
  if (isApiEnabled()) return mapPublicacion(await api.post("/publicaciones", p));
  return mapPublicacion(await store.insert(TABLA, { ...p, creada_en: new Date().toISOString() }));
}

export async function actualizarPublicacion(id, datos) {
  const p = normalizar(datos);
  validar(p, { nueva: false });
  if (isApiEnabled()) return mapPublicacion(await api.put(`/publicaciones/${encodeURIComponent(id)}`, p));

  // Reemplazo completo de la fila: no quedan campos sobrantes de otro tipo
  const actual = (await store.load())[TABLA].find((row) => String(row.id) === String(id));
  if (!actual) throw new Error("La publicación ya no existe.");
  const fila = { ...p, creada_en: actual.creada_en, actualizada_en: new Date().toISOString() };
  return mapPublicacion(await store.replace(TABLA, id, fila));
}

export async function eliminarPublicacion(id) {
  if (isApiEnabled()) {
    await api.delete(`/publicaciones/${encodeURIComponent(id)}`);
    return;
  }
  await store.remove(TABLA, id);
}
