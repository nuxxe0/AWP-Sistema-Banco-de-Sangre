// Matriz de compatibilidad ABO/Rh para GLÓBULOS ROJOS / SANGRE TOTAL.
// Fuente única de verdad: la usan las tarjetas de Inicio y las alertas.
//
// Nota médica: plasma y plaquetas siguen otras reglas (el plasma es casi la
// inversa). La decisión final de compatibilidad siempre la toma el banco de
// sangre con pruebas cruzadas; aquí solo se orienta al donador.
import { TIPOS_SANGRE } from "./constants.js";

/** Tipo del DONADOR → tipos de PACIENTE a los que puede donar. */
export const DONA_A = Object.freeze({
  "O-": ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"],
  "O+": ["O+", "A+", "B+", "AB+"],
  "A-": ["A-", "A+", "AB-", "AB+"],
  "A+": ["A+", "AB+"],
  "B-": ["B-", "B+", "AB-", "AB+"],
  "B+": ["B+", "AB+"],
  "AB-": ["AB-", "AB+"],
  "AB+": ["AB+"],
});

/** Tipo del PACIENTE → tipos de los que puede RECIBIR. */
export const RECIBE_DE = Object.freeze({
  "O-": ["O-"],
  "O+": ["O-", "O+"],
  "A-": ["O-", "A-"],
  "A+": ["O-", "O+", "A-", "A+"],
  "B-": ["O-", "B-"],
  "B+": ["O-", "O+", "B-", "B+"],
  "AB-": ["O-", "A-", "B-", "AB-"],
  "AB+": ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"],
});

/** ¿El donador `donante` puede dar glóbulos rojos al paciente `paciente`? */
export const puedeDonarA = (donante, paciente) => Boolean(RECIBE_DE[paciente]?.includes(donante));

/** Tipos de los que puede recibir un paciente (en el orden del catálogo). */
export const recibeDe = (paciente) => RECIBE_DE[paciente] ?? [];

/**
 * Texto para la tarjeta:
 *   O-  → "O- (Solo O-)"
 *   A+  → "O-, O+, A-, A+"
 *   AB+ → "Todos los tipos (Receptor universal)"
 */
export function textoRecibeDe(paciente) {
  const tipos = recibeDe(paciente);
  if (!tipos.length) return "";
  if (tipos.length === TIPOS_SANGRE.length) return "Todos los tipos (Receptor universal)";
  if (tipos.length === 1) return `${tipos[0]} (Solo ${tipos[0]})`;
  return tipos.join(", ");
}

/**
 * Relación entre el tipo elegido en "Mi sangre" y un paciente:
 *   "exacta"     mismo tipo
 *   "compatible" puede donarle aunque sea otro tipo
 *   null         no puede donarle (o no eligió tipo)
 */
export function relacionDonante(donante, paciente) {
  if (!donante || !puedeDonarA(donante, paciente)) return null;
  return donante === paciente ? "exacta" : "compatible";
}
