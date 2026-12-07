// Tarjetas de Información y Campañas (diseño Figma).
//   CampanaCard  → "Próximas Campañas en BCS"
//   ArticuloCard → "Artículos Informativos"
// Los íconos de Editar / Eliminar SOLO se generan en modo Supervisor:
// en modo Usuario no existen en el DOM.
// Las acciones usan [data-pub-action] y las atiende InformacionCampanasView.
import { ICONS } from "./icons.js";
import { ESTADOS_CAMPANA } from "../utils/constants.js";
import { escapeHtml } from "../utils/format.js";
import { fechaLegible, hora12 } from "../utils/fechas.js";

export const ESTADO_CAMPANA_UI = {
  [ESTADOS_CAMPANA.PROXIMA]: { etiqueta: "Próxima campaña", clase: "pub-badge--proxima" },
  [ESTADOS_CAMPANA.EN_CURSO]: { etiqueta: "En curso", clase: "pub-badge--en-curso" },
  [ESTADOS_CAMPANA.FINALIZADA]: { etiqueta: "Finalizada", clase: "pub-badge--finalizada" },
};

/** "Hoy · 9:00 AM - 3:00 PM" */
export const fechaHorario = (c) => `${fechaLegible(c.fecha)} · ${hora12(c.horaInicio)} - ${hora12(c.horaFin)}`;

/** "HGZ No. 38 IMSS · Los Cabos" (sin repetir el municipio si ya viene en el nombre). */
export const institucionMunicipio = (c) =>
  c.municipio && !c.institucion.includes(c.municipio) ? `${c.institucion} · ${c.municipio}` : c.institucion;

export const estadoBadge = (estado) => {
  const ui = ESTADO_CAMPANA_UI[estado] ?? ESTADO_CAMPANA_UI[ESTADOS_CAMPANA.PROXIMA];
  return `<span class="pub-badge ${ui.clase}">${ui.etiqueta}</span>`;
};

function controlesSupervisor(p, tipoTexto) {
  const titulo = escapeHtml(p.titulo);
  return `
    <div class="pub-card__controls">
      <button type="button" class="icon-btn" data-pub-action="editar" data-id="${escapeHtml(p.id)}"
              aria-label="Editar ${tipoTexto}: ${titulo}" title="Editar">${ICONS.pencil}</button>
      <button type="button" class="icon-btn icon-btn--danger" data-pub-action="eliminar" data-id="${escapeHtml(p.id)}"
              aria-label="Eliminar ${tipoTexto}: ${titulo}" title="Eliminar">${ICONS.trash}</button>
    </div>`;
}

export function CampanaCard(c, { supervisor = false } = {}) {
  const titleId = `campana-${escapeHtml(c.id)}-titulo`;
  return `
    <article class="pub-card campana-card ${c.estado === ESTADOS_CAMPANA.FINALIZADA ? "is-finalizada" : ""}"
             aria-labelledby="${titleId}">
      <div class="pub-card__top">
        ${estadoBadge(c.estado)}
        ${supervisor ? controlesSupervisor(c, "campaña") : ""}
      </div>

      <p class="campana-card__institucion">${escapeHtml(institucionMunicipio(c))}</p>
      <h3 class="pub-card__title" id="${titleId}">${escapeHtml(c.titulo)}</h3>

      <ul class="campana-card__meta">
        <li>${ICONS.calendar}<span>${escapeHtml(fechaHorario(c))}</span></li>
        <li>${ICONS.mapPin}<span>${escapeHtml(c.sede)}</span></li>
      </ul>

      <div class="campana-card__actions">
        <button type="button" class="btn btn--primary" data-pub-action="ver" data-id="${escapeHtml(c.id)}">Ver detalles</button>
        <button type="button" class="btn btn--outline" data-pub-action="compartir" data-id="${escapeHtml(c.id)}">
          ${ICONS.share}Compartir
        </button>
      </div>
    </article>`;
}

export function ArticuloCard(a, { supervisor = false } = {}) {
  const titleId = `articulo-${escapeHtml(a.id)}-titulo`;
  return `
    <article class="pub-card articulo-card" aria-labelledby="${titleId}">
      <div class="pub-card__top">
        <span class="pub-tag">${escapeHtml(a.categoria)}</span>
        ${supervisor ? controlesSupervisor(a, "artículo") : ""}
      </div>

      <h3 class="pub-card__title" id="${titleId}">${escapeHtml(a.titulo)}</h3>
      <p class="articulo-card__resumen">${escapeHtml(a.resumen)}</p>

      <div class="articulo-card__footer">
        <span class="articulo-card__lectura">${ICONS.clock}${a.lecturaMin} min lectura</span>
        <button type="button" class="link-btn" data-pub-action="leer" data-id="${escapeHtml(a.id)}"
                aria-label="Leer artículo: ${escapeHtml(a.titulo)}">Leer artículo${ICONS.arrowRight}</button>
      </div>
    </article>`;
}
