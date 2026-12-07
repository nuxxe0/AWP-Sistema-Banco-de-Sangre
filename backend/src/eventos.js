// Tiempo real con Server-Sent Events (GET /api/eventos).
// Cada navegador abierto mantiene una conexión; cuando una solicitud se crea,
// aprueba, actualiza o elimina se envía un aviso y el frontend recarga la lista.
//
// El aviso NO lleva datos del paciente (ni teléfono ni comprobante): solo qué
// pasó y el id; cada cliente vuelve a pedir el listado por la API normal.

const clientes = new Set();
const LATIDO_MS = 25_000; // Render y otros proxies cortan conexiones inactivas (~60 s)
let latido = null;

function escribir(res, texto) {
  try {
    res.write(texto);
  } catch {
    clientes.delete(res);
  }
}

/** Manejador de GET /api/eventos: deja la conexión abierta. */
export function conectarEventos(req, res) {
  res.status(200).set({
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no", // sin búfer en proxies tipo nginx
  });
  res.flushHeaders();
  // retry: espera sugerida al navegador antes de reconectar
  escribir(res, `retry: 5000\nevent: conectado\ndata: ${JSON.stringify({ clientes: clientes.size + 1 })}\n\n`);

  clientes.add(res);
  if (!latido) {
    latido = setInterval(() => clientes.forEach((c) => escribir(c, `: latido ${Date.now()}\n\n`)), LATIDO_MS);
  }

  req.on("close", () => {
    clientes.delete(res);
    if (clientes.size === 0 && latido) {
      clearInterval(latido);
      latido = null;
    }
  });
}

/** Envía un evento a todos los navegadores conectados. */
export function emitirEvento(tipo, datos = {}) {
  const mensaje = `event: ${tipo}\ndata: ${JSON.stringify({ ...datos, ts: Date.now() })}\n\n`;
  clientes.forEach((c) => escribir(c, mensaje));
}

/**
 * Middleware para /api/solicitudes: al terminar con éxito un POST, PUT, PATCH
 * o DELETE avisa a todos los clientes ("solicitudes"):
 *   { accion, id, aprobada? }  → aprobada = recién verificada (dispara notificaciones)
 */
export function avisarCambiosSolicitudes(req, res, next) {
  const metodo = req.method;
  if (["POST", "PUT", "PATCH", "DELETE"].includes(metodo)) {
    res.on("finish", () => {
      if (res.statusCode >= 400) return;
      const id = req.path.split("/").filter(Boolean)[0] ?? null;
      // aprobada: la solicitud acaba de pasar a "verificada" (la ruta PUT marca res.locals)
      emitirEvento("solicitudes", { accion: metodo, id, ...(res.locals.aprobada ? { aprobada: true } : {}) });
    });
  }
  next();
}
