// Cliente HTTP para la API REST de Dona BCS.
// La URL base sale de la variable de entorno VITE_API_URL (ver .env.example).
// Si está vacía, la app trabaja con los datos locales (localDb.js).
//
// Modo sin conexión (PWA):
//   - Cada petición tiene un tiempo límite: sin red no se queda esperando.
//   - Las lecturas marcadas con { cache: true } guardan la última respuesta en
//     localStorage; si el servidor no responde se devuelve esa copia.
//     Solo se usa en listados SIN datos sensibles (nunca teléfono/comprobante).
//   - Las escrituras sin conexión fallan con un mensaje claro (no se pierden
//     en silencio): el usuario puede reintentar al volver a tener internet.

const API_URL = (import.meta.env.VITE_API_URL ?? "").trim().replace(/\/+$/, "");
const TIMEOUT_MS = 8000;
const CACHE_PREFIX = "dona-bcs:api-cache:";
// Token del Supervisor (sessionStorage). Lo guarda/borra authService.js.
export const TOKEN_KEY = "dona-bcs:supervisor-sesion";

function tokenSupervisor() {
  try {
    return JSON.parse(sessionStorage.getItem(TOKEN_KEY))?.token ?? null;
  } catch {
    return null;
  }
}

/** Al cerrar sesión: borra las copias de listados que solo ve el supervisor. */
export function limpiarCacheSupervisor() {
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith(CACHE_PREFIX) && !k.endsWith("estado=verificada") && k.includes("/solicitudes"))
      .forEach((k) => localStorage.removeItem(k));
  } catch {
    /* sin almacenamiento */
  }
}

export const isApiEnabled = () => API_URL.length > 0;
/** URL base de la API sin "/" final (p. ej. para EventSource en eventosService.js). */
export const getApiUrl = () => API_URL;

export class ApiError extends Error {
  /**
   * @param {string} message
   * @param {number} status  código HTTP (0 = no hubo respuesta: red, CORS, tiempo agotado…)
   * @param {unknown} [data] cuerpo de la respuesta, si lo hubo
   */
  constructor(message, status, data = null, options) {
    super(message, options);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}

/* ───────────── Caché de lecturas ───────────── */

function leerCache(path) {
  try {
    const guardado = JSON.parse(localStorage.getItem(CACHE_PREFIX + path));
    return guardado ? guardado.data : undefined;
  } catch {
    return undefined;
  }
}

function guardarCache(path, data) {
  try {
    localStorage.setItem(CACHE_PREFIX + path, JSON.stringify({ guardado: new Date().toISOString(), data }));
  } catch {
    /* sin espacio: simplemente no hay copia sin conexión */
  }
}

const sinRed = () => typeof navigator !== "undefined" && navigator.onLine === false;

/**
 * Petición JSON genérica con async/await + try/catch y validación de response.ok.
 * @param {string} path  p. ej. "/solicitudes" o "/solicitudes/3"
 * @param {{method?: string, body?: unknown, signal?: AbortSignal, headers?: object, cache?: boolean}} [options]
 */
export async function request(path, { method = "GET", body, signal, headers = {}, cache = false } = {}) {
  if (!isApiEnabled()) throw new ApiError("VITE_API_URL no está configurada.", 0);
  const usarCache = cache && method === "GET";

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  signal?.addEventListener("abort", () => controller.abort(), { once: true });

  const token = tokenSupervisor();
  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        ...(body !== undefined && { "Content-Type": "application/json" }),
        ...(token && { Authorization: `Bearer ${token}` }),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (error) {
    if (usarCache) {
      const copia = leerCache(path);
      if (copia !== undefined) return copia;
    }
    const mensaje =
      method === "GET"
        ? "No se pudo conectar con el servidor de Dona BCS."
        : "Sin conexión con el servidor de Dona BCS: el cambio no se guardó. Inténtalo de nuevo cuando vuelvas a tener internet.";
    throw new ApiError(sinRed() ? `${mensaje} (sin internet)` : mensaje, 0, null, { cause: error });
  } finally {
    clearTimeout(timer);
  }

  const isJson = response.headers.get("content-type")?.includes("application/json");
  const data = isJson ? await response.json().catch(() => null) : null;

  if (!response.ok) {
    // Token caducado o inválido: authService cierra la sesión del supervisor
    if (response.status === 401 && token) window.dispatchEvent(new CustomEvent("auth:expirada"));
    // Servidor caído (5xx): también sirve la última copia
    if (usarCache && response.status >= 500) {
      const copia = leerCache(path);
      if (copia !== undefined) return copia;
    }
    throw new ApiError(data?.message ?? `El servidor respondió ${response.status}.`, response.status, data);
  }
  if (usarCache) guardarCache(path, data);
  return data;
}

export const api = {
  get: (path, options) => request(path, { ...options, method: "GET" }),
  post: (path, body, options) => request(path, { ...options, method: "POST", body }),
  put: (path, body, options) => request(path, { ...options, method: "PUT", body }),
  delete: (path, options) => request(path, { ...options, method: "DELETE" }),
};
