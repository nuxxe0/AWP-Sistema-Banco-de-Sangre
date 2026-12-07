// Componente del SHELL (header).
// - Marca el enlace activo de la navegación (mismos 3 enlaces en ambos roles).
// - Muestra "Cerrar sesión" solo con sesión de supervisor (login en /#/supervisor).
// - Monta "Mi sangre" y la campana de alertas (HeaderAlertas.js).
// - Muestra el aviso "Modo sin conexión" (ConexionBanner.js).
// - Botón luna/sol de modo claro / oscuro (ThemeToggle.js).
// - Notificaciones de compatibilidad en tiempo real (notificacionesTiempoReal.js).
import { getRole, ROLES } from "../services/roleService.js";
import { logout, verificarSesion } from "../services/authService.js";
import { go } from "../router/router.js";
import { mountHeaderAlertas } from "./HeaderAlertas.js";
import { mountConexionBanner } from "./ConexionBanner.js";
import { mountThemeToggle } from "./ThemeToggle.js";
import { iniciarNotificacionesTiempoReal } from "../services/notificacionesTiempoReal.js";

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
  document.querySelector("[data-logout]").hidden = role !== ROLES.SUPERVISOR;
  document.documentElement.dataset.role = role;
}

export function mountAppShell() {
  // "Cerrar sesión": borra el token y vuelve al acceso público (/)
  document.querySelector("[data-logout]").addEventListener("click", () => {
    logout();
    go("/");
  });
  window.addEventListener("role:change", syncRole);
  syncRole();
  verificarSesion(); // token caducado o inválido → vuelve a modo usuario
  mountHeaderAlertas(document.querySelector("[data-header-alertas]"));
  mountConexionBanner();
  mountThemeToggle(document.querySelector("[data-theme-toggle]"));
  iniciarNotificacionesTiempoReal(); // SSE → notificación si la solicitud aprobada es compatible
}
