// Modal accesible basado en <dialog> nativo:
// - showModal() atrapa el foco y bloquea el fondo.
// - Esc lo cierra (comportamiento nativo), igual que el botón × o un clic
//   en el fondo oscuro.
// - Se elimina del DOM al cerrarse y al cambiar de ruta.
import { ICONS } from "./icons.js";

/**
 * @param {{title: string, body: string, onMount?: (dialog: HTMLDialogElement, close: () => void) => void,
 *          onClose?: () => void, size?: "md"|"lg", eyebrow?: string, subtitle?: string,
 *          variant?: string}} options  `title` se inserta como HTML: escápalo si viene del usuario.
 * @returns {{dialog: HTMLDialogElement, close: () => void}}
 */
export function openModal({ title, body, onMount, onClose, size = "lg", eyebrow = "", subtitle = "", variant = "" }) {
  const dialog = document.createElement("dialog");
  dialog.className = `modal modal--${size} ${variant ? `modal--${variant}` : ""}`;
  dialog.setAttribute("aria-labelledby", "modal-title");
  // eyebrow / subtitle: encabezado extendido (p. ej. "VISTA SUPERVISOR" del Figma)
  dialog.innerHTML = `
    <div class="modal__panel">
      <header class="modal__header">
        <div class="modal__heading">
          ${eyebrow ? `<p class="modal__eyebrow">${eyebrow}</p>` : ""}
          <h2 id="modal-title" class="modal__title">${title}</h2>
          ${subtitle ? `<p class="modal__subtitle">${subtitle}</p>` : ""}
        </div>
        <button type="button" class="modal__close" data-modal-close aria-label="Cerrar">${ICONS.x}</button>
      </header>
      <div class="modal__body">${body}</div>
    </div>`;

  const close = () => {
    if (dialog.open) dialog.close();
  };

  dialog.addEventListener("close", () => {
    window.removeEventListener("route:start", close);
    onClose?.();
    dialog.remove();
  });

  // Clic en el fondo (fuera del panel) o en cualquier [data-modal-close]
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog || event.target.closest("[data-modal-close]")) close();
  });

  window.addEventListener("route:start", close);
  document.body.append(dialog);
  dialog.showModal();
  onMount?.(dialog, close);
  return { dialog, close };
}
