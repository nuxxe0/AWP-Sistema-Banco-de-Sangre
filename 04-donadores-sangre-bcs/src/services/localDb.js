// Respaldo local con estructura RELACIONAL (lista para migrar a una BD).
//
// Cada "almacén" descarga la primera vez su JSON semilla de public/data/ con
// Fetch API y lo guarda en localStorage. Desde entonces se lee y escribe ahí.
// Cada arreglo del JSON equivale a una tabla.
//
//   Almacén principal  dona-bcs:db             ← data/solicitudes.json
//                      (municipios, hospitales, pacientes, solicitudes)
//   Publicaciones      dona-bcs:publicaciones  ← data/publicaciones.json
//                      (publicaciones: campañas y artículos)

/**
 * Crea un almacén local independiente.
 * @param {{key: string, seedFile: string, version: number, prepareSeed?: (tables: object) => object}} config
 *   prepareSeed: ajusta el JSON semilla antes de guardarlo (p. ej. fechas relativas a hoy).
 */
export function createLocalStore({ key, seedFile, version, prepareSeed = (tables) => tables }) {
  const seedUrl = `${import.meta.env.BASE_URL}data/${seedFile}`;
  let cache = null;

  async function fetchSeed() {
    try {
      const response = await fetch(seedUrl, { headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error(`el servidor respondió ${response.status}`);
      return await response.json();
    } catch (error) {
      throw new Error(`No se pudieron cargar los datos locales: ${error.message}`, { cause: error });
    }
  }

  function readStorage() {
    try {
      return JSON.parse(localStorage.getItem(key));
    } catch {
      return null;
    }
  }

  /**
   * Guarda el almacén completo. Si localStorage está lleno (los comprobantes
   * en Base64 ocupan espacio) lanza un error claro y NO cambia la caché, así
   * la operación se considera fallida y no quedan datos a medias.
   */
  function writeStorage(db) {
    try {
      localStorage.setItem(key, JSON.stringify(db));
    } catch (error) {
      if (error?.name === "QuotaExceededError") {
        throw new Error(
          "El almacenamiento local del navegador está lleno. Usa un archivo más ligero o elimina registros antiguos.",
          { cause: error },
        );
      }
      // Almacenamiento bloqueado (modo privado estricto): los datos viven solo en memoria
    }
    cache = db;
  }

  /** Devuelve el almacén completo, cargándolo la primera vez. */
  async function load() {
    if (cache) return cache;
    const stored = readStorage();
    if (stored?.version === version) {
      cache = stored;
      return cache;
    }
    const { _nota, ...tables } = await fetchSeed();
    writeStorage({ ...prepareSeed(tables), version });
    return cache;
  }

  const nextId = (rows) => rows.reduce((max, row) => Math.max(max, Number(row.id) || 0), 0) + 1;
  const sameId = (a, b) => String(a) === String(b);

  /** INSERT: asigna id autoincremental y devuelve la fila creada. */
  async function insert(table, values) {
    const db = await load();
    const row = { ...values, id: nextId(db[table]) };
    writeStorage({ ...db, [table]: [...db[table], row] });
    return row;
  }

  /** UPDATE … WHERE id = ?: devuelve la fila actualizada. */
  async function update(table, id, patch) {
    const db = await load();
    const current = db[table].find((row) => sameId(row.id, id));
    if (!current) throw new Error(`No existe el registro ${id} en ${table}.`);
    const row = { ...current, ...patch, id: current.id };
    writeStorage({ ...db, [table]: db[table].map((r) => (r === current ? row : r)) });
    return row;
  }

  /** Reemplaza la fila completa (conserva su id): como un PUT de REST. */
  async function replace(table, id, values) {
    const db = await load();
    const current = db[table].find((row) => sameId(row.id, id));
    if (!current) throw new Error(`No existe el registro ${id} en ${table}.`);
    const row = { ...values, id: current.id };
    writeStorage({ ...db, [table]: db[table].map((r) => (r === current ? row : r)) });
    return row;
  }

  /** DELETE … WHERE id = ? */
  async function remove(table, id) {
    const db = await load();
    if (!db[table].some((row) => sameId(row.id, id))) throw new Error(`No existe el registro ${id} en ${table}.`);
    writeStorage({ ...db, [table]: db[table].filter((row) => !sameId(row.id, id)) });
  }

  /** Borra la copia local; la próxima lectura vuelve a cargar el JSON semilla. */
  function reset() {
    cache = null;
    try {
      localStorage.removeItem(key);
    } catch {
      /* nada que borrar */
    }
  }

  return { load, insert, update, replace, remove, reset };
}

/* ───────── Almacén principal (solicitudes, pacientes, hospitales) ───────── */

const principal = createLocalStore({
  key: "dona-bcs:db",
  seedFile: "solicitudes.json",
  version: 2, // v2: estado (pendiente/verificada/rechazada), teléfono y comprobante
});

export const loadDb = principal.load;
export const insert = principal.insert;
export const update = principal.update;
export const remove = principal.remove;
export const resetDb = principal.reset;
