// Catálogo de hospitales y bancos de sangre de BCS.
//   API:   GET /hospitales  (puede traer el municipio anidado o municipio_id)
//   Local: tablas hospitales + municipios de localDb.
import { api, isApiEnabled } from "./apiClient.js";
import * as localDb from "./localDb.js";

const mapHospital = (row, municipios = new Map()) => ({
  id: row.id,
  nombre: row.nombre,
  horario: row.horario ?? "",
  orden: row.orden ?? Number(row.id),
  municipio: row.municipio?.nombre ?? municipios.get(String(row.municipio_id))?.nombre ?? "",
});

const ordenar = (lista) => [...lista].sort((a, b) => a.orden - b.orden);

export async function getHospitales() {
  if (isApiEnabled()) {
    try {
      return ordenar((await api.get("/hospitales", { cache: true })).map((row) => mapHospital(row)));
    } catch (error) {
      console.warn("API no disponible, se usan los hospitales locales:", error.message);
    }
  }
  const db = await localDb.loadDb();
  const municipios = new Map(db.municipios.map((m) => [String(m.id), m]));
  return ordenar(db.hospitales.map((row) => mapHospital(row, municipios)));
}
