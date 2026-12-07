// Catálogos fijos de la app.

export const MUNICIPIOS = ["La Paz", "Los Cabos", "Comondú", "Loreto", "Mulegé"];

export const TIPOS_SANGRE = ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"];

/** Niveles de urgencia: etiqueta de la insignia y orden ("críticas primero"). */
export const URGENCIAS = Object.freeze({
  critica: { etiqueta: "Urgencia crítica", orden: 0 },
  alta: { etiqueta: "Prioridad alta", orden: 1 },
});

export const COMPONENTES = ["Sangre total", "Plaquetas", "Plasma", "Concentrado eritrocitario"];
