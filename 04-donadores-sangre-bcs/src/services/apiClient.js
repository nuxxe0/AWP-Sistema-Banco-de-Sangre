// Cliente HTTP para la API REST de Dona BCS.
// La URL base sale de la variable de entorno VITE_API_URL (ver .env.example).
// Si está vacía, la app trabaja con los datos locales (localDb.js).

const API_URL = (import.meta.env.VITE_API_URL ?? "").trim().replace(/\/+$/, "");

export const isApiEnabled = () => API_URL.length > 0;

export class ApiError extends Error {
  /**
   * @param {string} message
   * @param {number} status  código HTTP (0 = no hubo respuesta: red, CORS…)
   * @param {unknown} [data] cuerpo de la respuesta, si lo hubo
   */
  constructor(message, status, data = null, options) {
    super(message, options);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}

/**
 * Petición JSON genérica con async/await + try/catch y validación de response.ok.
 * @param {string} path  p. ej. "/solicitudes" o "/solicitudes/3"
 */
export async function request(path, { method = "GET", body, signal, headers = {} } = {}) {
  if (!isApiEnabled()) throw new ApiError("VITE_API_URL no está configurada.", 0);

  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      signal,
      headers: {
        Accept: "application/json",
        ...(body !== undefined && { "Content-Type": "application/json" }),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (error) {
    throw new ApiError("No se pudo conectar con el servidor de Dona BCS.", 0, null, { cause: error });
  }

  const isJson = response.headers.get("content-type")?.includes("application/json");
  const data = isJson ? await response.json().catch(() => null) : null;

  if (!response.ok) {
    throw new ApiError(data?.message ?? `El servidor respondió ${response.status}.`, response.status, data);
  }
  return data;
}

export const api = {
  get: (path, options) => request(path, { ...options, method: "GET" }),
  post: (path, body, options) => request(path, { ...options, method: "POST", body }),
  put: (path, body, options) => request(path, { ...options, method: "PUT", body }),
  delete: (path, options) => request(path, { ...options, method: "DELETE" }),
};
