// Tarjeta de solicitud de sangre (diseño Figma "Solicitudes activas").
// Los botones "Editar paciente" y "Ver compatibles" solo se muestran en
// modo Supervisor.
import { ICONS } from "./icons.js";
import { URGENCIAS } from "../utils/constants.js";
import { escapeHtml } from "../utils/format.js";

export default function SolicitudCard(s, { supervisor = false } = {}) {
  const critica = s.urgencia === "critica";
  const urgencia = URGENCIAS[s.urgencia]?.etiqueta ?? "";
  const titleId = `solicitud-${escapeHtml(s.id)}-titulo`;

  const verificada = s.verificada
    ? `<span class="badge badge--verified">${ICONS.checkCircle}Verificada</span>`
    : "";

  const acciones = supervisor
    ? `
      <div class="solicitud-card__actions">
        <a class="btn btn--primary" href="/registrar-paciente?paciente=${encodeURIComponent(s.pacienteId)}" data-link>Editar paciente</a>
        <button type="button" class="btn btn--outline" data-action="compatibles" data-tipo="${escapeHtml(s.tipoSangre)}">Ver compatibles</button>
      </div>`
    : "";

  return `
    <article class="solicitud-card ${critica ? "solicitud-card--critica" : ""}" aria-labelledby="${titleId}">
      <div class="solicitud-card__top">
        <span class="blood-circle ${critica ? "blood-circle--critica" : ""}" aria-label="Tipo de sangre ${escapeHtml(s.tipoSangre)}">${escapeHtml(s.tipoSangre)}</span>
        <div class="solicitud-card__badges">
          <span class="badge ${critica ? "badge--critical" : "badge--high"}">${urgencia}</span>
          ${verificada}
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
      ${acciones}
    </article>
  `;
}
