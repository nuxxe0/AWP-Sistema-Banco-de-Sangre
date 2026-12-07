// API REST de Dona BCS — Node.js + Express 5 + PostgreSQL.
// Express 5 envía al manejador de errores los errores de las rutas async.
import express from "express";
import cors from "cors";
import { query } from "./db.js";
import solicitudes from "./routes/solicitudes.js";
import publicaciones from "./routes/publicaciones.js";
import catalogos from "./routes/catalogos.js";
import suscripciones from "./routes/suscripciones.js";
import { conectarEventos, avisarCambiosSolicitudes } from "./eventos.js";
import auth, { usaPasswordPorDefecto } from "./auth.js";

const PORT = Number(process.env.PORT) || 3001;
// CORS: localhost (dev y preview de Vite) y el frontend oficial en Vercel
// siempre permitidos + los orígenes de CORS_ORIGIN (separados por comas; se
// ignora la "/" final) + los deploys de preview de Vercel de este proyecto.
const LOCALES = ["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:4173", "http://127.0.0.1:4173"];
const PRODUCCION = ["https://awp-sistema-banco-de-sangre.vercel.app"];
const ORIGENES = [
  ...new Set([
    ...LOCALES,
    ...PRODUCCION,
    ...(process.env.CORS_ORIGIN ?? "")
      .split(",")
      .map((o) => o.trim().replace(/\/+$/, ""))
      .filter(Boolean),
  ]),
];
// Nombre del proyecto en Vercel (VERCEL_PROJECT, por defecto
// "awp-sistema-banco-de-sangre"): acepta https://awp-sistema-banco-de-sangre.vercel.app
// y los previews https://awp-sistema-banco-de-sangre-<lo-que-sea>.vercel.app
const PROYECTO_VERCEL = (process.env.VERCEL_PROJECT ?? "awp-sistema-banco-de-sangre").trim().toLowerCase();
const PREVIEW_VERCEL = PROYECTO_VERCEL
  ? new RegExp(`^https://${PROYECTO_VERCEL.replace(/[^a-z0-9-]/g, "")}(-[a-z0-9-]+)?\\.vercel\\.app$`)
  : null;
const origenPermitido = (origen) => !origen || ORIGENES.includes(origen) || Boolean(PREVIEW_VERCEL?.test(origen));

const app = express();
app.disable("x-powered-by");
// Detrás del proxy de Render: req.ip = IP real del cliente (límite de intentos de login)
app.set("trust proxy", 1);

app.use(
  cors({
    origin: (origen, listo) => listo(null, origenPermitido(origen)),
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
  }),
);
// Los comprobantes viajan como data URL Base64 dentro del JSON
app.use(express.json({ limit: "5mb" }));

/* ───────────── Rutas ───────────── */

app.get("/api/health", async (req, res) => {
  try {
    const { rows } = await query("SELECT now() AS hora, current_database() AS base, version() AS version");
    res.json({
      status: "ok",
      api: "Dona BCS",
      database: "conectada",
      base: rows[0].base,
      hora_servidor: rows[0].hora,
      postgres: rows[0].version.split(" ").slice(0, 2).join(" "),
    });
  } catch (error) {
    res.status(503).json({ status: "error", database: "sin conexión", message: error.message });
  }
});

// Tiempo real (Server-Sent Events): los navegadores abiertos reciben un aviso
// cada vez que una solicitud se crea, aprueba, actualiza o elimina
app.get("/api/eventos", conectarEventos);

// Login del Supervisor (token Bearer para las rutas administrativas)
app.use("/api/auth", auth);

app.use("/api/solicitudes", avisarCambiosSolicitudes, solicitudes);
app.use("/api/publicaciones", publicaciones);
app.use("/api/suscripciones", suscripciones);
app.use("/api", catalogos);

app.use("/api", (req, res) => res.status(404).json({ message: `No existe ${req.method} ${req.originalUrl}.` }));

/* ───────────── Errores → JSON { message } ───────────── */

// eslint-disable-next-line no-unused-vars
app.use((error, req, res, next) => {
  if (error.type === "entity.parse.failed") return res.status(400).json({ message: "JSON mal formado." });
  if (error.type === "entity.too.large") return res.status(413).json({ message: "La petición es demasiado grande." });
  if (error.status) return res.status(error.status).json({ message: error.message });
  // Restricciones de PostgreSQL (CHECK, FK, tipos) → 400
  if (["23502", "23503", "23514", "22P02", "22007", "22008", "22001"].includes(error.code)) {
    return res.status(400).json({ message: "Datos no válidos.", detalle: error.detail ?? error.message });
  }
  console.error(error);
  res.status(500).json({ message: "Error interno del servidor." });
});

app.listen(PORT, "0.0.0.0", () => {
  if (usaPasswordPorDefecto) {
    console.warn("⚠ SUPERVISOR_PASS no está definida: se usa la contraseña de pruebas. Defínela en producción.");
  }
  console.log(`API Dona BCS escuchando en http://localhost:${PORT}/api (CORS: ${ORIGENES.join(", ")}${PREVIEW_VERCEL ? ` + ${PREVIEW_VERCEL.source}` : ""})`);
});
