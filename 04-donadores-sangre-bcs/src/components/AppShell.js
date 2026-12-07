// Componente del SHELL (header).
// - Marca el enlace activo de la navegación.
// - "Quiero ser Donador" [data-role-link] solo existe para el Usuario.
//   "Información y Campañas" es visible en ambos roles (Figma).
// - Controla el botón píldora que alterna entre ambos roles.
import { getRole, setRole, ROLES } from "../services/roleService.js";

const ROLE_LABEL = { [ROLES.USUARIO]: "Usuario", [ROLES.SUPERVISOR]: "Supervisor" };

let currentPath = "/";

export function setActiveLink(path) {
  currentPath = path;
  document.querySelectorAll(".app-nav__link[data-path]").forEach((link) => {
    const active = link.dataset.path === path;
    link.classList.toggle("active", active);
    if (active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
}

function syncRole() {
  const role = getRole();
  const other = role === ROLES.SUPERVISOR ? ROLES.USUARIO : ROLES.SUPERVISOR;
  const roleLink = document.querySelector("[data-role-link]");
  const toggle = document.querySelector("[data-role-toggle]");
  roleLink.hidden = role !== ROLES.USUARIO;

  toggle.textContent = ROLE_LABEL[role];
  toggle.setAttribute("aria-label", `Modo ${ROLE_LABEL[role]}. Cambiar a modo ${ROLE_LABEL[other]}`);

  document.documentElement.dataset.role = role;
  setActiveLink(currentPath);
}

export function mountAppShell() {
  const toggle = document.querySelector("[data-role-toggle]");
  toggle.addEventListener("click", () => {
    setRole(getRole() === ROLES.SUPERVISOR ? ROLES.USUARIO : ROLES.SUPERVISOR);
  });
  window.addEventListener("role:change", syncRole);
  syncRole();
}
