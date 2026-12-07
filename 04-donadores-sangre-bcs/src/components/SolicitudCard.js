// Tarjeta de solicitud de sangre (diseño Figma "Solicitudes activas").
//
// Variantes:
//   "publica"    → modo Usuario: sin acciones.
//   "supervisor" → solicitud verificada: − / + de unidades reunidas, insignia
//                  "Meta cubierta" con "Marcar como completada" y "Editar paciente".
//   "pendiente"  → por revisar: insignia "Pendiente de revisión" y botón "Revisar solicitud".
//   "previa"     → vista previa sin acciones.
// Todas las variantes muestran "Puede recibir de: …" (matriz ABO/Rh de
// utils/compatibilidadSangre.js) y, si hay tipo en "Mi sangre", la píldora
// "✓ Compatible contigo" (verde) o "✕ No compatible contigo" (roja).
// Las solicitudes verificadas llevan "Compartir" (Web Share API, utils/share.js)
// con solo datos públicos: datosCompartirSolicitud().
// La tarjeta nunca muestra el teléfono ni el comprobante: esos datos solo
// aparecen en el panel de detalle del supervisor (SolicitudDetalle.js).
import { ICONS } from "./icons.js";
import UnidadesStepper, { metaCubiertaBadge } from "./UnidadesStepper.js";
import { URGENCIAS } from "../utils/constants.js";
import { escapeHtml } from "../utils/format.js";
import { textoRecibeDe, relacionDonante } from "../utils/compatibilidadSangre.js";
import { getPreferencias } from "../services/alertasService.js";

/**
 * Línea "Puede recibir de: …" y, solo si el usuario eligió su tipo en
 * "Mi sangre", el indicador:
 *   verde "✓ Compatible contigo"  → puede donarle a este paciente
 *   rojo  "✕ No compatible contigo" → no puede
 * Sin tipo elegido no se muestra ninguna píldora.
 */
function lineaCompatibilidad(s, miSangre) {
  let indicador = "";
  if (miSangre) {
    const relacion = relacionDonante(miSangre, s.tipoSangre);
    const tipo = escapeHtml(miSangre);
    indicador = relacion
      ? `<span class="compat-badge" title="${relacion === "exacta" ? "Mismo tipo que el tuyo" : `Tu tipo ${tipo} es compatible`}">${ICONS.check}Compatible contigo</span>`
      : `<span class="compat-badge compat-badge--no" title="Tu tipo ${tipo} no puede donar a ${escapeHtml(s.tipoSangre)}">${ICONS.x}No compatible contigo</span>`;
  }
  return `
    <p class="solicitud-card__compat">
      ${ICONS.droplet}
      <span><span class="solicitud-card__compat-label">Puede recibir de:</span> <strong>${escapeHtml(textoRecibeDe(s.tipoSangre))}</strong></span>
      ${indicador}
    </p>`;
}

/**
 * Título y texto para compartir una solicitud por WhatsApp/redes.
 * Solo datos públicos: nunca teléfono ni comprobante (LFPDPPP).
 */
export function datosCompartirSolicitud(s) {
  const faltantes = Math.max(0, s.unidadesRequeridas - s.unidadesReunidas);
  const url = window.location.origin;
  const title = `Urgencia de sangre ${s.tipoSangre} — ${s.hospital}`;
  const text = [
    `🩸 Se solicita apoyo de donadores de sangre para ${s.paciente} en ${s.hospital} (${s.municipio}).`,
    `• Tipo requerido: ${s.tipoSangre} (${s.componente})`,
    `• Puede recibir de: ${textoRecibeDe(s.tipoSangre)}`,
    `• Unidades faltantes: ${faltantes} de ${s.unidadesRequeridas}`,
    `• Horario: ${s.horario}`,
    "Consulta los detalles en Dona BCS:",
  ].join("\n");
  // Sin menú nativo se copia todo (título, texto y enlace) al portapapeles
  return { title, text, url, copia: `${title}\n\n${text}\n${url}` };
}

// Botón circular solo con ícono, a la derecha de los badges de la cabecera
const botonCompartir = (s) =>
  `<button type="button" class="share-icon-btn" data-action="compartir" data-id="${escapeHtml(s.id)}"
           aria-label="Compartir solicitud" title="Compartir solicitud">${ICONS.share}</button>`;

export default function SolicitudCard(s, { variante = "publica", miSangre = getPreferencias().tipoSangre } = {}) {
  const critica = s.urgencia === "critica";
  const urgencia = URGENCIAS[s.urgencia]?.etiqueta ?? "";
  const titleId = `solicitud-${escapeHtml(s.id)}-titulo`;
  const pendiente = variante === "pendiente";

  const estado = pendiente
    ? `<span class="badge badge--pending">Pendiente de revisión</span>`
    : s.verificada
      ? `<span class="badge badge--verified">${ICONS.checkCircle}Verificada</span>`
      : "";

  // Supervisor (solicitud activa): − / + de unidades y cierre al cubrir la meta
  const gestion = variante === "supervisor";
  const meta = gestion && s.metaCubierta ? metaCubiertaBadge() : "";

  // Compartir: toda solicitud verificada (Usuario y Supervisor), no en revisión ni vista previa
  const compartible = s.verificada && (variante === "publica" || gestion);

  let acciones = "";
  if (gestion) {
    acciones = `
      ${
        s.metaCubierta
          ? `<button type="button" class="btn btn--success" data-action="completar" data-id="${escapeHtml(s.id)}">${ICONS.checkCircle}Marcar como completada</button>`
          : ""
      }
      <button type="button" class="btn btn--primary" data-action="detalle" data-id="${escapeHtml(s.id)}">Editar paciente</button>`;
  } else if (pendiente) {
    acciones = `<button type="button" class="btn btn--primary" data-action="detalle" data-id="${escapeHtml(s.id)}">Revisar solicitud</button>`;
  }

  return `
    <article class="solicitud-card ${critica ? "solicitud-card--critica" : ""} ${pendiente ? "solicitud-card--pendiente" : ""}"
             aria-labelledby="${titleId}" data-solicitud-id="${escapeHtml(s.id)}">
      <div class="solicitud-card__top">
        <span class="blood-circle ${critica ? "blood-circle--critica" : ""}" aria-label="Tipo de sangre ${escapeHtml(s.tipoSangre)}">${escapeHtml(s.tipoSangre)}</span>
        <div class="solicitud-card__top-end">
          <div class="solicitud-card__badges">
            <span class="badge ${critica ? "badge--critical" : "badge--high"}">${urgencia}</span>
            ${estado}
            ${meta}
          </div>
          ${compartible ? botonCompartir(s) : ""}
        </div>
      </div>

      <h3 class="solicitud-card__hospital" id="${titleId}">${escapeHtml(s.hospital)}</h3>

      <p class="solicitud-card__patient">${ICONS.user}<span>Paciente: ${escapeHtml(s.paciente)}</span></p>

      ${lineaCompatibilidad(s, miSangre)}

      <p class="solicitud-card__place">${ICONS.mapPin}<span>${escapeHtml(s.municipio)}</span></p>

      <p class="solicitud-card__reason">${escapeHtml(s.motivo)}</p>

      <p class="solicitud-card__component">Componente: ${escapeHtml(s.componente)}</p>

      <div class="solicitud-card__progress">
        ${
          gestion
            ? `<div class="progress-label progress-label--gestion">
                 <span><strong>${s.unidadesReunidas} de ${s.unidadesRequeridas}</strong> unidades reunidas</span>
                 <span class="progress-label__end">${UnidadesStepper(s)}<span>${s.porcentaje}%</span></span>
               </div>`
            : `<p class="progress-label">
                 <span><strong>${s.unidadesReunidas} de ${s.unidadesRequeridas}</strong> unidades reunidas</span>
                 <span>${s.porcentaje}%</span>
               </p>`
        }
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
