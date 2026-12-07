// Punto de entrada (Vite). Carga los estilos globales del App Shell, monta
// el header y arranca el router. El CSS de cada vista lo importa su propio
// módulo, así Vite lo separa y lo carga solo al visitar esa ruta.
import "./styles/variables.css";
import "./styles/shell.css";
import "./styles/main.css";
import "./styles/header-alertas.css";

import Router from "./router/router.js";
import { mountAppShell, setActiveLink } from "./components/AppShell.js";
import { registrarServiceWorker } from "./pwa.js";

const APP_NAME = "Dona BCS";

// Las 3 vistas existen para ambos roles (el de supervisor requiere sesión). El router admite `roles: [...]`
// para limitar una ruta a ciertos roles (si no, redirige a Inicio).
const routes = [
  {
    path: "/",
    title: "Inicio",
    load: () => import("./views/InicioView.js"),
  },
  {
    path: "/registrar-paciente",
    title: "Registrar paciente",
    load: () => import("./views/RegistrarPacienteView.js"),
  },
  {
    path: "/informacion-campanas",
    title: "Información y Campañas",
    // Visible para ambos roles; las acciones de edición solo para Supervisor
    load: () => import("./views/InformacionCampanasView.js"),
  },
  {
    // Acceso privado: /#/supervisor (o /supervisor). No aparece en la navegación.
    path: "/supervisor",
    title: "Acceso de supervisor",
    load: () => import("./views/SupervisorLoginView.js"),
  },
];

const notFound = {
  path: "*",
  title: "Página no encontrada",
  load: () => import("./views/NotFoundView.js"),
};

// El shell reacciona a los eventos del router
window.addEventListener("route:start", (event) => setActiveLink(event.detail.path));
window.addEventListener("route:change", (event) => {
  document.title = `${event.detail.title} — ${APP_NAME}`;
});

mountAppShell();
new Router(routes, document.getElementById("app-content"), { notFound }).init();

// PWA: instalable y disponible sin conexión (public/sw.js)
registrarServiceWorker();
