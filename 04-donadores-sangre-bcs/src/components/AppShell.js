// Componente del SHELL (header).
// - Marca el enlace activo de la navegación (mismos 3 enlaces en ambos roles).
// - Controla el botón píldora que alterna entre Usuario y Supervisor.
// - Monta "Mi sangre" y la campana de alertas (HeaderAlertas.js).
// - Muestra el aviso "Modo sin conexión" (ConexionBanner.js).
// - Botón luna/sol de modo claro / oscuro (ThemeToggle.js).
// - Notificaciones de compatibilidad en tiempo real (notificacionesTiempoReal.js).
import { getRole, setRole, ROLES } from "../services/roleService.js";
import { mountHeaderAlertas } from "./HeaderAlertas.js";
import { mountConexionBanner } from "./ConexionBanner.js";
import { mountThemeToggle } from "./ThemeToggle.js";
import { iniciarNotificacionesTiempoReal } from "../services/notificacionesTiempoReal.js";

const ROLE_LABEL = { [ROLES.USUARIO]: "Usuario", [ROLES.SUPERVISOR]: "Supervisor" };

export function setActiveLink(path) {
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
  const toggle = document.querySelector("[data-role-toggle]");

  toggle.textContent = ROLE_LABEL[role];
  toggle.setAttribute("aria-label", `Modo ${ROLE_LABEL[role]}. Cambiar a modo ${ROLE_LABEL[other]}`);

  document.documentElement.dataset.role = role;
}

export function mountAppShell() {
  const toggle = document.querySelector("[data-role-toggle]");
  toggle.addEventListener("click", () => {
    setRole(getRole() === ROLES.SUPERVISOR ? ROLES.USUARIO : ROLES.SUPERVISOR);
  });
  window.addEventListener("role:change", syncRole);
  syncRole();
  mountHeaderAlertas(document.querySelector("[data-header-alertas]"));
  mountConexionBanner();
  mountThemeToggle(document.querySelector("[data-theme-toggle]"));
  iniciarNotificacionesTiempoReal(); // SSE → notificación si la solicitud aprobada es compatible
}
