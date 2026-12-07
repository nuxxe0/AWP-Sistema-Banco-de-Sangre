// Alertas para donadores (campana del header) y notificaciones nativas.
//
// Preferencia ANÓNIMA en este dispositivo (localStorage, sin datos personales):
//   dona-bcs:mi-sangre → { tipoSangre: "O-" | null, municipio: "" | "La Paz" … }
// Historial de alertas:
//   dona-bcs:alertas   → [{ id, clave, tipo, titulo, texto, url, creadaEn, leida }]
//
// Se genera una alerta cuando:
//   - el Supervisor VERIFICA una solicitud y el tipo elegido en "Mi sangre"
//     está en la lista RECIBE_DE del paciente (glóbulos rojos). Ej.: quien
//     elige A+ recibe avisos de pacientes A+ y AB+, nunca de O- o B+;
//   - el Supervisor publica una CAMPAÑA nueva.
// En ambos casos se respeta el municipio elegido ("" = todos).
//
// Con VITE_API_URL, la preferencia también se registra de forma anónima en
// POST /api/suscripciones (tabla suscripciones_notificaciones).
// Nota: las alertas todavía se generan en el navegador donde actúa el
// Supervisor. Para avisar a otros dispositivos falta Web Push (service
// worker + claves VAPID) usando esas suscripciones.
import { api, isApiEnabled } from "./apiClient.js";
import { TIPOS_SANGRE, MUNICIPIOS, URGENCIAS } from "../utils/constants.js";
import { fechaLegible, hora12 } from "../utils/fechas.js";
import { puedeDonarA, relacionDonante } from "../utils/compatibilidadSangre.js";

const PREF_KEY = "dona-bcs:mi-sangre";
const ALERTAS_KEY = "dona-bcs:alertas";
const MAX_ALERTAS = 30;

// La matriz ABO/Rh vive en un solo lugar: utils/compatibilidadSangre.js
export const esCompatible = puedeDonarA;

/* ───────────── Almacenamiento ───────────── */

function leer(key, porDefecto) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? porDefecto;
  } catch {
    return porDefecto;
  }
}

function guardar(key, valor) {
  try {
    localStorage.setItem(key, JSON.stringify(valor));
  } catch {
    /* almacenamiento lleno o bloqueado: la alerta solo vive en esta sesión */
  }
}

const emitir = (nombre) => {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(nombre));
};

/* ───────────── Preferencias ───────────── */

export function getPreferencias() {
  const p = leer(PREF_KEY, {});
  return {
    tipoSangre: TIPOS_SANGRE.includes(p.tipoSangre) ? p.tipoSangre : null,
    municipio: MUNICIPIOS.includes(p.municipio) ? p.municipio : "",
  };
}

export function setPreferencias({ tipoSangre = null, municipio = "" }) {
  const p = {
    tipoSangre: TIPOS_SANGRE.includes(tipoSangre) ? tipoSangre : null,
    municipio: MUNICIPIOS.includes(municipio) ? municipio : "",
  };
  guardar(PREF_KEY, p);
  emitir("alertas:preferencias");
  sincronizarSuscripcion(); // en segundo plano; si no hay red se reintenta después
  return p;
}

/* ───────────── Sincronización con la API (POST /suscripciones) ───────────── */
// Token ALEATORIO del dispositivo: no identifica a la persona (LFPDPPP).

const TOKEN_KEY = "dona-bcs:dispositivo";
const PENDIENTE_KEY = "dona-bcs:suscripcion-pendiente";

function tokenDispositivo({ crear }) {
  let token = leer(TOKEN_KEY, null);
  if (!token && crear) {
    token =
      globalThis.crypto?.randomUUID?.() ??
      `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
    guardar(TOKEN_KEY, token);
  }
  return token;
}

/** @returns {Promise<"local"|"sincronizada"|"pendiente">} */
export async function sincronizarSuscripcion() {
  if (!isApiEnabled()) return "local";
  const { tipoSangre, municipio } = getPreferencias();
  const token = tokenDispositivo({ crear: Boolean(tipoSangre) });
  try {
    if (tipoSangre) {
      await api.post("/suscripciones", { endpoint_token: token, tipo_sangre: tipoSangre, municipio: municipio || null });
    } else if (token) {
      await api.delete(`/suscripciones/${encodeURIComponent(token)}`).catch((error) => {
        if (error.status !== 404) throw error; // ya no existía: nada que borrar
      });
    }
    guardar(PENDIENTE_KEY, false);
    return "sincronizada";
  } catch {
    guardar(PENDIENTE_KEY, true); // se reintenta al recuperar la conexión
    return "pendiente";
  }
}

/** Reintenta enviar las preferencias que quedaron pendientes (al abrir la app o volver la red). */
export function iniciarSincronizacion() {
  if (typeof window === "undefined") return;
  const reintentar = () => {
    if (leer(PENDIENTE_KEY, false)) sincronizarSuscripcion();
  };
  window.addEventListener("online", reintentar);
  reintentar();
}

/* ───────────── Historial ───────────── */

export const getAlertas = () => leer(ALERTAS_KEY, []);

export const contarNoLeidas = () => getAlertas().filter((a) => !a.leida).length;

export function marcarLeida(id) {
  guardar(ALERTAS_KEY, getAlertas().map((a) => (String(a.id) === String(id) ? { ...a, leida: true } : a)));
  emitir("alertas:cambio");
}

export function marcarTodasLeidas() {
  guardar(ALERTAS_KEY, getAlertas().map((a) => ({ ...a, leida: true })));
  emitir("alertas:cambio");
}

function agregarAlerta({ clave, tipo, titulo, texto, url, relacion = null }) {
  const alertas = getAlertas();
  if (alertas.some((a) => a.clave === clave)) return null; // no duplicar la misma alerta
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const alerta = { id, clave, tipo, relacion, titulo, texto, url, creadaEn: new Date().toISOString(), leida: false };
  guardar(ALERTAS_KEY, [alerta, ...alertas].slice(0, MAX_ALERTAS));
  emitir("alertas:cambio");
  mostrarNotificacionNativa(alerta);
  return alerta;
}

/* ───────────── Disparadores (los llaman las acciones del Supervisor) ───────────── */

/**
 * Solicitud recién VERIFICADA. Solo usa datos públicos (nunca teléfono ni
 * comprobante) y no incluye el nombre del paciente: la notificación puede
 * verse en la pantalla bloqueada.
 */
export function alertarSolicitudVerificada(s) {
  try {
    const { tipoSangre, municipio } = getPreferencias();
    // ¿Mi tipo está en la lista de los que el paciente puede recibir?
    const relacion = s ? relacionDonante(tipoSangre, s.tipoSangre) : null;
    if (!relacion) return null;
    if (municipio && s.municipio !== municipio) return null;
    const detalle = relacion === "exacta" ? `coincide con tu tipo ${tipoSangre}` : `compatible con tu tipo ${tipoSangre}`;
    const faltantes = Math.max(0, (s.unidadesRequeridas ?? 0) - (s.unidadesReunidas ?? 0));
    const unidades = s.unidadesRequeridas ? ` · Faltan ${faltantes} de ${s.unidadesRequeridas} unidades` : "";
    // Título + cuerpo se leen como:
    // "Urgencia crítica en Hospital …: Paciente AB+ necesita sangre (compatible con tu tipo A+)"
    return agregarAlerta({
      clave: `solicitud-${s.id}`,
      tipo: "solicitud",
      relacion,
      titulo: `${URGENCIAS[s.urgencia]?.etiqueta ?? "Solicitud verificada"} en ${s.hospital}`,
      texto: `Paciente ${s.tipoSangre} necesita sangre (${detalle}) · ${s.municipio}${unidades}`,
      url: `/?tipo=${encodeURIComponent(s.tipoSangre)}`,
    });
  } catch (error) {
    console.warn("No se pudo generar la alerta:", error);
    return null;
  }
}

/** Campaña NUEVA publicada en Información y Campañas. */
export function alertarNuevaCampana(c) {
  try {
    const { municipio } = getPreferencias();
    if (!c || (municipio && c.municipio !== municipio)) return null;
    return agregarAlerta({
      clave: `campana-${c.id}`,
      tipo: "campana",
      titulo: `Nueva campaña: ${c.titulo}`,
      texto: `${fechaLegible(c.fecha)} · ${hora12(c.horaInicio)} - ${hora12(c.horaFin)} · ${c.sede}`,
      url: `/informacion-campanas?campana=${encodeURIComponent(c.id)}`,
    });
  } catch (error) {
    console.warn("No se pudo generar la alerta:", error);
    return null;
  }
}

/* ───────────── Notificaciones del navegador ───────────── */

export const notificacionesSoportadas = () => typeof window !== "undefined" && "Notification" in window;

/** "granted" | "denied" | "default" | "unsupported" */
export const estadoPermiso = () => (notificacionesSoportadas() ? Notification.permission : "unsupported");

/** Debe llamarse desde un clic del usuario (los navegadores lo exigen). */
export async function pedirPermiso() {
  if (!notificacionesSoportadas()) return "unsupported";
  if (Notification.permission !== "default") return Notification.permission;
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

const navegar = (url) => window.dispatchEvent(new CustomEvent("app:navigate", { detail: { url } }));

async function mostrarNotificacionNativa(alerta) {
  if (estadoPermiso() !== "granted") return;
  const opciones = {
    body: alerta.texto,
    tag: alerta.clave,
    icon: `${import.meta.env.BASE_URL}icons/icon-192.png`,
    badge: `${import.meta.env.BASE_URL}icons/icon-192.png`,
    // El SW lo lee en "notificationclick" para enfocar/abrir la app y marcar la alerta
    data: { url: alerta.url, alertaId: alerta.id },
  };
  try {
    // Preferido: Service Worker activo (public/sw.js) → registration.showNotification.
    // Funciona también en la PWA instalada y en Android, donde new Notification no existe.
    const registro = await navigator.serviceWorker?.getRegistration?.();
    if (registro?.active) {
      await registro.showNotification(alerta.titulo, opciones);
      return;
    }
    // Sin service worker (escritorio): new Notification
    const n = new Notification(alerta.titulo, opciones);
    n.onclick = () => {
      window.focus();
      marcarLeida(alerta.id);
      navegar(alerta.url);
      n.close();
    };
  } catch (error) {
    console.warn("No se pudo mostrar la notificación del navegador:", error.message);
  }
}
