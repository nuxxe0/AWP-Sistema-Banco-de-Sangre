// Respaldo local con estructura RELACIONAL (lista para migrar a una BD).
//
// La primera vez se descarga public/data/solicitudes.json con Fetch API y se
// guarda en localStorage. Desde entonces se lee y escribe ahí. Cada arreglo
// equivale a una tabla: municipios, hospitales, pacientes, solicitudes.

const STORAGE_KEY = "dona-bcs:db";
const SCHEMA_VERSION = 1; // súbelo si cambia la forma de las tablas
const SEED_URL = `${import.meta.env.BASE_URL}data/solicitudes.json`;

let cache = null;

async function fetchSeed() {
  try {
    const response = await fetch(SEED_URL, { headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error(`el servidor respondió ${response.status}`);
    return await response.json();
  } catch (error) {
    throw new Error(`No se pudieron cargar los datos locales: ${error.message}`, { cause: error });
  }
}

function readStorage() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}

function writeStorage(db) {
  cache = db;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    /* almacenamiento lleno o bloqueado: los datos viven solo en memoria */
  }
}

/** Devuelve la "base de datos" completa, cargándola la primera vez. */
export async function loadDb() {
  if (cache) return cache;
  const stored = readStorage();
  if (stored?.version === SCHEMA_VERSION) {
    cache = stored;
    return cache;
  }
  const seed = await fetchSeed();
  const { _nota, ...tables } = seed;
  writeStorage({ ...tables, version: SCHEMA_VERSION });
  return cache;
}

const nextId = (rows) => rows.reduce((max, row) => Math.max(max, Number(row.id) || 0), 0) + 1;

/** INSERT: asigna id autoincremental y devuelve la fila creada. */
export async function insert(table, values) {
  const db = await loadDb();
  const row = { ...values, id: nextId(db[table]) };
  writeStorage({ ...db, [table]: [...db[table], row] });
  return row;
}

/** UPDATE … WHERE id = ?: devuelve la fila actualizada. */
export async function update(table, id, patch) {
  const db = await loadDb();
  const current = db[table].find((row) => String(row.id) === String(id));
  if (!current) throw new Error(`No existe el registro ${id} en ${table}.`);
  const row = { ...current, ...patch, id: current.id };
  writeStorage({ ...db, [table]: db[table].map((r) => (r === current ? row : r)) });
  return row;
}

/** Borra la copia local; la próxima lectura vuelve a cargar el JSON semilla. */
export function resetDb() {
  cache = null;
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* nada que borrar */
  }
}
