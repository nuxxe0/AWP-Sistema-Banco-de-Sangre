// Panel de detalle EXCLUSIVO del supervisor (se muestra dentro del modal).
// Incluye los datos sensibles: teléfono del familiar/responsable y el
// comprobante médico adjunto. Las acciones dependen del estado:
//   pendiente  → Aceptar y publicar · Rechazar · Editar · Eliminar
//   verificada → − / + de unidades · Editar · Dar de baja
//                (+ "Marcar como completada" cuando la meta está cubierta)
import { ICONS } from "./icons.js";
import UnidadesStepper, { metaCubiertaBadge } from "./UnidadesStepper.js";
import { URGENCIAS, ESTADOS } from "../utils/constants.js";
import { escapeHtml } from "../utils/format.js";
import { formatBytes } from "../utils/files.js";

const fecha = new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeStyle: "short" });
const formatoFecha = (iso) => (iso ? fecha.format(new Date(iso)) : "—");

const ESTADO_ETIQUETA = {
  [ESTADOS.PENDIENTE]: `<span class="badge badge--pending">Pendiente de revisión</span>`,
  [ESTADOS.VERIFICADA]: `<span class="badge badge--verified">${ICONS.checkCircle}Verificada</span>`,
  [ESTADOS.RECHAZADA]: `<span class="badge badge--critical">Rechazada</span>`,
};

function comprobante(c) {
  if (!c?.dataUrl) {
    return `
      <div class="detalle__sin-archivo">
        ${ICONS.fileText}
        <span>Sin comprobante adjunto (registro de demostración).</span>
      </div>`;
  }
  const info = `${escapeHtml(c.nombre)} · ${formatBytes(c.tamano ?? 0)}`;
  if (c.tipo === "application/pdf") {
    return `
      <div class="detalle__archivo">
        <iframe class="detalle__pdf" data-pdf title="Comprobante médico (PDF)"></iframe>
        <p class="detalle__archivo-info">${ICONS.fileText}<span>${info}</span>
          <a href="#" data-blob-link target="_blank" rel="noopener">Abrir en otra pestaña</a></p>
      </div>`;
  }
  return `
    <div class="detalle__archivo">
      <a href="#" data-blob-link target="_blank" rel="noopener" title="Ver en tamaño completo">
        <img class="detalle__imagen" src="${c.dataUrl}" alt="Foto de la solicitud u orden del banco de sangre" />
      </a>
      <p class="detalle__archivo-info">${ICONS.fileText}<span>${info}</span></p>
    </div>`;
}

const dato = (etiqueta, valor) => `<div><dt>${etiqueta}</dt><dd>${valor}</dd></div>`;

/** "UNIDADES": en una solicitud activa incluye el control − / + y "Meta cubierta". */
export function unidadesDato(s) {
  const activa = s.estado === ESTADOS.VERIFICADA;
  return `
    <dt>Unidades</dt>
    <dd class="detalle__unidades">
      <span>${s.unidadesReunidas} de ${s.unidadesRequeridas} reunidas (${s.porcentaje}%)</span>
      ${activa ? UnidadesStepper(s) : ""}
      ${activa && s.metaCubierta ? metaCubiertaBadge() : ""}
    </dd>`;
}

/** Botones inferiores según el estado (se vuelven a pintar al cambiar las unidades). */
export function accionesDetalle(s) {
  const editar = (clase) =>
    `<a class="btn ${clase}" href="/registrar-paciente?editar=${encodeURIComponent(s.id)}" data-link>Editar solicitud</a>`;
  if (s.estado === ESTADOS.PENDIENTE) {
    return `
      <button type="button" class="btn btn--primary" data-modal-action="aceptar">${ICONS.check}Aceptar y publicar</button>
      <button type="button" class="btn btn--outline" data-modal-action="rechazar">Rechazar</button>
      ${editar("btn--outline")}
      <button type="button" class="btn btn--danger-link" data-modal-action="eliminar">Eliminar</button>`;
  }
  return `
    ${
      s.estado === ESTADOS.VERIFICADA && s.metaCubierta
        ? `<button type="button" class="btn btn--success" data-modal-action="completar">${ICONS.checkCircle}Marcar como completada</button>`
        : ""
    }
    ${editar(s.metaCubierta ? "btn--outline" : "btn--primary")}
    <button type="button" class="btn btn--danger-link" data-modal-action="eliminar">Dar de baja</button>`;
}

export default function SolicitudDetalle(s) {
  const telefono = s.telefono
    ? `<a class="detalle__tel" href="tel:+52${s.telefono.replace(/\D/g, "")}">${ICONS.phone}${escapeHtml(s.telefono)}</a>`
    : "No registrado";
  const acciones = accionesDetalle(s);

  return `
    <div class="detalle">
      <div class="detalle__resumen">
        <span class="blood-circle ${s.urgencia === "critica" ? "blood-circle--critica" : ""}">${escapeHtml(s.tipoSangre)}</span>
        <div>
          <p class="detalle__paciente">${escapeHtml(s.paciente)}</p>
          <p class="detalle__hospital">${escapeHtml(s.hospital)} · ${escapeHtml(s.municipio)}</p>
        </div>
        <div class="detalle__badges">
          <span class="badge ${s.urgencia === "critica" ? "badge--critical" : "badge--high"}">${URGENCIAS[s.urgencia]?.etiqueta ?? ""}</span>
          ${ESTADO_ETIQUETA[s.estado] ?? ""}
        </div>
      </div>

      <div class="detalle__grid">
        <section aria-labelledby="detalle-datos">
          <h3 id="detalle-datos" class="detalle__subtitulo">Datos de la solicitud</h3>
          <dl class="detalle__datos">
            ${dato("Motivo", escapeHtml(s.motivo))}
            ${dato("Componente", escapeHtml(s.componente))}
            <div data-unidades-dato>${unidadesDato(s)}</div>
            ${dato("Horario del banco", escapeHtml(s.horario))}
            ${dato("Registrada", formatoFecha(s.creadaEn))}
            ${s.verificadaEn ? dato("Verificada", formatoFecha(s.verificadaEn)) : ""}
          </dl>
          <div class="detalle__privado">
            <p class="detalle__privado-titulo">${ICONS.shield}Solo visible para supervisores</p>
            <dl class="detalle__datos">
              ${dato("Teléfono de contacto", telefono)}
            </dl>
          </div>
        </section>

        <section aria-labelledby="detalle-comprobante">
          <h3 id="detalle-comprobante" class="detalle__subtitulo">Comprobante médico</h3>
          ${comprobante(s.comprobante)}
        </section>
      </div>

      <form class="detalle__rechazo" data-rechazo hidden>
        <label for="motivo-rechazo">Motivo del rechazo <span class="detalle__opcional">(opcional)</span></label>
        <textarea id="motivo-rechazo" name="motivo" rows="2" maxlength="200"
                  placeholder="Ej. El comprobante no es legible o no corresponde al hospital."></textarea>
        <div class="detalle__rechazo-acciones">
          <button type="submit" class="btn btn--danger">Confirmar rechazo</button>
          <button type="button" class="btn btn--outline" data-modal-action="cancelar-rechazo">Cancelar</button>
        </div>
      </form>

      <p class="detalle__error" data-error role="alert" hidden></p>

      <div class="detalle__acciones" data-acciones>${acciones}</div>
    </div>`;
}
