// Abre el detalle de una solicitud en un modal y atiende las acciones de
// moderación del supervisor: aceptar, rechazar (con motivo opcional),
// eliminar, ajustar unidades reunidas (− / +) y marcar como completada.
// "Editar solicitud" es un enlace [data-link]: lo atiende el router y el modal
// se cierra solo al cambiar de ruta.
import { openModal } from "./Modal.js";
import SolicitudDetalle, { unidadesDato, accionesDetalle } from "./SolicitudDetalle.js";
import {
  getSolicitud,
  verificarSolicitud,
  rechazarSolicitud,
  eliminarSolicitud,
  actualizarUnidadesReunidas,
  completarSolicitud,
} from "../services/solicitudesService.js";
import { alertarSolicitudVerificada } from "../services/alertasService.js";
import { dataUrlABlobUrl } from "../utils/files.js";
import { ESTADOS } from "../utils/constants.js";

/**
 * @param {string|number} id
 * @param {(mensaje: string) => void} onCambio  tras una acción que cierra el modal
 * @param {{onActualizada?: (solicitud: object) => void}} [opciones]
 *        onActualizada: cambio que NO cierra el modal (unidades − / +)
 */
export async function abrirRevision(id, onCambio, { onActualizada } = {}) {
  let solicitud = await getSolicitud(id);
  if (!solicitud) {
    onCambio?.("La solicitud ya no existe.");
    return;
  }

  let blobUrl = null;

  openModal({
    title: solicitud.estado === ESTADOS.PENDIENTE ? "Revisar solicitud" : "Detalle de la solicitud",
    body: SolicitudDetalle(solicitud),
    onClose: () => blobUrl && URL.revokeObjectURL(blobUrl),
    onMount(dialog, close) {
      // Comprobante: URL blob: para el visor de PDF y para "abrir en otra pestaña"
      if (solicitud.comprobante?.dataUrl) {
        blobUrl = dataUrlABlobUrl(solicitud.comprobante.dataUrl);
        dialog.querySelector("[data-pdf]")?.setAttribute("src", blobUrl);
        dialog.querySelectorAll("[data-blob-link]").forEach((a) => (a.href = blobUrl));
      }

      const acciones = dialog.querySelector("[data-acciones]");
      const rechazo = dialog.querySelector("[data-rechazo]");
      const error = dialog.querySelector("[data-error]");
      const unidades = dialog.querySelector("[data-unidades-dato]");
      let guardandoUnidades = false;

      const ejecutar = async (operacion, mensaje) => {
        error.hidden = true;
        dialog.querySelectorAll("button").forEach((b) => (b.disabled = true));
        try {
          await operacion();
          close();
          onCambio?.(mensaje);
        } catch (e) {
          error.textContent = e.message;
          error.hidden = false;
          dialog.querySelectorAll("button").forEach((b) => (b.disabled = false));
        }
      };

      /** − / +: guarda, repinta UNIDADES y los botones, y avisa a Inicio. */
      const ajustarUnidades = async (boton) => {
        if (guardandoUnidades) return;
        guardandoUnidades = true;
        const delta = Number(boton.dataset.unidadesDelta);
        error.hidden = true;
        try {
          solicitud = await actualizarUnidadesReunidas(solicitud.id, solicitud.unidadesReunidas + delta);
          unidades.innerHTML = unidadesDato(solicitud);
          acciones.innerHTML = accionesDetalle(solicitud);
          const mismo = unidades.querySelector(`[data-unidades-delta="${delta}"]:not(:disabled)`);
          (mismo ?? unidades.querySelector("[data-unidades-delta]:not(:disabled)"))?.focus();
          onActualizada?.(solicitud);
        } catch (e) {
          error.textContent = e.message;
          error.hidden = false;
        } finally {
          guardandoUnidades = false;
        }
      };

      dialog.addEventListener("click", (event) => {
        const stepper = event.target.closest("[data-unidades-delta]");
        if (stepper) {
          ajustarUnidades(stepper);
          return;
        }

        const boton = event.target.closest("[data-modal-action]");
        if (!boton) return;
        const accion = boton.dataset.modalAction;

        if (accion === "aceptar") {
          ejecutar(
            // Al publicarla, avisa en la campana si es compatible con "Mi sangre"
            async () => alertarSolicitudVerificada(await verificarSolicitud(solicitud.id)),
            `Solicitud de ${solicitud.paciente} verificada y publicada en Inicio.`,
          );
        }
        if (accion === "completar") {
          ejecutar(
            () => completarSolicitud(solicitud.id),
            `Solicitud de ${solicitud.paciente} marcada como completada: la meta de unidades se cubrió.`,
          );
        }
        if (accion === "rechazar") {
          rechazo.hidden = false;
          acciones.hidden = true;
          rechazo.motivo.focus();
        }
        if (accion === "cancelar-rechazo") {
          rechazo.hidden = true;
          acciones.hidden = false;
        }
        if (accion === "eliminar") {
          const ok = window.confirm(
            `¿Eliminar definitivamente la solicitud de ${solicitud.paciente}? Esta acción no se puede deshacer.`,
          );
          if (ok) ejecutar(() => eliminarSolicitud(solicitud.id), `Solicitud de ${solicitud.paciente} eliminada.`);
        }
      });

      rechazo.addEventListener("submit", (event) => {
        event.preventDefault();
        ejecutar(
          () => rechazarSolicitud(solicitud.id, rechazo.motivo.value),
          `Solicitud de ${solicitud.paciente} rechazada.`,
        );
      });
    },
  });
}
