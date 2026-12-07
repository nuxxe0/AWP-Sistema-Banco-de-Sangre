/* =====================================================================
   Service Worker de Dona BCS
   ---------------------------------------------------------------------
   Estrategias (solo peticiones GET del MISMO origen; la API en
   localhost:3001 no se intercepta: la maneja apiClient.js con su propia
   copia en localStorage):

   - Navegación (abrir /, /registrar-paciente…): NETWORK FIRST
       red (máx. 4 s) → se guarda como App Shell → sin red: App Shell en caché.
   - Recursos estáticos del App Shell (JS, CSS, fuentes, íconos, manifest):
       CACHE FIRST en producción (archivos con hash en /assets/).
   - Datos semilla /data/*.json: NETWORK FIRST con respaldo en caché.
   - Modo desarrollo (registrado como /sw.js?dev=1 por Vite): NETWORK FIRST
     para todo, así los cambios de código se ven al recargar y aun así la
     app abre sin conexión con la última versión cargada.

   Precarga:
   - Al instalar: App Shell + íconos + datos semilla y, en producción, la
     lista de archivos de la compilación (precache-manifest.json, la genera
     vite.config.js).
   - La página envía además la lista de recursos que ya cargó ("precache"),
     para no depender de la primera visita.

   Cambia VERSION al modificar este archivo o los íconos.
   ===================================================================== */

const VERSION = "v1";
const DEV = new URL(self.location.href).searchParams.get("dev") === "1";
const CACHE_SHELL = `dona-bcs-shell-${VERSION}`;
const CACHE_RUNTIME = `dona-bcs-runtime-${VERSION}`;
const APP_SHELL_URL = "/"; // index.html: el router SPA pinta cualquier ruta
const TIMEOUT_NAVEGACION_MS = 4000;

const PRECARGA = [
  APP_SHELL_URL,
  "/manifest.json",
  "/icons/icon.svg",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-192.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png",
  "/data/solicitudes.json",
  "/data/publicaciones.json",
];

/* ───────────── Ciclo de vida ───────────── */

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_SHELL);
      await guardarVarios(cache, PRECARGA);
      if (!DEV) {
        // Producción: todos los JS/CSS con hash de la compilación (incluye las vistas)
        try {
          const respuesta = await fetch("/precache-manifest.json", { cache: "no-store" });
          if (respuesta.ok) {
            const { archivos = [] } = await respuesta.json();
            await guardarVarios(await caches.open(CACHE_RUNTIME), archivos);
          }
        } catch {
          /* sin manifiesto de precarga: se llenará al navegar */
        }
      }
      await self.skipWaiting(); // la nueva versión toma el control sin esperar
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const vigentes = [CACHE_SHELL, CACHE_RUNTIME];
      const nombres = await caches.keys();
      await Promise.all(
        nombres.filter((n) => n.startsWith("dona-bcs-") && !vigentes.includes(n)).map((n) => caches.delete(n)),
      );
      await self.clients.claim(); // controla también la pestaña ya abierta
    })(),
  );
});

/** Guarda varias URL sin que una falla cancele todo (cache.addAll es todo o nada). */
async function guardarVarios(cache, urls) {
  await Promise.allSettled(
    [...new Set(urls)].map(async (url) => {
      const respuesta = await fetch(url, { cache: "no-cache" });
      if (respuesta.ok) await cache.put(url, respuesta);
    }),
  );
}

/* ───────────── Mensajes desde la página ───────────── */

self.addEventListener("message", (event) => {
  const { tipo, urls } = event.data ?? {};
  if (tipo === "precache" && Array.isArray(urls)) {
    const mismas = urls.filter((u) => {
      try {
        return new URL(u, self.location.origin).origin === self.location.origin;
      } catch {
        return false;
      }
    });
    event.waitUntil(caches.open(CACHE_RUNTIME).then((cache) => guardarVarios(cache, mismas)));
  }
});

/* ───────────── Intercepción de peticiones ───────────── */

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // API REST y otros dominios: sin tocar
  if (url.pathname === "/sw.js") return;

  if (request.mode === "navigate") {
    event.respondWith(navegacion(request));
    return;
  }
  if (DEV || url.pathname.startsWith("/data/") || url.pathname === "/precache-manifest.json") {
    event.respondWith(networkFirst(request));
    return;
  }
  const estatico =
    url.pathname.startsWith("/assets/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/manifest.json" ||
    ["script", "style", "font", "image", "manifest"].includes(request.destination);
  event.respondWith(estatico ? cacheFirst(request) : networkFirst(request));
});

/** NETWORK FIRST para navegación: siempre guarda la última versión del App Shell. */
async function navegacion(request) {
  const cache = await caches.open(CACHE_SHELL);
  try {
    const respuesta = await conTiempoLimite(fetch(request), TIMEOUT_NAVEGACION_MS);
    if (respuesta.ok) await cache.put(APP_SHELL_URL, respuesta.clone());
    return respuesta;
  } catch {
    return (
      (await cache.match(APP_SHELL_URL)) ??
      new Response(
        "<!doctype html><meta charset='utf-8'><title>Dona BCS</title><body style='font-family:system-ui;padding:2rem'>" +
          "<h1>Sin conexión</h1><p>Abre Dona BCS una vez con internet para poder usarla sin conexión.</p>" +
          "<p>En una emergencia médica llama al 911.</p></body>",
        { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } },
      )
    );
  }
}

/** CACHE FIRST: archivos que no cambian (con hash) y los íconos. */
async function cacheFirst(request) {
  const enCache = await caches.match(request);
  if (enCache) return enCache;
  try {
    const respuesta = await fetch(request);
    if (respuesta.ok && respuesta.type === "basic") {
      const cache = await caches.open(CACHE_RUNTIME);
      await cache.put(request, respuesta.clone());
    }
    return respuesta;
  } catch {
    return new Response("", { status: 504, statusText: "Sin conexión" });
  }
}

/** NETWORK FIRST con respaldo en caché. */
async function networkFirst(request) {
  try {
    const respuesta = await fetch(request);
    if (respuesta.ok && respuesta.type === "basic") {
      const cache = await caches.open(CACHE_RUNTIME);
      await cache.put(request, respuesta.clone());
    }
    return respuesta;
  } catch {
    // En desarrollo Vite agrega ?t=… a los módulos: se intenta también sin la query
    return (
      (await caches.match(request)) ??
      (await caches.match(request, { ignoreSearch: true })) ??
      new Response("", { status: 504, statusText: "Sin conexión" })
    );
  }
}

function conTiempoLimite(promesa, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("tiempo agotado")), ms);
    promesa.then(
      (v) => { clearTimeout(timer); resolve(v); },
      (e) => { clearTimeout(timer); reject(e); },
    );
  });
}

/* ───────────── Notificaciones ───────────── */

// Al tocar una notificación nativa: enfoca la ventana de Dona BCS (y navega
// a la alerta) o abre una nueva si la app estaba cerrada.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const { url = "/", alertaId = null } = event.notification.data ?? {};
  const destino = new URL(url, self.location.origin).href;

  event.waitUntil(
    (async () => {
      const ventanas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const ventana = ventanas.find((c) => new URL(c.url).origin === self.location.origin);
      if (ventana) {
        ventana.postMessage({ tipo: "navegar", url, alertaId }); // el router de la SPA navega sin recargar
        return ventana.focus();
      }
      return self.clients.openWindow(destino);
    })(),
  );
});
