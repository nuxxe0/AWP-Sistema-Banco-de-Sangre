// Tarjeta de solicitud de sangre (diseño Figma "Solicitudes activas").
//
// Variantes:
//   "publica"    → modo Usuario: sin acciones.
//   "supervisor" → solicitud verificada: botón "Editar paciente" (abre el detalle).
//   "pendiente"  → por revisar: insignia "Pendiente de revisión" y botón "Revisar solicitud".
//   "previa"     → vista previa sin acciones.
// La tarjeta nunca muestra el teléfono ni el comprobante: esos datos solo
// aparecen en el panel de detalle del supervisor (SolicitudDetalle.js).
import { ICONS } from "./icons.js";
import { URGENCIAS } from "../utils/constants.js";
import { escapeHtml } from "../utils/format.js";

export default function SolicitudCard(s, { variante = "publica" } = {}) {
  const critica = s.urgencia === "critica";
  const urgencia = URGENCIAS[s.urgencia]?.etiqueta ?? "";
  const titleId = `solicitud-${escapeHtml(s.id)}-titulo`;
  const pendiente = variante === "pendiente";

  const estado = pendiente
    ? `<span class="badge badge--pending">Pendiente de revisión</span>`
    : s.verificada
      ? `<span class="badge badge--verified">${ICONS.checkCircle}Verificada</span>`
      : "";

  let acciones = "";
  if (variante === "supervisor") {
    acciones = `<button type="button" class="btn btn--primary" data-action="detalle" data-id="${escapeHtml(s.id)}">Editar paciente</button>`;
  } else if (pendiente) {
    acciones = `<button type="button" class="btn btn--primary" data-action="detalle" data-id="${escapeHtml(s.id)}">Revisar solicitud</button>`;
  }

  return `
    <article class="solicitud-card ${critica ? "solicitud-card--critica" : ""} ${pendiente ? "solicitud-card--pendiente" : ""}"
             aria-labelledby="${titleId}">
      <div class="solicitud-card__top">
        <span class="blood-circle ${critica ? "blood-circle--critica" : ""}" aria-label="Tipo de sangre ${escapeHtml(s.tipoSangre)}">${escapeHtml(s.tipoSangre)}</span>
        <div class="solicitud-card__badges">
          <span class="badge ${critica ? "badge--critical" : "badge--high"}">${urgencia}</span>
          ${estado}
        </div>
      </div>

      <h3 class="solicitud-card__hospital" id="${titleId}">${escapeHtml(s.hospital)}</h3>

      <p class="solicitud-card__patient">${ICONS.user}<span>Paciente: ${escapeHtml(s.paciente)}</span></p>

      <p class="solicitud-card__place">${ICONS.mapPin}<span>${escapeHtml(s.municipio)}</span></p>

      <p class="solicitud-card__reason">${escapeHtml(s.motivo)}</p>

      <p class="solicitud-card__component">Componente: ${escapeHtml(s.componente)}</p>

      <div class="solicitud-card__progress">
        <p class="progress-label">
          <span><strong>${s.unidadesReunidas} de ${s.unidadesRequeridas}</strong> unidades reunidas</span>
          <span>${s.porcentaje}%</span>
        </p>
        <div class="progress" role="progressbar" aria-label="Unidades reunidas"
             aria-valuemin="0" aria-valuemax="${s.unidadesRequeridas}" aria-valuenow="${s.unidadesReunidas}"
             aria-valuetext="${s.unidadesReunidas} de ${s.unidadesRequeridas} unidades">
          <span class="progress__bar" style="width: ${s.porcentaje}%"></span>
        </div>
      </div>

      <p class="solicitud-card__schedule">${ICONS.clock}<span>${escapeHtml(s.horario)}</span></p>
      ${acciones ? `<div class="solicitud-card__actions">${acciones}</div>` : ""}
    </article>
  `;
}
