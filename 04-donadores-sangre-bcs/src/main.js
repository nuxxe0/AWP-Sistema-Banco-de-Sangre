// Punto de entrada (Vite). Carga los estilos globales del App Shell, monta
// el header y arranca el router. El CSS de cada vista lo importa su propio
// módulo, así Vite lo separa y lo carga solo al visitar esa ruta.
import "./styles/variables.css";
import "./styles/shell.css";
import "./styles/main.css";

import Router from "./router/router.js";
import { mountAppShell, setActiveLink } from "./components/AppShell.js";
import { ROLES } from "./services/roleService.js";

const APP_NAME = "Dona BCS";

// `roles`: la ruta solo existe para esos roles (si no, se redirige a Inicio).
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
    path: "/quiero-ser-donador",
    title: "Quiero ser Donador",
    roles: [ROLES.USUARIO],
    load: () => import("./views/QuieroSerDonadorView.js"),
  },
  {
    path: "/informacion-campanas",
    title: "Información y Campañas",
    // Visible para ambos roles; las acciones de edición solo para Supervisor
    load: () => import("./views/InformacionCampanasView.js"),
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
