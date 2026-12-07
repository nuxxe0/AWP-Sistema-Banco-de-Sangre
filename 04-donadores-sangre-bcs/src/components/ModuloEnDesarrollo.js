// Pantalla centrada "Módulo en desarrollo" con botón para volver a Inicio.
// La usan las secciones que todavía no se programan.
import { ICONS } from "./icons.js";
import { escapeHtml } from "../utils/format.js";

/**
 * @param {{modulo: string, seccion: string, descripcion: string, titulo?: string}} options
 *   modulo: identificador para el CSS de la vista (clase .wip--<modulo>)
 */
export default function ModuloEnDesarrollo({ modulo, seccion, descripcion, titulo = "Módulo en desarrollo" }) {
  return `
    <section class="wip wip--${escapeHtml(modulo)}" aria-labelledby="wip-title">
      <div class="wip__card">
        <span class="wip__icon">${ICONS.wrench}</span>
        <p class="wip__eyebrow">${escapeHtml(seccion)}</p>
        <h1 id="wip-title" class="wip__title" tabindex="-1">${escapeHtml(titulo)}</h1>
        <p class="wip__text">${escapeHtml(descripcion)}</p>
        <a class="btn btn--primary" href="/" data-link>Volver a Inicio</a>
      </div>
    </section>
  `;
}
