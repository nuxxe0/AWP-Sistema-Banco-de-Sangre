// Catálogos fijos de la app.

export const MUNICIPIOS = ["La Paz", "Los Cabos", "Comondú", "Loreto", "Mulegé"];

export const TIPOS_SANGRE = ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"];

/** Niveles de urgencia: etiqueta de la insignia y orden ("críticas primero"). */
export const URGENCIAS = Object.freeze({
  critica: { etiqueta: "Urgencia crítica", orden: 0 },
  alta: { etiqueta: "Prioridad alta", orden: 1 },
});

export const COMPONENTES = ["Sangre total", "Plaquetas", "Plasma", "Concentrado eritrocitario"];

/** Ciclo de moderación de una solicitud. */
export const ESTADOS = Object.freeze({
  PENDIENTE: "pendiente", // enviada desde "Registrar paciente", espera revisión
  VERIFICADA: "verificada", // aprobada por un supervisor: visible en Inicio
  RECHAZADA: "rechazada", // descartada por un supervisor (no se publica)
  COMPLETADA: "completada", // meta de unidades cubierta y cerrada por un supervisor
});

export const MAX_UNIDADES = 30;

/** Información y Campañas */
export const TIPOS_PUBLICACION = Object.freeze({ CAMPANA: "campana", ARTICULO: "articulo" });

export const CATEGORIAS_ARTICULO = ["Requisitos NOM-253", "Mitos y Realidades", "Cuidados del Donante"];

/** Estado de una campaña según su fecha: insignia de la tarjeta. */
export const ESTADOS_CAMPANA = Object.freeze({
  EN_CURSO: "en-curso",
  PROXIMA: "proxima",
  FINALIZADA: "finalizada",
});
