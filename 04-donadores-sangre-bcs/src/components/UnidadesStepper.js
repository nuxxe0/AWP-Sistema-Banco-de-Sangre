// Control compacto − / + para las unidades reunidas (SOLO Supervisor).
// Lo usan la tarjeta de Inicio y el modal de detalle. Los botones llevan
// data-unidades-delta y data-id; cada contenedor atiende el clic.
import { ICONS } from "./icons.js";
import { escapeHtml } from "../utils/format.js";

export default function UnidadesStepper(s) {
  const id = escapeHtml(s.id);
  return `
    <span class="unidades-stepper" role="group" aria-label="Ajustar unidades reunidas (${s.unidadesReunidas} de ${s.unidadesRequeridas})">
      <button type="button" class="stepper-btn" data-unidades-delta="-1" data-id="${id}"
              aria-label="Restar una unidad reunida" ${s.unidadesReunidas <= 0 ? "disabled" : ""}>${ICONS.minus}</button>
      <button type="button" class="stepper-btn" data-unidades-delta="1" data-id="${id}"
              aria-label="Sumar una unidad reunida" ${s.unidadesReunidas >= s.unidadesRequeridas ? "disabled" : ""}>${ICONS.plus}</button>
    </span>`;
}

/** Insignia verde "✓ Meta cubierta". */
export const metaCubiertaBadge = () => `<span class="badge badge--goal">${ICONS.check}Meta cubierta</span>`;
