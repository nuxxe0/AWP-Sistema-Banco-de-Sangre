// Catálogos de solo lectura.
//   GET /api/hospitales  → [{ id, nombre, horario, orden, municipio: { id, nombre } }]
//   GET /api/municipios  → [{ id, nombre }]
import { Router } from "express";
import { query } from "../db.js";

const router = Router();

router.get("/hospitales", async (req, res) => {
  const { rows } = await query(
    `SELECT h.id, h.nombre, h.horario, h.orden, m.id AS municipio_id, m.nombre AS municipio
       FROM hospitales h JOIN municipios m ON m.id = h.municipio_id
      ORDER BY h.orden`,
  );
  res.json(
    rows.map((r) => ({
      id: r.id,
      nombre: r.nombre,
      horario: r.horario,
      orden: r.orden,
      municipio_id: r.municipio_id,
      municipio: { id: r.municipio_id, nombre: r.municipio },
    })),
  );
});

router.get("/municipios", async (req, res) => {
  const { rows } = await query("SELECT id, nombre FROM municipios ORDER BY id");
  res.json(rows);
});

export default router;
