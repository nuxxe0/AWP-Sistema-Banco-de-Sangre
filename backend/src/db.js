// Conexión a PostgreSQL con un pool de clientes (paquete pg).
import pg from "pg";

// DATE y TIMESTAMP sin zona se devuelven como texto ("2027-11-15 08:00:00"):
// son horas locales de BCS y no deben convertirse a UTC.
pg.types.setTypeParser(1082, (v) => v); // date
pg.types.setTypeParser(1114, (v) => v); // timestamp without time zone

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

pool.on("error", (error) => console.error("Error inesperado en el pool de PostgreSQL:", error.message));

export const query = (text, params) => pool.query(text, params);
