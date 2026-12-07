// Utilidades de fecha y hora en hora LOCAL (no UTC): una campaña "de hoy"
// debe serlo en BCS aunque toISOString() ya marque el día siguiente.

const MESES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

const dos = (n) => String(n).padStart(2, "0");

/** Fecha local "YYYY-MM-DD" de `date` (hoy por defecto). */
export function fechaISO(date = new Date()) {
  return `${date.getFullYear()}-${dos(date.getMonth() + 1)}-${dos(date.getDate())}`;
}

/** "YYYY-MM-DD" desplazada `dias` respecto a hoy. */
export function fechaRelativa(dias, desde = new Date()) {
  const d = new Date(desde.getFullYear(), desde.getMonth(), desde.getDate() + dias);
  return fechaISO(d);
}

const aDate = (iso) => {
  const [y, m, d] = String(iso).split("-").map(Number);
  return new Date(y, m - 1, d);
};

/** Días completos entre hoy y `iso` (negativo = ya pasó). */
export function diasHasta(iso, hoy = new Date()) {
  const base = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  return Math.round((aDate(iso) - base) / 86_400_000);
}

/**
 * "Hoy", "Mañana", "15 de Noviembre"; agrega el año solo si la fecha
 * está a más de un año o pertenece a un año anterior.
 */
export function fechaLegible(iso, hoy = new Date()) {
  if (!iso) return "";
  const dias = diasHasta(iso, hoy);
  if (dias === 0) return "Hoy";
  if (dias === 1) return "Mañana";
  const d = aDate(iso);
  const texto = `${d.getDate()} de ${MESES[d.getMonth()]}`;
  const lejana = dias > 365;
  const pasadaOtroAnio = dias < 0 && d.getFullYear() !== hoy.getFullYear();
  return lejana || pasadaOtroAnio ? `${texto} de ${d.getFullYear()}` : texto;
}

/** "14:00" → "2:00 PM" (formato de Figma). */
export function hora12(hhmm) {
  if (!hhmm) return "";
  const [h, m] = hhmm.split(":").map(Number);
  const sufijo = h < 12 ? "AM" : "PM";
  return `${h % 12 || 12}:${dos(m)} ${sufijo}`;
}
