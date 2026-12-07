import "../styles/views/informacion-campanas.css";
import ModuloEnDesarrollo from "../components/ModuloEnDesarrollo.js";

// Vista · Información y Campañas — pendiente de programar en un módulo posterior.
export default function InformacionCampanasView() {
  return ModuloEnDesarrollo({
    modulo: "informacion-campanas",
    seccion: "Información y Campañas",
    descripcion: "Aquí los supervisores administrarán la información y las campañas de donación altruista.",
  });
}
