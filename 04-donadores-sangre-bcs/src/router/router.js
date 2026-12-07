import { getRole } from "../services/roleService.js";

/** Carpeta base de la app ("" en la raíz). Vite la expone en BASE_URL. */
const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

/**
 * Navegación desde el código de una vista. Las vistas no conocen la
 * instancia del router: emiten un evento y el router lo atiende.
 */
export function go(path, { replace = false } = {}) {
  window.dispatchEvent(new CustomEvent("app:navigate", { detail: { url: `${BASE}${path}`, replace } }));
}

/**
 * Router SPA con History API.
 * - Intercepta los enlaces con [data-link] y usa pushState / popstate.
 * - Carga cada vista con import() dinámico (Vite separa su JS y su CSS).
 * - SOLO escribe en `root` (#app-content). Avisa al shell con los eventos
 *   "route:start" y "route:change".
 * - Una ruta con `roles` solo está disponible para esos roles; si el rol no
 *   coincide, redirige a Inicio.
 * - Acepta también rutas con hash: /#/supervisor equivale a /supervisor
 *   (funciona en el hosting sin reglas de reescritura).
 */
export default class Router {
  constructor(routes, root, { notFound }) {
    this.routes = routes;
    this.root = root;
    this.notFound = notFound;
    this.renderId = 0;
    this.isFirstRender = true;

    window.addEventListener("popstate", () => this.render());
    window.addEventListener("hashchange", () => this.render());

    window.addEventListener("app:navigate", (event) => this.navigate(event.detail.url, event.detail));

    // Al cambiar de rol se vuelve a pintar la ruta actual (o se redirige)
    window.addEventListener("role:change", () => this.render({ silent: true }));

    document.addEventListener("click", (event) => {
      const link = event.target.closest("a[data-link]");
      if (!link) return;
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const url = new URL(link.href);
      if (url.origin !== window.location.origin) return;
      event.preventDefault();
      this.navigate(url.pathname + url.search);
    });
  }

  /** Ruta lógica actual sin la carpeta base: "/", "/registrar-paciente"… */
  getPath() {
    // /#/supervisor → "/supervisor"
    if (window.location.hash.startsWith("#/")) return window.location.hash.slice(1).replace(/\/+$/, "") || "/";
    let path = window.location.pathname;
    if (BASE && path.startsWith(BASE)) path = path.slice(BASE.length);
    if (path.length > 1) path = path.replace(/\/+$/, "");
    return path || "/";
  }

  navigate(url, { replace = false } = {}) {
    if (url === window.location.pathname + window.location.search && !window.location.hash.startsWith("#/")) return;
    window.history[replace ? "replaceState" : "pushState"]({}, "", url);
    this.render();
  }

  resolve() {
    const path = this.getPath();
    const route = this.routes.find((r) => r.path === path);
    if (!route) return { route: this.notFound, path };
    if (route.roles && !route.roles.includes(getRole())) return { redirect: "/" };
    return { route, path };
  }

  /** @param {{silent?: boolean}} options  silent: sin estado de carga (cambio de rol) */
  async render({ silent = false } = {}) {
    const renderId = ++this.renderId;
    const { route, path, redirect } = this.resolve();
    if (redirect) {
      window.history.replaceState({}, "", `${BASE}${redirect}`);
      this.render({ silent });
      return;
    }

    const query = new URLSearchParams(window.location.search);
    const detail = { path, title: route.title };
    window.dispatchEvent(new CustomEvent("route:start", { detail }));

    this.root.setAttribute("aria-busy", "true");
    if (!silent) this.root.innerHTML = `<p class="app-loading" role="status">Cargando…</p>`;

    try {
      const module = await route.load();
      const html = await module.default({ query, path });
      if (renderId !== this.renderId) return; // llegó otra navegación mientras tanto
      this.root.innerHTML = html;
      module.afterRender?.(this.root, { query, path });
    } catch (error) {
      if (renderId !== this.renderId) return;
      console.error(error);
      this.root.innerHTML = `
        <section class="empty-state" role="alert">
          <h1 tabindex="-1">No pudimos cargar esta sección</h1>
          <p>Revisa tu conexión e inténtalo de nuevo.</p>
          <button type="button" class="btn btn--primary" data-retry>Reintentar</button>
        </section>`;
      this.root.querySelector("[data-retry]").addEventListener("click", () => this.render());
    }

    this.root.setAttribute("aria-busy", "false");
    window.dispatchEvent(new CustomEvent("route:change", { detail }));

    // Accesibilidad: al navegar, llevar el foco al título de la nueva vista
    if (!this.isFirstRender && !silent) {
      window.scrollTo(0, 0);
      this.root.querySelector("h1")?.focus({ preventScroll: true });
    }
    this.isFirstRender = false;
  }

  init() {
    this.render();
  }
}
