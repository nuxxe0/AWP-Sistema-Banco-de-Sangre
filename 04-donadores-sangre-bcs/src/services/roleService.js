// Rol activo de la interfaz: "usuario" o "supervisor".
// Se guarda en localStorage y se avisa con el evento "role:change" para que
// el shell y el router reaccionen. (Sin autenticación en esta etapa: el
// botón de rol sirve para demostrar ambas vistas del diseño.)

const STORAGE_KEY = "dona-bcs:rol";

export const ROLES = Object.freeze({ USUARIO: "usuario", SUPERVISOR: "supervisor" });

export function getRole() {
  try {
    return localStorage.getItem(STORAGE_KEY) === ROLES.SUPERVISOR ? ROLES.SUPERVISOR : ROLES.USUARIO;
  } catch {
    return ROLES.USUARIO;
  }
}

export function setRole(role) {
  const next = role === ROLES.SUPERVISOR ? ROLES.SUPERVISOR : ROLES.USUARIO;
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    /* sin almacenamiento: el rol dura hasta recargar */
  }
  window.dispatchEvent(new CustomEvent("role:change", { detail: { role: next } }));
}

export const isSupervisor = () => getRole() === ROLES.SUPERVISOR;
