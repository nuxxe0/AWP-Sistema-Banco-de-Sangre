import ModuloEnDesarrollo from "../components/ModuloEnDesarrollo.js";

// Ruta desconocida: reutiliza la pantalla centrada con botón a Inicio.
export default function NotFoundView() {
  return ModuloEnDesarrollo({
    modulo: "no-encontrada",
    seccion: "Error 404",
    titulo: "Página no encontrada",
    descripcion: "La sección que buscas no existe.",
  });
}
