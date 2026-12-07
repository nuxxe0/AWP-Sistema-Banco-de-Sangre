// Notificaciones de compatibilidad en tiempo real.
// Escucha GET /api/eventos (eventosService.js) en TODA la app, no solo en
// Inicio. Cuando un supervisor (en cualquier navegador) aprueba una solicitud:
//   1. Pide el listado público (sin teléfono ni comprobante) y busca esa solicitud.
//   2. alertarSolicitudVerificada() revisa la matriz ABO/Rh contra "Mi sangre"
//      (y el municipio elegido), agrega la alerta a la campana y, si
//      Notification.permission === "granted", muestra la notificación nativa.
//   3. Nunca se notifica dos veces la misma solicitud: se recuerdan los IDs
//      ya notificados en localStorage (compartido entre pestañas).
import { suscribirCambiosSolicitudes } from "./eventosService.js";
import { getSolicitudesPublicas } from "./solicitudesService.js";
import { alertarSolicitudVerificada, getPreferencias } from "./alertasService.js";

const NOTIFICADAS_KEY = "dona-bcs:solicitudes-notificadas";
const MAX_RECORDADAS = 300;

function leerNotificadas() {
  try {
    const lista = JSON.parse(localStorage.getItem(NOTIFICADAS_KEY));
    return Array.isArray(lista) ? lista : [];
  } catch {
    return [];
  }
}

function recordar(id) {
  try {
    localStorage.setItem(NOTIFICADAS_KEY, JSON.stringify([id, ...leerNotificadas()].slice(0, MAX_RECORDADAS)));
  } catch {
    /* sin almacenamiento: queda la deduplicación por clave de alertasService */
  }
}

async function alAprobarse({ aprobada, id }) {
  if (!aprobada || id == null) return;
  if (!getPreferencias().tipoSangre) return; // sin "Mi sangre" no hay con qué comparar
  const clave = String(id);
  if (leerNotificadas().includes(clave)) return;

  try {
    const solicitud = (await getSolicitudesPublicas()).find((s) => String(s.id) === clave);
    if (!solicitud || leerNotificadas().includes(clave)) return;
    // Devuelve null si no es compatible, es de otro municipio o ya existía la
    // alerta (revisión síncrona en localStorage: tampoco se duplica entre pestañas)
    if (alertarSolicitudVerificada(solicitud)) recordar(clave);
  } catch (error) {
    console.warn("No se pudo revisar la solicitud aprobada:", error.message);
  }
}

let iniciado = false;

/** Se llama una vez al arrancar la app (AppShell). */
export function iniciarNotificacionesTiempoReal() {
  if (iniciado) return;
  iniciado = true;
  suscribirCambiosSolicitudes(alAprobarse);
}
