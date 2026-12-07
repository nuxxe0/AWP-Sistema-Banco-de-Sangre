// Rol activo de la interfaz: "usuario" o "supervisor".
// Ya no hay botón de prueba: el rol es "supervisor" solo con una sesión
// iniciada en /#/supervisor (authService.js, token en sessionStorage).
// Los cambios se avisan con el evento "role:change" (lo emite authService).
import { haySesion } from "./authService.js";

export const ROLES = Object.freeze({ USUARIO: "usuario", SUPERVISOR: "supervisor" });

// Limpieza: el antiguo selector de prueba guardaba el rol en localStorage
try {
  localStorage.removeItem("dona-bcs:rol");
} catch {
  /* sin almacenamiento */
}

export const getRole = () => (haySesion() ? ROLES.SUPERVISOR : ROLES.USUARIO);

export const isSupervisor = () => getRole() === ROLES.SUPERVISOR;
