// Catálogos y reglas compartidas (las mismas que valida el frontend).
// El servidor vuelve a validar todo: el navegador puede saltarse sus controles.

export const MUNICIPIOS = ["La Paz", "Los Cabos", "Comondú", "Loreto", "Mulegé"];
export const TIPOS_SANGRE = ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"];
export const COMPONENTES = ["Sangre total", "Plaquetas", "Plasma", "Concentrado eritrocitario"];
export const URGENCIAS = ["critica", "alta"];
export const ESTADOS_SOLICITUD = ["pendiente", "verificada", "rechazada", "completada"];
export const MAX_UNIDADES = 30;
export const TELEFONO_REGEX = /^\d{3}-\d{3}-\d{4}$/;

export const TIPOS_PUBLICACION = ["campana", "articulo"];
export const CATEGORIAS_ARTICULO = ["Requisitos NOM-253", "Mitos y Realidades", "Cuidados del Donante"];

export const TIPOS_COMPROBANTE = ["image/jpeg", "image/png", "application/pdf"];
export const MAX_COMPROBANTE_CARACTERES = 3_000_000; // ~2.2 MB en Base64

export const ZONA_HORARIA = "America/Mazatlan"; // Baja California Sur

/** Error de validación → respuesta 400 con { message }. */
export class ErrorValidacion extends Error {
  constructor(mensajes) {
    super(Array.isArray(mensajes) ? mensajes.join(" ") : mensajes);
    this.status = 400;
  }
}

export class NoEncontrado extends Error {
  constructor(mensaje = "No encontrado.") {
    super(mensaje);
    this.status = 404;
  }
}

/** "YYYY-MM-DD" de hoy en BCS. */
export function hoyBCS() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: ZONA_HORARIA }).format(new Date());
}

export const texto = (v) => String(v ?? "").trim();
