// Herramientas del header (a la izquierda del botón Usuario / Supervisor):
//   1. "Mi sangre": menú con las 8 píldoras de tipo y el municipio opcional.
//      Se guarda anónimo en localStorage y pide permiso de notificaciones.
//   2. Campana: insignia con alertas sin leer y menú con el historial.
// Los menús se cierran con Esc, clic fuera o al cambiar de ruta.
import { ICONS } from "./icons.js";
import { TIPOS_SANGRE, MUNICIPIOS } from "../utils/constants.js";
import { escapeHtml } from "../utils/format.js";
import {
  getPreferencias,
  setPreferencias,
  getAlertas,
  contarNoLeidas,
  marcarLeida,
  marcarTodasLeidas,
  pedirPermiso,
  estadoPermiso,
  iniciarSincronizacion,
} from "../services/alertasService.js";

const tiempo = new Intl.RelativeTimeFormat("es-MX", { numeric: "auto" });

function haceCuanto(iso) {
  const seg = Math.round((Date.now() - new Date(iso)) / 1000);
  if (seg < 60) return "Hace un momento";
  const min = Math.round(seg / 60);
  if (min < 60) return tiempo.format(-min, "minute");
  const h = Math.round(min / 60);
  if (h < 24) return tiempo.format(-h, "hour");
  return tiempo.format(-Math.round(h / 24), "day");
}

/* ───────────── Plantillas ───────────── */

const ESTRUCTURA = `
  <div class="header-menu">
    <button type="button" class="header-btn blood-btn" data-menu-toggle="sangre"
            aria-expanded="false" aria-controls="menu-sangre"></button>
    <div class="header-panel" id="menu-sangre" data-menu-panel="sangre" role="dialog" aria-label="Mi tipo de sangre" hidden></div>
  </div>
  <div class="header-menu">
    <button type="button" class="header-btn bell-btn" data-menu-toggle="alertas"
            aria-expanded="false" aria-controls="menu-alertas">
      ${ICONS.bell}
      <span class="bell-btn__badge" data-badge hidden></span>
    </button>
    <div class="header-panel header-panel--alertas" id="menu-alertas" data-menu-panel="alertas" role="dialog" aria-label="Alertas" hidden></div>
  </div>`;

function botonSangre({ tipoSangre }) {
  return tipoSangre
    ? `${ICONS.droplet}<span class="blood-btn__label">${tipoSangre}</span>${ICONS.chevronDown}`
    : `${ICONS.droplet}<span class="blood-btn__label blood-btn__label--vacio">Mi sangre</span>${ICONS.chevronDown}`;
}

function textoPermiso() {
  switch (estadoPermiso()) {
    case "granted":
      return `<p class="hp-permiso hp-permiso--ok">${ICONS.checkCircle}Notificaciones del navegador activadas.</p>`;
    case "denied":
      return `<p class="hp-permiso">Las notificaciones están bloqueadas. Actívalas en la configuración del sitio de tu navegador; mientras tanto verás las alertas en la campana.</p>`;
    case "unsupported":
      return `<p class="hp-permiso">Tu navegador no admite notificaciones; verás las alertas en la campana.</p>`;
    default:
      return `<button type="button" class="hp-link" data-pedir-permiso>${ICONS.bell}Activar notificaciones del navegador</button>`;
  }
}

function panelSangre() {
  const { tipoSangre, municipio } = getPreferencias();
  return `
    <p class="hp-title">Mi tipo de sangre</p>
    <p class="hp-hint">Te avisaremos cuando una solicitud verificada sea compatible contigo. Se guarda solo en este dispositivo, sin datos personales.</p>
    <div class="hp-pills" role="radiogroup" aria-label="Tipo de sangre">
      ${TIPOS_SANGRE.map(
        (t) => `
        <label class="hp-pill">
          <input type="radio" name="mi-sangre" value="${t}" ${t === tipoSangre ? "checked" : ""} />
          <span>${t}</span>
        </label>`,
      ).join("")}
    </div>
    <label class="hp-field">
      <span>Municipio <span class="hp-opcional">(opcional)</span></span>
      <span class="hp-select">
        <select name="mi-municipio">
          <option value="">Todos</option>
          ${MUNICIPIOS.map((m) => `<option value="${m}" ${m === municipio ? "selected" : ""}>${m}</option>`).join("")}
        </select>
        ${ICONS.chevronDown}
      </span>
    </label>
    <div data-permiso>${tipoSangre ? textoPermiso() : ""}</div>
    ${tipoSangre ? `<button type="button" class="hp-link hp-link--muted" data-quitar>Quitar mi tipo de sangre</button>` : ""}`;
}

function panelAlertas() {
  const alertas = getAlertas();
  const noLeidas = alertas.filter((a) => !a.leida).length;
  const lista = alertas.length
    ? `<ul class="hp-alertas">
        ${alertas
          .map(
            (a) => `
          <li>
            <a class="hp-alerta ${a.leida ? "" : "is-unread"}" href="${escapeHtml(a.url)}" data-link data-alerta-id="${escapeHtml(a.id)}">
              <span class="hp-alerta__icon hp-alerta__icon--${a.tipo === "campana" ? "campana" : "solicitud"}">
                ${a.tipo === "campana" ? ICONS.calendar : ICONS.droplet}
              </span>
              <span class="hp-alerta__body">
                <strong>${escapeHtml(a.titulo)}</strong>
                <span>${escapeHtml(a.texto)}</span>
                <time datetime="${escapeHtml(a.creadaEn)}">${haceCuanto(a.creadaEn)}</time>
              </span>
              ${a.leida ? "" : `<span class="sr-only">(sin leer)</span>`}
            </a>
          </li>`,
          )
          .join("")}
      </ul>`
    : `<div class="hp-empty">
        ${ICONS.bell}
        <p>Sin alertas por ahora.</p>
        <p class="hp-hint">${
          getPreferencias().tipoSangre
            ? "Aquí aparecerán las solicitudes compatibles y las campañas nuevas."
            : "Elige tu tipo de sangre en “Mi sangre” para recibir avisos de solicitudes compatibles."
        }</p>
      </div>`;

  return `
    <div class="hp-head">
      <p class="hp-title">Alertas</p>
      <button type="button" class="hp-link" data-leer-todas ${noLeidas ? "" : "disabled"}>Marcar todas como leídas</button>
    </div>
    ${lista}`;
}

/* ───────────── Montaje ───────────── */

export function mountHeaderAlertas(contenedor) {
  if (!contenedor) return;
  contenedor.innerHTML = ESTRUCTURA;

  const botonSangreEl = contenedor.querySelector("[data-menu-toggle='sangre']");
  const botonCampana = contenedor.querySelector("[data-menu-toggle='alertas']");
  const panelSangreEl = contenedor.querySelector("[data-menu-panel='sangre']");
  const panelAlertasEl = contenedor.querySelector("[data-menu-panel='alertas']");
  const badge = contenedor.querySelector("[data-badge]");
  let abierto = null; // "sangre" | "alertas" | null

  const pintarBotones = () => {
    const prefs = getPreferencias();
    botonSangreEl.innerHTML = botonSangre(prefs);
    botonSangreEl.setAttribute(
      "aria-label",
      prefs.tipoSangre ? `Mi tipo de sangre: ${prefs.tipoSangre}. Cambiar` : "Elegir mi tipo de sangre",
    );
    const n = contarNoLeidas();
    badge.hidden = n === 0;
    badge.textContent = n > 9 ? "9+" : String(n);
    botonCampana.setAttribute("aria-label", n ? `Alertas: ${n} sin leer` : "Alertas");
  };

  const pintarPaneles = () => {
    if (abierto === "sangre") panelSangreEl.innerHTML = panelSangre();
    if (abierto === "alertas") panelAlertasEl.innerHTML = panelAlertas();
  };

  const cerrar = ({ devolverFoco = false } = {}) => {
    if (!abierto) return;
    const boton = abierto === "sangre" ? botonSangreEl : botonCampana;
    contenedor.querySelector(`[data-menu-panel='${abierto}']`).hidden = true;
    boton.setAttribute("aria-expanded", "false");
    abierto = null;
    if (devolverFoco) boton.focus();
  };

  const abrir = (menu) => {
    cerrar();
    abierto = menu;
    const panel = contenedor.querySelector(`[data-menu-panel='${menu}']`);
    pintarPaneles();
    panel.hidden = false;
    contenedor.querySelector(`[data-menu-toggle='${menu}']`).setAttribute("aria-expanded", "true");
    panel.querySelector("input:checked, input, button:not(:disabled), a")?.focus();
  };

  contenedor.addEventListener("click", async (event) => {
    const toggle = event.target.closest("[data-menu-toggle]");
    if (toggle) {
      const menu = toggle.dataset.menuToggle;
      if (abierto === menu) cerrar();
      else abrir(menu);
      return;
    }

    if (event.target.closest("[data-pedir-permiso]")) {
      await pedirPermiso();
      pintarPaneles();
      return;
    }

    if (event.target.closest("[data-quitar]")) {
      setPreferencias({ tipoSangre: null, municipio: "" });
      pintarBotones();
      pintarPaneles();
      botonSangreEl.focus();
      return;
    }

    if (event.target.closest("[data-leer-todas]")) {
      marcarTodasLeidas();
      return;
    }

    // Abrir una alerta: se marca leída y el router navega (enlace [data-link])
    const alerta = event.target.closest("[data-alerta-id]");
    if (alerta) {
      marcarLeida(alerta.dataset.alertaId);
      cerrar();
    }
  });

  contenedor.addEventListener("change", async (event) => {
    const { name } = event.target;
    if (name !== "mi-sangre" && name !== "mi-municipio") return;
    const prefs = getPreferencias();
    if (name === "mi-sangre") {
      setPreferencias({ ...prefs, tipoSangre: event.target.value });
      pintarBotones();
      panelSangreEl.querySelector("[data-permiso]").innerHTML = textoPermiso();
      // Mismo gesto del usuario: el navegador permite pedir el permiso aquí
      await pedirPermiso();
      const enfocado = document.activeElement;
      pintarPaneles();
      if (enfocado?.name === "mi-sangre") panelSangreEl.querySelector("input:checked")?.focus();
    } else {
      setPreferencias({ ...prefs, municipio: event.target.value });
    }
  });

  // Cerrar con Esc o con clic fuera
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && abierto) cerrar({ devolverFoco: true });
  });
  document.addEventListener("click", (event) => {
    // composedPath: sirve aunque el panel se haya repintado durante el clic
    if (abierto && !event.composedPath().includes(contenedor)) cerrar();
  });
  window.addEventListener("route:start", () => cerrar());

  // Alertas nuevas (también desde otra pestaña, vía evento "storage")
  const actualizar = () => {
    pintarBotones();
    if (abierto === "alertas") pintarPaneles();
  };
  window.addEventListener("alertas:cambio", actualizar);
  window.addEventListener("alertas:preferencias", pintarBotones);
  window.addEventListener("storage", (event) => {
    if (event.key?.startsWith("dona-bcs:alertas") || event.key === "dona-bcs:mi-sangre") actualizar();
  });

  pintarBotones();
  iniciarSincronizacion(); // reenvía a la API una preferencia que quedó pendiente sin conexión
}
