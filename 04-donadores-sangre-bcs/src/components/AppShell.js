// Componente del SHELL (header).
// - Marca el enlace activo de la navegación.
// - Cambia el tercer enlace según el rol:
//     Usuario    → "Quiero ser Donador"
//     Supervisor → "Información y Campañas"
// - Controla el botón píldora que alterna entre ambos roles.
import { getRole, setRole, ROLES } from "../services/roleService.js";

const ROLE_LINK = {
  [ROLES.USUARIO]: { path: "/quiero-ser-donador", label: "Quiero ser Donador" },
  [ROLES.SUPERVISOR]: { path: "/informacion-campanas", label: "Información y Campañas" },
};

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
  const { path, label } = ROLE_LINK[role];

  roleLink.href = path;
  roleLink.dataset.path = path;
  roleLink.textContent = label;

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
