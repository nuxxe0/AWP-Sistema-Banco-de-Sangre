// Sesión del Supervisor.
// - login(): POST /api/auth/login → guarda { token, expiraEn } en sessionStorage
//   (se borra al cerrar la pestaña).
// - apiClient.js agrega "Authorization: Bearer <token>" a cada petición.
// - Si el servidor responde 401 con token (caducó o cambió la contraseña),
//   apiClient avisa con "auth:expirada" y aquí se cierra la sesión.
// - Cada cambio emite "role:change": el header y el router se repintan.
import { api, isApiEnabled, TOKEN_KEY, limpiarCacheSupervisor } from "./apiClient.js";

function leerSesion() {
  try {
    const sesion = JSON.parse(sessionStorage.getItem(TOKEN_KEY));
    if (!sesion?.token) return null;
    if (sesion.expiraEn && sesion.expiraEn <= Date.now()) {
      sessionStorage.removeItem(TOKEN_KEY);
      return null;
    }
    return sesion;
  } catch {
    return null;
  }
}

const avisarCambio = () => window.dispatchEvent(new CustomEvent("role:change"));

export const haySesion = () => Boolean(leerSesion());

/** @returns {Promise<void>} lanza ApiError con el mensaje del servidor si falla */
export async function login(usuario, password) {
  if (!isApiEnabled()) {
    throw new Error("El acceso de supervisor necesita conexión con el servidor de Dona BCS.");
  }
  const { token, expiraEn } = await api.post("/auth/login", { usuario, password });
  sessionStorage.setItem(TOKEN_KEY, JSON.stringify({ token, expiraEn }));
  avisarCambio();
}

export function logout() {
  const habia = haySesion();
  try {
    sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    /* sin almacenamiento */
  }
  limpiarCacheSupervisor(); // listados que solo ve el supervisor (pendientes…)
  if (habia) avisarCambio();
}

/** Al arrancar: confirma con el servidor que el token guardado sigue siendo válido. */
export async function verificarSesion() {
  if (!haySesion() || !isApiEnabled()) return;
  try {
    await api.get("/auth/sesion");
  } catch (error) {
    if (error.status === 401) logout();
    // Sin red: se conserva la sesión; el servidor la volverá a validar en cada acción
  }
}

// Sin sesión: no deben quedar copias de listados de supervisor (p. ej. las
// que guardó el antiguo selector de rol de prueba)
if (!haySesion()) limpiarCacheSupervisor();

window.addEventListener("auth:expirada", () => {
  if (haySesion()) logout();
});
