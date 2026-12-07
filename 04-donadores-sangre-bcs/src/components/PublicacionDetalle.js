// Contenido de los modales de lectura: "Ver detalles" (campaña) y
// "Leer artículo". Visibles para todos los roles.
import { ICONS } from "./icons.js";
import { escapeHtml } from "../utils/format.js";
import { estadoBadge, fechaHorario, institucionMunicipio } from "./PublicacionCard.js";

/**
 * Texto plano → HTML seguro (todo se escapa):
 *   línea en blanco = nuevo párrafo · "## " = subtítulo · "- " = viñeta
 */
export function textoAHtml(texto) {
  return String(texto ?? "")
    .trim()
    .split(/\n\s*\n/)
    .map((bloque) => {
      const lineas = bloque.split("\n").map((l) => l.trim()).filter(Boolean);
      return lineas
        .reduce((partes, linea) => {
          if (linea.startsWith("## ")) partes.push(`<h3>${escapeHtml(linea.slice(3))}</h3>`);
          else if (linea.startsWith("- ")) {
            const li = `<li>${escapeHtml(linea.slice(2))}</li>`;
            const ultima = partes.at(-1);
            if (ultima?.startsWith("<ul>")) partes[partes.length - 1] = ultima.replace("</ul>", `${li}</ul>`);
            else partes.push(`<ul>${li}</ul>`);
          } else {
            const ultima = partes.at(-1);
            if (ultima?.startsWith("<p>")) partes[partes.length - 1] = ultima.replace("</p>", ` ${escapeHtml(linea)}</p>`);
            else partes.push(`<p>${escapeHtml(linea)}</p>`);
          }
          return partes;
        }, [])
        .join("");
    })
    .join("");
}

export function CampanaDetalle(c) {
  return `
    <div class="pub-detalle">
      <div class="pub-detalle__head">
        ${estadoBadge(c.estado)}
        <p class="campana-card__institucion">${escapeHtml(institucionMunicipio(c))}</p>
      </div>
      <ul class="campana-card__meta pub-detalle__meta">
        <li>${ICONS.calendar}<span>${escapeHtml(fechaHorario(c))}</span></li>
        <li>${ICONS.mapPin}<span>${escapeHtml(c.sede)}</span></li>
      </ul>
      <div class="pub-contenido">${textoAHtml(c.descripcion)}</div>
      <div class="pub-detalle__acciones">
        <button type="button" class="btn btn--primary" data-detalle-action="compartir">${ICONS.share}Compartir campaña</button>
        <button type="button" class="btn btn--outline" data-modal-close>Cerrar</button>
      </div>
    </div>`;
}

export function ArticuloDetalle(a) {
  return `
    <div class="pub-detalle">
      <div class="pub-detalle__head">
        <span class="pub-tag">${escapeHtml(a.categoria)}</span>
        <span class="articulo-card__lectura">${ICONS.clock}${a.lecturaMin} min lectura</span>
      </div>
      <p class="pub-detalle__resumen">${escapeHtml(a.resumen)}</p>
      <div class="pub-contenido">${textoAHtml(a.contenido)}</div>
      <p class="pub-detalle__nota">${ICONS.shield}Información orientativa. La decisión final sobre tu donación la toma el personal del banco de sangre.</p>
      <div class="pub-detalle__acciones">
        <button type="button" class="btn btn--outline" data-detalle-action="compartir">${ICONS.share}Compartir</button>
        <button type="button" class="btn btn--primary" data-modal-close>Cerrar</button>
      </div>
    </div>`;
}
