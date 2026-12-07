// /api/suscripciones — preferencias ANÓNIMAS de alertas ("Mi sangre" del header).
//
//   POST   /api/suscripciones          { endpoint_token, tipo_sangre, municipio }  (crea o actualiza)
//   DELETE /api/suscripciones/:token   el usuario quitó su tipo de sangre
//
// No se recibe ni se guarda ningún dato personal (LFPDPPP): solo un token
// aleatorio generado en el navegador, el tipo de sangre y el municipio.
import { Router } from "express";
import { query } from "../db.js";
import { TIPOS_SANGRE, MUNICIPIOS, ErrorValidacion, NoEncontrado, texto } from "../constantes.js";

const router = Router();

// UUID del navegador o, más adelante, el endpoint de Web Push (URL https)
const TOKEN = /^[A-Za-z0-9._:/?=&%~+-]{16,512}$/;

function validarToken(token) {
  if (!TOKEN.test(token)) throw new ErrorValidacion("endpoint_token no válido.");
  return token;
}

router.post("/", async (req, res) => {
  const b = req.body ?? {};
  const token = validarToken(texto(b.endpoint_token));
  const errores = [];
  if (!TIPOS_SANGRE.includes(b.tipo_sangre)) errores.push("Tipo de sangre no válido.");
  const municipio = texto(b.municipio) || null; // null = todos
  if (municipio && !MUNICIPIOS.includes(municipio)) errores.push("Municipio no válido.");
  if (errores.length) throw new ErrorValidacion(errores);

  const { rows } = await query(
    `INSERT INTO suscripciones_notificaciones (endpoint_token, tipo_sangre, municipio)
     VALUES ($1, $2, $3)
     ON CONFLICT (endpoint_token)
     DO UPDATE SET tipo_sangre = EXCLUDED.tipo_sangre, municipio = EXCLUDED.municipio, updated_at = now()
     RETURNING tipo_sangre, municipio, created_at, updated_at, (xmax = 0) AS creada`,
    [token, b.tipo_sangre, municipio],
  );
  const { creada, ...suscripcion } = rows[0];
  res.status(creada ? 201 : 200).json(suscripcion);
});

router.delete("/:token", async (req, res) => {
  const token = validarToken(req.params.token);
  const { rowCount } = await query("DELETE FROM suscripciones_notificaciones WHERE endpoint_token = $1", [token]);
  if (!rowCount) throw new NoEncontrado("No hay preferencias guardadas para este dispositivo.");
  res.status(204).end();
});

export default router;
