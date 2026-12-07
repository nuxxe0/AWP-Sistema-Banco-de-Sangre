import "../styles/views/inicio.css";
import {
  getSolicitudesPublicas,
  getSolicitudesVerificadas,
  getSolicitudesPendientes,
  calcularKpis,
  actualizarUnidadesReunidas,
  completarSolicitud,
} from "../services/solicitudesService.js";
import { isSupervisor } from "../services/roleService.js";
import SolicitudCard, { datosCompartirSolicitud } from "../components/SolicitudCard.js";
import { copiarYCompartir } from "../utils/share.js";

/** Toast discreto abajo al centro (visible aunque la página esté desplazada). */
let toastTimer = null;
function mostrarToast(mensaje, tipo = "ok") {
  let toast = document.querySelector(".inicio-toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.className = "inicio-toast";
    toast.setAttribute("role", "status");
    toast.setAttribute("aria-live", "polite");
    document.body.append(toast);
  }
  toast.textContent = mensaje;
  toast.classList.toggle("inicio-toast--error", tipo === "error");
  toast.classList.add("is-visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 3000);
}
import { abrirRevision } from "../components/RevisionModal.js";
import { ICONS } from "../components/icons.js";
import { MUNICIPIOS, TIPOS_SANGRE } from "../utils/constants.js";
import { takeFlash } from "../utils/flash.js";
import { suscribirCambiosSolicitudes } from "../services/eventosService.js";

// Vista · Inicio (Alertas urgentes)
//   Usuario:    solo solicitudes VERIFICADAS y sin datos sensibles
//               (el servicio ya elimina teléfono y comprobante).
//   Supervisor: KPIs + pestañas "Solicitudes activas" / "Pendientes de
//               revisión". Cada tarjeta abre el detalle completo en un modal
//               con las acciones de moderación.
// Filtros y pestaña viven en la URL (?municipio=…&tipo=…&vista=pendientes).
// Tiempo real: suscrita a GET /api/eventos (Server-Sent Events) y recarga al
// volver a la pestaña (visibilitychange), sin recargar la página.

const state = { activas: [], pendientes: [], vista: "activas", filtros: { municipio: "", tipo: "" } };
let quitarEscuchaPreferencias = null; // evita acumular listeners al volver a Inicio
let quitarTiempoReal = null; // conexión SSE + listeners de visibilidad/navegación

function leerUrl(query) {
  const municipio = query.get("municipio") ?? "";
  // URLSearchParams convierte "+" en espacio: "A+" llega como "A "
  const tipo = (query.get("tipo") ?? "").replace(" ", "+");
  state.filtros = {
    municipio: MUNICIPIOS.includes(municipio) ? municipio : "",
    tipo: TIPOS_SANGRE.includes(tipo) ? tipo : "",
  };
  state.vista = isSupervisor() && query.get("vista") === "pendientes" ? "pendientes" : "activas";
}

function escribirUrl() {
  const params = new URLSearchParams();
  if (state.filtros.municipio) params.set("municipio", state.filtros.municipio);
  if (state.filtros.tipo) params.set("tipo", state.filtros.tipo);
  if (state.vista === "pendientes") params.set("vista", "pendientes");
  const search = params.toString();
  window.history.replaceState({}, "", window.location.pathname + (search ? `?${search}` : ""));
}

async function cargarDatos() {
  if (isSupervisor()) {
    [state.activas, state.pendientes] = await Promise.all([getSolicitudesVerificadas(), getSolicitudesPendientes()]);
  } else {
    state.activas = await getSolicitudesPublicas();
    state.pendientes = [];
  }
}

const filtrar = (lista) => {
  const { municipio, tipo } = state.filtros;
  return lista.filter((s) => (!municipio || s.municipio === municipio) && (!tipo || s.tipoSangre === tipo));
};

const listaActual = () => filtrar(state.vista === "pendientes" ? state.pendientes : state.activas);

/* ───────────── Plantillas ───────────── */

function renderKpis() {
  if (!isSupervisor()) return "";
  const { activas, criticas, faltantes } = calcularKpis(state.activas);
  const kpi = (valor, etiqueta, icono, critico = false) => `
    <li class="kpi ${critico ? "kpi--critical" : ""}">
      <div>
        <span class="kpi__value">${valor}</span>
        <span class="kpi__label">${etiqueta}</span>
      </div>
      <span class="kpi__icon">${icono}</span>
    </li>`;
  return `
    <ul class="kpis" aria-label="Indicadores">
      ${kpi(activas, "Alertas activas", ICONS.activity)}
      ${kpi(criticas, "Críticas", ICONS.alertTriangle, true)}
      ${kpi(faltantes, "Unidades faltantes", ICONS.bloodBag)}
    </ul>`;
}

function renderHead() {
  const total = listaActual().length;
  if (!isSupervisor()) {
    return `
      <h2 class="section-head__title">Solicitudes activas</h2>
      <span class="count-badge">${total}</span>
      <span class="section-head__meta">Críticas primero</span>`;
  }
  const pendientes = filtrar(state.pendientes).length;
  const activas = filtrar(state.activas).length;
  const tab = (id, etiqueta, cuenta, extra = "") => `
    <button type="button" role="tab" class="tab ${state.vista === id ? "is-active" : ""}" data-vista="${id}"
            id="tab-${id}" aria-selected="${state.vista === id}" aria-controls="solicitudes-grid">
      <span class="tab__label">${etiqueta}</span>
      <span class="count-badge ${extra}">${cuenta}</span>
    </button>`;
  return `
    <div class="tabs" role="tablist" aria-label="Solicitudes">
      ${tab("activas", "Solicitudes activas", activas)}
      ${tab("pendientes", "Pendientes de revisión", pendientes, pendientes ? "count-badge--alert" : "")}
    </div>
    <span class="section-head__meta">${state.vista === "pendientes" ? "Más antiguas primero" : "Críticas primero"}</span>`;
}

function renderGrid() {
  const lista = listaActual();
  if (!lista.length) {
    const hayFiltros = state.filtros.municipio || state.filtros.tipo;
    if (state.vista === "pendientes" && !hayFiltros) {
      return `
        <div class="empty-state">
          <span class="empty-state__icon">${ICONS.inbox}</span>
          <h3>No hay solicitudes por revisar</h3>
          <p>Las solicitudes enviadas desde “Registrar paciente” aparecerán aquí.</p>
        </div>`;
    }
    return `
      <div class="empty-state">
        <h3>Sin solicitudes con estos filtros</h3>
        <p>Prueba con otro municipio o tipo de sangre.</p>
      </div>`;
  }
  const variante = !isSupervisor() ? "publica" : state.vista === "pendientes" ? "pendiente" : "supervisor";
  return lista.map((s) => SolicitudCard(s, { variante })).join("");
}

const pill = (value, label, checked) => `
  <label class="pill">
    <input type="radio" name="municipio" value="${value}" ${checked ? "checked" : ""} />
    <span>${label}</span>
  </label>`;

/* ───────────── Vista ───────────── */

export default async function InicioView({ query }) {
  leerUrl(query);
  await cargarDatos();
  const { filtros } = state;

  return `
    <section class="inicio" aria-labelledby="inicio-title">
      <h1 id="inicio-title" class="sr-only" tabindex="-1">Solicitudes urgentes de sangre en Baja California Sur</h1>

      <div id="inicio-kpis">${renderKpis()}</div>

      <form class="filtros" id="filtros" aria-label="Filtrar solicitudes">
        <div class="filtros__municipios" role="radiogroup" aria-labelledby="filtro-municipio">
          <span class="filtros__label" id="filtro-municipio">Municipio</span>
          <div class="pills">
            ${pill("", "Todos", !filtros.municipio)}
            ${MUNICIPIOS.map((m) => pill(m, m, filtros.municipio === m)).join("")}
          </div>
        </div>

        <label class="filtros__tipo">
          <span class="filtros__label">Tipo de sangre</span>
          <span class="select">
            <select name="tipo">
              <option value="">Todos</option>
              ${TIPOS_SANGRE.map((t) => `<option value="${t}" ${filtros.tipo === t ? "selected" : ""}>${t}</option>`).join("")}
            </select>
            ${ICONS.chevronDown}
          </span>
        </label>
      </form>

      <div class="section-head" id="inicio-head">${renderHead()}</div>

      <p class="inicio__aviso" id="inicio-aviso" role="status" hidden></p>

      <div class="solicitudes-grid" id="solicitudes-grid" ${isSupervisor() ? 'role="tabpanel"' : ""}>
        ${renderGrid()}
      </div>
    </section>
  `;
}

export function afterRender(root) {
  const vista = root.querySelector(".inicio");
  const form = vista.querySelector("#filtros");
  const kpis = vista.querySelector("#inicio-kpis");
  const head = vista.querySelector("#inicio-head");
  const grid = vista.querySelector("#solicitudes-grid");
  const aviso = vista.querySelector("#inicio-aviso");

  const pintar = () => {
    kpis.innerHTML = renderKpis();
    head.innerHTML = renderHead();
    grid.innerHTML = renderGrid();
    if (isSupervisor()) grid.setAttribute("aria-labelledby", `tab-${state.vista}`);
  };

  const mostrarAviso = (mensaje) => {
    aviso.textContent = mensaje;
    aviso.hidden = false;
  };

  // "Mi sangre" cambió en el header → repinta los indicadores "Compatible contigo"
  quitarEscuchaPreferencias?.();
  const alCambiarPreferencias = () => {
    if (vista.isConnected) grid.innerHTML = renderGrid();
  };
  window.addEventListener("alertas:preferencias", alCambiarPreferencias);
  quitarEscuchaPreferencias = () => window.removeEventListener("alertas:preferencias", alCambiarPreferencias);

  // Tiempo real: otro navegador/celular creó, aprobó o actualizó una solicitud
  quitarTiempoReal?.();
  let recargaPendiente = null;
  let recargando = false;
  const recargar = () => {
    clearTimeout(recargaPendiente);
    // Agrupa avisos seguidos (p. ej. varios clics en − / +) en una sola recarga
    recargaPendiente = setTimeout(async () => {
      if (!vista.isConnected) return quitarTiempoReal?.();
      if (recargando) return recargar();
      recargando = true;
      try {
        await cargarDatos();
        if (vista.isConnected) pintar();
      } catch (error) {
        console.warn("No se pudo actualizar la lista en tiempo real:", error.message);
      } finally {
        recargando = false;
      }
    }, 400);
  };
  const cancelarSse = suscribirCambiosSolicitudes(recargar);
  const alCambiarVisibilidad = () => {
    if (document.visibilityState === "visible") recargar();
  };
  const alSalirDeInicio = (event) => {
    if (event.detail?.path !== "/") quitarTiempoReal?.();
  };
  document.addEventListener("visibilitychange", alCambiarVisibilidad);
  window.addEventListener("route:start", alSalirDeInicio);
  quitarTiempoReal = () => {
    cancelarSse();
    clearTimeout(recargaPendiente);
    document.removeEventListener("visibilitychange", alCambiarVisibilidad);
    window.removeEventListener("route:start", alSalirDeInicio);
    quitarTiempoReal = null;
  };

  // Mensaje que dejó otra vista antes de volver (p. ej. "Cambios guardados")
  const flash = takeFlash();
  if (flash) mostrarAviso(flash);

  form.addEventListener("submit", (event) => event.preventDefault());

  form.addEventListener("change", () => {
    const data = new FormData(form);
    state.filtros = { municipio: data.get("municipio") ?? "", tipo: data.get("tipo") ?? "" };
    pintar();
    escribirUrl();
  });

  vista.addEventListener("click", async (event) => {
    const tab = event.target.closest("[data-vista]");
    if (tab) {
      state.vista = tab.dataset.vista;
      pintar();
      escribirUrl();
      head.querySelector(`[data-vista="${state.vista}"]`)?.focus();
      return;
    }

    // Compartir (Usuario y Supervisor): menú nativo o, si no hay, copiar al portapapeles
    const botonCompartir = event.target.closest("[data-action='compartir']");
    if (botonCompartir) {
      const s = state.activas.find((x) => String(x.id) === botonCompartir.dataset.id);
      if (!s) return;
      // Copia el texto completo (toast) y, si existe, abre también el menú nativo
      const { copiado, compartido } = await copiarYCompartir(datosCompartirSolicitud(s));
      if (copiado) mostrarToast("Datos de la solicitud copiados al portapapeles");
      else if (compartido !== "compartido" && compartido !== "cancelado") {
        mostrarToast("No se pudo copiar la solicitud en este navegador", "error");
      }
      return;
    }

    if (!isSupervisor()) return;

    // Supervisor: − / + de unidades reunidas en la tarjeta
    const stepper = event.target.closest("[data-unidades-delta]");
    if (stepper) {
      await ajustarUnidades(stepper.dataset.id, Number(stepper.dataset.unidadesDelta));
      return;
    }

    // Supervisor: meta cubierta → "Marcar como completada"
    const completar = event.target.closest("[data-action='completar']");
    if (completar) {
      const s = state.activas.find((x) => String(x.id) === completar.dataset.id);
      if (!s || !window.confirm(`¿Marcar como completada la solicitud de ${s.paciente}? Dejará de mostrarse en Inicio.`)) return;
      try {
        await completarSolicitud(s.id);
        await cargarDatos();
        pintar();
        mostrarAviso(`Solicitud de ${s.paciente} marcada como completada: la meta de unidades se cubrió.`);
      } catch (error) {
        mostrarAviso(error.message);
      }
      return;
    }

    // Supervisor: "Editar paciente" / "Revisar solicitud" → modal con detalle completo
    const boton = event.target.closest("[data-action='detalle']");
    if (boton) {
      await abrirRevision(
        boton.dataset.id,
        async (mensaje) => {
          await cargarDatos();
          pintar();
          mostrarAviso(mensaje);
        },
        { onActualizada: reemplazarSolicitud },
      );
    }
  });

  /** Sustituye una solicitud activa: recalcula KPIs y repinta SOLO su tarjeta. */
  function reemplazarSolicitud(s, { enfocarDelta } = {}) {
    const i = state.activas.findIndex((x) => String(x.id) === String(s.id));
    if (i === -1) return;
    state.activas[i] = s;
    kpis.innerHTML = renderKpis();
    const selector = `[data-solicitud-id="${CSS.escape(String(s.id))}"]`;
    const tarjeta = grid.querySelector(selector);
    if (!tarjeta || state.vista !== "activas") return;
    tarjeta.outerHTML = SolicitudCard(s, { variante: "supervisor" });
    if (enfocarDelta !== undefined) {
      const nueva = grid.querySelector(selector);
      const mismo = nueva.querySelector(`[data-unidades-delta="${enfocarDelta}"]:not(:disabled)`);
      (mismo ?? nueva.querySelector("[data-unidades-delta]:not(:disabled), [data-action='completar']"))?.focus();
    }
  }

  const guardando = new Set(); // evita clics simultáneos sobre la misma tarjeta
  async function ajustarUnidades(id, delta) {
    const s = state.activas.find((x) => String(x.id) === String(id));
    if (!s || guardando.has(s.id)) return;
    guardando.add(s.id);
    try {
      const actualizada = await actualizarUnidadesReunidas(s.id, s.unidadesReunidas + delta);
      reemplazarSolicitud(actualizada, { enfocarDelta: delta });
      if (actualizada.metaCubierta && !s.metaCubierta) {
        mostrarAviso(`¡Meta cubierta! La solicitud de ${actualizada.paciente} ya reunió ${actualizada.unidadesRequeridas} unidades.`);
      }
    } catch (error) {
      mostrarAviso(error.message);
    } finally {
      guardando.delete(s.id);
    }
  }
}
