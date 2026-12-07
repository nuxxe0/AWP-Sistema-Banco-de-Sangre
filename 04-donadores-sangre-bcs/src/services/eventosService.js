// Tiempo real con Server-Sent Events (GET {VITE_API_URL}/eventos).
// El servidor avisa cuando una solicitud se crea, aprueba, actualiza o elimina:
//   { accion: "POST"|"PUT"|"PATCH"|"DELETE", id, aprobada? }
//   aprobada = la solicitud acaba de pasar a "verificada".
// El aviso no trae datos del paciente: quien se suscribe vuelve a pedir el
// listado por la API normal (sin teléfono ni comprobante).
//
// UNA sola conexión compartida por toda la app (lista de Inicio y notificador
// de compatibilidad): se abre con el primer suscriptor y se cierra con el último.
//
// Reconexión:
//   - EventSource reintenta solo ante cortes de red (usa el "retry" del servidor).
//   - Si la conexión queda CERRADA (error HTTP, CORS, servidor dormido en Render…)
//     se reintenta aquí con espera creciente (2 s → 60 s) y al volver "online".
//   - Tras reconectar se avisa con { accion: "reconexion" } para recargar lo que
//     haya cambiado mientras no hubo conexión.
import { isApiEnabled, getApiUrl } from "./apiClient.js";

const ESPERA_INICIAL_MS = 2000;
const ESPERA_MAXIMA_MS = 60_000;

const suscriptores = new Set();
let fuente = null;
let temporizador = null;
let espera = ESPERA_INICIAL_MS;
let yaConecto = false;

function avisar(evento) {
  suscriptores.forEach((fn) => {
    try {
      fn(evento);
    } catch (error) {
      console.warn("Error en un suscriptor de tiempo real:", error);
    }
  });
}

function conectar() {
  clearTimeout(temporizador);
  fuente?.close();
  if (suscriptores.size === 0) return;

  fuente = new EventSource(`${getApiUrl()}/eventos`);

  fuente.addEventListener("open", () => {
    espera = ESPERA_INICIAL_MS;
    if (yaConecto) avisar({ accion: "reconexion" }); // pudo perderse algún aviso
    yaConecto = true;
  });

  fuente.addEventListener("solicitudes", (event) => {
    let datos = {};
    try {
      datos = JSON.parse(event.data);
    } catch {
      /* aviso sin datos: igual se recarga */
    }
    avisar(datos);
  });

  fuente.addEventListener("error", () => {
    // CONNECTING: el navegador ya está reintentando por su cuenta
    if (fuente?.readyState !== EventSource.CLOSED) return;
    programarReconexion();
  });
}

function programarReconexion() {
  if (suscriptores.size === 0) return;
  clearTimeout(temporizador);
  temporizador = setTimeout(conectar, espera);
  espera = Math.min(espera * 2, ESPERA_MAXIMA_MS);
}

function alVolverOnline() {
  espera = ESPERA_INICIAL_MS;
  if (!fuente || fuente.readyState === EventSource.CLOSED) conectar();
}

function desconectar() {
  clearTimeout(temporizador);
  fuente?.close();
  fuente = null;
  yaConecto = false;
  window.removeEventListener("online", alVolverOnline);
}

/**
 * @param {(evento: {accion: string, id?: string|null, aprobada?: boolean}) => void} onCambio
 * @returns {() => void} función para cancelar la suscripción
 */
export function suscribirCambiosSolicitudes(onCambio) {
  if (!isApiEnabled() || typeof window.EventSource !== "function") return () => {};

  suscriptores.add(onCambio);
  if (suscriptores.size === 1) {
    window.addEventListener("online", alVolverOnline);
    conectar();
  }

  return () => {
    if (!suscriptores.delete(onCambio)) return;
    if (suscriptores.size === 0) desconectar();
  };
}
