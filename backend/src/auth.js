// Autenticación del Supervisor.
//
//   POST /api/auth/login   { usuario, password } → { token, expiraEn }
//   GET  /api/auth/sesion  (Authorization: Bearer <token>) → { rol, expiraEn }
//
// Variables de entorno (Render → Environment):
//   SUPERVISOR_USER  usuario   (por defecto "supervisor")
//   SUPERVISOR_PASS  contraseña o PIN (por defecto "donabcs2026", SOLO para pruebas)
//   AUTH_SECRET      clave para firmar los tokens (si falta se deriva de SUPERVISOR_PASS;
//                    al cambiar la contraseña se invalidan las sesiones abiertas)
//
// El token es "payload.firma" (HMAC-SHA256, sin dependencias externas) y
// caduca a las 8 horas. requireSupervisor protege las rutas administrativas.
import { Router } from "express";
import crypto from "node:crypto";

const USUARIO = (process.env.SUPERVISOR_USER ?? "supervisor").trim();
const PASSWORD_POR_DEFECTO = "donabcs2026";
const PASSWORD = process.env.SUPERVISOR_PASS || PASSWORD_POR_DEFECTO;
const SECRETO = process.env.AUTH_SECRET || crypto.createHash("sha256").update(`dona-bcs:${USUARIO}:${PASSWORD}`).digest("hex");
const DURACION_MS = 8 * 60 * 60 * 1000;

export const usaPasswordPorDefecto = !process.env.SUPERVISOR_PASS;

export class NoAutorizado extends Error {
  constructor(message = "Inicia sesión como supervisor para realizar esta acción.") {
    super(message);
    this.status = 401;
  }
}

/* ───────────── Token firmado ───────────── */

const firmar = (datos) => crypto.createHmac("sha256", SECRETO).update(datos).digest("base64url");

function crearToken() {
  const expiraEn = Date.now() + DURACION_MS;
  const payload = Buffer.from(JSON.stringify({ rol: "supervisor", exp: expiraEn })).toString("base64url");
  return { token: `${payload}.${firmar(payload)}`, expiraEn };
}

function iguales(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

/** Devuelve el contenido del token si es válido y vigente; si no, null. */
function verificarToken(token) {
  const [payload, firma] = String(token ?? "").split(".");
  if (!payload || !firma || !iguales(firma, firmar(payload))) return null;
  try {
    const datos = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return datos.rol === "supervisor" && datos.exp > Date.now() ? datos : null;
  } catch {
    return null;
  }
}

const tokenDe = (req) => (req.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();

/** ¿La petición trae un token de supervisor válido? */
export const esSupervisor = (req) => Boolean(verificarToken(tokenDe(req)));

/** Middleware: corta con 401 si no hay sesión de supervisor. */
export function requireSupervisor(req, res, next) {
  if (!esSupervisor(req)) return next(new NoAutorizado());
  next();
}

/* ───────────── Límite de intentos (por IP, en memoria) ───────────── */

const INTENTOS_MAX = 5;
const VENTANA_MS = 10 * 60 * 1000;
const intentos = new Map(); // ip → { fallos, desde }

function bloqueado(ip) {
  const r = intentos.get(ip);
  if (!r) return false;
  if (Date.now() - r.desde > VENTANA_MS) {
    intentos.delete(ip);
    return false;
  }
  return r.fallos >= INTENTOS_MAX;
}

function registrarFallo(ip) {
  const r = intentos.get(ip);
  if (!r || Date.now() - r.desde > VENTANA_MS) intentos.set(ip, { fallos: 1, desde: Date.now() });
  else r.fallos += 1;
}

/* ───────────── Rutas ───────────── */

const router = Router();

router.post("/login", (req, res) => {
  const ip = req.ip;
  if (bloqueado(ip)) {
    return res.status(429).json({ message: "Demasiados intentos. Espera unos minutos e inténtalo de nuevo." });
  }
  const { usuario = "", password = "" } = req.body ?? {};
  // Se comparan ambos siempre (sin cortocircuito) para no revelar cuál falló
  const okUsuario = iguales(String(usuario).trim().toLowerCase(), USUARIO.toLowerCase());
  const okPassword = iguales(password, PASSWORD);
  if (!okUsuario || !okPassword) {
    registrarFallo(ip);
    return res.status(401).json({ message: "Usuario o contraseña incorrectos." });
  }
  intentos.delete(ip);
  res.json({ ...crearToken(), rol: "supervisor" });
});

router.get("/sesion", (req, res) => {
  const datos = verificarToken(tokenDe(req));
  if (!datos) throw new NoAutorizado("La sesión de supervisor no es válida o ya caducó.");
  res.json({ rol: datos.rol, expiraEn: datos.exp });
});

export default router;
