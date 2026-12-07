import "../styles/views/registrar-paciente.css";
import ModuloEnDesarrollo from "../components/ModuloEnDesarrollo.js";

// Vista · Registrar paciente — pendiente de programar en un módulo posterior.
export default function RegistrarPacienteView() {
  return ModuloEnDesarrollo({
    modulo: "registrar-paciente",
    seccion: "Registrar paciente",
    descripcion: "Aquí el personal hospitalario registrará pacientes y publicará sus solicitudes de sangre.",
  });
}
