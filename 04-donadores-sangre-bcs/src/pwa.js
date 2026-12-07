// Registro del Service Worker (public/sw.js) — desarrollo y producción.
//   Desarrollo: /sw.js?dev=1 → Network First para todo (los cambios se ven
//               al recargar) y aun así abre sin conexión.
//   Producción: Cache First para los archivos con hash de /assets/.
import { marcarLeida } from "./services/alertasService.js";

const navegar = (url) => window.dispatchEvent(new CustomEvent("app:navigate", { detail: { url } }));

/** Pide al SW guardar lo que esta página ya cargó (main.js, CSS, la vista actual…). */
function precargarRecursosCargados(registro) {
  const urls = [
    "/",
    ...performance
      .getEntriesByType("resource")
      .map((e) => e.name)
      .filter((u) => u.startsWith(window.location.origin)),
  ];
  (registro.active ?? navigator.serviceWorker.controller)?.postMessage({ tipo: "precache", urls });
}

export function registrarServiceWorker() {
  if (!("serviceWorker" in navigator)) return;

  // Mensajes del SW: tocar una notificación con la app abierta → navegar sin recargar
  navigator.serviceWorker.addEventListener("message", (event) => {
    const { tipo, url, alertaId } = event.data ?? {};
    if (tipo !== "navegar" || !url) return;
    if (alertaId) marcarLeida(alertaId);
    navegar(url);
  });

  window.addEventListener("load", async () => {
    try {
      const registro = await navigator.serviceWorker.register(`/sw.js${import.meta.env.DEV ? "?dev=1" : ""}`, {
        scope: "/",
      });
      await navigator.serviceWorker.ready;
      precargarRecursosCargados(registro);
      // Las vistas se cargan bajo demanda: al navegar se vuelven a enviar los recursos nuevos
      window.addEventListener("route:change", () => setTimeout(() => precargarRecursosCargados(registro), 500));
    } catch (error) {
      console.warn("No se pudo registrar el Service Worker:", error.message);
    }
  });
}
