import "../styles/views/registrar-paciente.css";
import { getHospitales } from "../services/hospitalesService.js";
import {
  registrarSolicitud,
  actualizarSolicitud,
  getSolicitud,
  formatearTelefono,
  ESTADOS,
} from "../services/solicitudesService.js";
import { isSupervisor } from "../services/roleService.js";
import { ICONS } from "../components/icons.js";
import { MUNICIPIOS, TIPOS_SANGRE, COMPONENTES, MAX_UNIDADES } from "../utils/constants.js";
import { escapeHtml } from "../utils/format.js";
import { prepararComprobante, formatBytes, TIPOS_ACEPTADOS } from "../utils/files.js";
import { setFlash } from "../utils/flash.js";
import { go } from "../router/router.js";

// Vista · Registrar solicitud de paciente (/registrar-paciente) — diseño Figma
//   Alta (cualquier rol): la solicitud se guarda PENDIENTE de revisión y se
//     muestra una confirmación con su folio.
//   Edición (/registrar-paciente?editar=<id>, solo Supervisor): mismo
//     formulario precargado + unidades reunidas; no cambia el estado.

let hospitales = [];
let editando = null; // solicitud completa en modo edición
let comprobante = null; // { nombre, tipo, tamano, dataUrl } seleccionado en el formulario

/* ───────────── Plantillas ───────────── */

const bloodPill = (tipo, checked) => `
  <label class="blood-pill">
    <input type="radio" name="tipo_sangre" value="${tipo}" required ${checked ? "checked" : ""} />
    <span>${tipo}</span>
  </label>`;

const urgencyCard = (valor, etiqueta, checked) => `
  <label class="urgency-card">
    <input type="radio" name="urgencia" value="${valor}" required ${checked ? "checked" : ""} />
    <span class="urgency-card__body"><span class="urgency-card__radio" aria-hidden="true"></span>${etiqueta}</span>
  </label>`;

const counter = (name, label, value, min) => `
  <div class="field">
    <label for="${name}">${label}</label>
    <div class="counter">
      <button type="button" class="counter__btn" data-step="-1" data-target="${name}" aria-label="Disminuir ${label.toLowerCase()}">${ICONS.minus}</button>
      <input id="${name}" name="${name}" type="number" inputmode="numeric" min="${min}" max="${MAX_UNIDADES}" step="1" required value="${value}" />
      <button type="button" class="counter__btn" data-step="1" data-target="${name}" aria-label="Aumentar ${label.toLowerCase()}">${ICONS.plus}</button>
    </div>
  </div>`;

const selectField = (id, label, options, extraClass = "") => `
  <div class="field ${extraClass}">
    <label for="${id}">${label}</label>
    <span class="select">
      <select id="${id}" name="${id}" required>${options}</select>
      ${ICONS.chevronDown}
    </span>
  </div>`;

function dropzoneContenido() {
  if (!comprobante) {
    return `
      <span class="dropzone__icon">${ICONS.upload}</span>
      <span class="dropzone__title">Adjuntar foto de la solicitud u orden del banco de sangre</span>
      <span class="dropzone__hint">Requerido para validar la solicitud y evitar registros falsos (JPG, PNG o PDF)</span>`;
  }
  const esPdf = comprobante.tipo === "application/pdf";
  const miniatura = esPdf
    ? `<span class="dropzone__file-icon">${ICONS.fileText}</span>`
    : `<img class="dropzone__thumb" src="${comprobante.dataUrl}" alt="" />`;
  return `
    ${miniatura}
    <span class="dropzone__title">${escapeHtml(comprobante.nombre)}</span>
    <span class="dropzone__hint">${esPdf ? "PDF" : "Imagen"} · ${formatBytes(comprobante.tamano)} · Haz clic para cambiar el archivo</span>`;
}

function formulario(s) {
  const tipo = s?.tipoSangre ?? "O-";
  const hospitalId = s?.hospitalId ?? hospitales[0]?.id;
  const municipio = hospitales.find((h) => String(h.id) === String(hospitalId))?.municipio ?? MUNICIPIOS[0];
  const componente = s?.componente ?? COMPONENTES[0];

  return `
    <form id="registro-form" class="registro-card" novalidate>
      <fieldset class="registro-section">
        <legend class="registro-section__title">1. Datos del paciente</legend>

        <div class="field">
          <label for="nombre_completo">Nombre completo del paciente</label>
          <input id="nombre_completo" name="nombre_completo" type="text" required minlength="3" maxlength="80"
                 autocomplete="off" placeholder="Ej. Carlos Eduardo Mendoza" value="${escapeHtml(s?.paciente ?? "")}" />
        </div>

        <fieldset class="field">
          <legend>Tipo de sangre</legend>
          <div class="blood-pills">${TIPOS_SANGRE.map((t) => bloodPill(t, t === tipo)).join("")}</div>
        </fieldset>

        <div class="field-row">
          ${selectField(
            "componente",
            "Componente requerido",
            COMPONENTES.map((c) => `<option value="${c}" ${c === componente ? "selected" : ""}>${c}</option>`).join(""),
          )}
          ${counter("unidades_requeridas", "Unidades necesarias", s?.unidadesRequeridas ?? 4, 1)}
        </div>

        ${
          s
            ? `<div class="field-row">${counter("unidades_reunidas", "Unidades reunidas", s.unidadesReunidas ?? 0, 0)}</div>`
            : ""
        }
      </fieldset>

      <fieldset class="registro-section">
        <legend class="registro-section__title">2. Hospital y motivo médico</legend>

        <div class="field-row">
          ${selectField(
            "hospital_id",
            "Hospital en BCS",
            hospitales
              .map(
                (h) =>
                  `<option value="${escapeHtml(h.id)}" data-municipio="${escapeHtml(h.municipio)}" ${String(h.id) === String(hospitalId) ? "selected" : ""}>${escapeHtml(h.nombre)}</option>`,
              )
              .join(""),
            "field--tall",
          )}
          ${selectField(
            "municipio",
            "Municipio",
            MUNICIPIOS.map((m) => `<option value="${m}" ${m === municipio ? "selected" : ""}>${m}</option>`).join(""),
            "field--tall",
          )}
        </div>

        <div class="field">
          <label for="motivo">¿Para qué se requiere la sangre? (Motivo)</label>
          <input id="motivo" name="motivo" type="text" required minlength="3" maxlength="120" autocomplete="off"
                 placeholder="Ej. Cirugía de urgencia, tratamiento oncológico, accidente…" value="${escapeHtml(s?.motivo ?? "")}" />
        </div>

        <fieldset class="field">
          <legend>Nivel de urgencia</legend>
          <div class="urgency-cards">
            ${urgencyCard("critica", "Urgencia crítica", (s?.urgencia ?? "critica") === "critica")}
            ${urgencyCard("alta", "Prioridad alta", s?.urgencia === "alta")}
          </div>
        </fieldset>
      </fieldset>

      <fieldset class="registro-section">
        <legend class="registro-section__title">3. Contacto y comprobante médico</legend>

        <div class="field">
          <label for="telefono_contacto">Teléfono de contacto (Familiar o responsable)</label>
          <input id="telefono_contacto" name="telefono_contacto" type="tel" inputmode="tel" autocomplete="tel-national"
                 required maxlength="12" pattern="\\d{3}-\\d{3}-\\d{4}" placeholder="612-000-0000"
                 title="10 dígitos, por ejemplo 612-000-0000" value="${escapeHtml(s?.telefono ?? "")}" />
        </div>

        <div class="field">
          <span class="sr-only" id="comprobante-label">Comprobante médico</span>
          <label class="dropzone ${comprobante ? "has-file" : ""}" for="comprobante" id="dropzone">
            <input id="comprobante" name="comprobante" type="file" class="sr-only"
                   accept="${TIPOS_ACEPTADOS.join(",")}" aria-describedby="comprobante-estado" />
            <span class="dropzone__content" id="dropzone-content">${dropzoneContenido()}</span>
          </label>
          <p class="field__hint" id="comprobante-estado" aria-live="polite">${
            s ? "Si no adjuntas un archivo nuevo, se conserva el comprobante actual." : ""
          }</p>
        </div>
      </fieldset>

      <div class="form-errors" id="form-errors" role="alert" hidden></div>

      ${
        s
          ? `<div class="registro-actions">
               <button type="submit" class="btn btn--primary btn--block">Guardar cambios</button>
               <a class="btn btn--outline btn--block" href="/" data-link>Cancelar</a>
             </div>`
          : `<button type="submit" class="btn btn--primary btn--block">Enviar solicitud a revisión</button>
             <p class="registro-note">${ICONS.shield}Tu solicitud se publicará después de ser verificada.</p>`
      }
    </form>`;
}

function confirmacion(s) {
  return `
    <div class="registro-card registro-exito" role="status">
      <span class="registro-exito__icon">${ICONS.check}</span>
      <h2 class="registro-exito__title" tabindex="-1">Tu solicitud quedó en revisión</h2>
      <p class="registro-exito__folio">Folio <strong>#${escapeHtml(s.id)}</strong> · ${escapeHtml(s.paciente)} · ${escapeHtml(s.tipoSangre)}</p>
      <p class="registro-exito__text">
        Un supervisor verificará la solicitud y el comprobante con <strong>${escapeHtml(s.hospital)}</strong>.
        Cuando sea aprobada se publicará en Inicio para que los donadores compatibles puedan verla.
      </p>
      <div class="registro-actions">
        ${
          isSupervisor()
            ? `<a class="btn btn--primary btn--block" href="/?vista=pendientes" data-link>Revisar pendientes</a>`
            : `<a class="btn btn--primary btn--block" href="/" data-link>Volver a Inicio</a>`
        }
        <button type="button" class="btn btn--outline btn--block" data-action="otra">Registrar otra solicitud</button>
      </div>
    </div>`;
}

/* ───────────── Vista ───────────── */

export default async function RegistrarPacienteView({ query }) {
  const idEditar = query.get("editar");
  const puedeEditar = Boolean(idEditar) && isSupervisor();
  [hospitales, editando] = await Promise.all([getHospitales(), puedeEditar ? getSolicitud(idEditar) : null]);
  comprobante = null;

  if (puedeEditar && !editando) {
    return `
      <section class="registro">
        <div class="empty-state">
          <h1 tabindex="-1">No encontramos esa solicitud</h1>
          <p>Es posible que haya sido eliminada.</p>
          <a class="btn btn--primary" href="/" data-link>Volver a Inicio</a>
        </div>
      </section>`;
  }

  if (editando) comprobante = editando.comprobante ?? null;

  return `
    <section class="registro" aria-labelledby="registro-title">
      <h1 id="registro-title" class="registro__title" tabindex="-1">${
        editando ? "Editar solicitud de paciente" : "Registrar solicitud de paciente"
      }</h1>
      <div id="registro-contenido">${formulario(editando)}</div>
    </section>`;
}

export function afterRender(root) {
  const contenedor = root.querySelector("#registro-contenido");
  if (!contenedor) return;
  enlazarFormulario(contenedor);
}

function enlazarFormulario(contenedor) {
  const form = contenedor.querySelector("#registro-form");
  const errores = form.querySelector("#form-errors");
  const dropzone = form.querySelector("#dropzone");
  const dropContent = form.querySelector("#dropzone-content");
  const estadoArchivo = form.querySelector("#comprobante-estado");
  const inputArchivo = form.querySelector("#comprobante");
  const hospital = form.querySelector("#hospital_id");
  const municipio = form.querySelector("#municipio");
  const telefono = form.querySelector("#telefono_contacto");

  /* Contadores − / + */
  const limitar = (input) => {
    const min = Number(input.min);
    const max = Number(input.max);
    const valor = Math.round(Number(input.value));
    input.value = String(Number.isFinite(valor) ? Math.min(max, Math.max(min, valor)) : min);
  };
  const sincronizarContadores = () => {
    const requeridas = form.querySelector("#unidades_requeridas");
    const reunidas = form.querySelector("#unidades_reunidas");
    if (reunidas) {
      reunidas.max = requeridas.value;
      if (Number(reunidas.value) > Number(requeridas.value)) reunidas.value = requeridas.value;
    }
    form.querySelectorAll(".counter").forEach((c) => {
      const input = c.querySelector("input");
      c.querySelector("[data-step='-1']").disabled = Number(input.value) <= Number(input.min);
      c.querySelector("[data-step='1']").disabled = Number(input.value) >= Number(input.max);
    });
  };
  form.addEventListener("click", (event) => {
    const boton = event.target.closest("[data-step]");
    if (!boton) return;
    const input = form.querySelector(`#${boton.dataset.target}`);
    input.value = String(Number(input.value || 0) + Number(boton.dataset.step));
    limitar(input);
    sincronizarContadores();
  });
  form.querySelectorAll(".counter input").forEach((input) =>
    input.addEventListener("change", () => {
      limitar(input);
      sincronizarContadores();
    }),
  );
  sincronizarContadores();

  /* Hospital ↔ Municipio: el municipio filtra la lista y el hospital fija su municipio */
  const filtrarHospitales = () => {
    [...hospital.options].forEach((op) => {
      const visible = op.dataset.municipio === municipio.value;
      op.hidden = !visible;
      op.disabled = !visible;
    });
    if (hospital.selectedOptions[0]?.disabled) {
      const primero = [...hospital.options].find((op) => !op.disabled);
      if (primero) hospital.value = primero.value;
    }
  };
  municipio.addEventListener("change", filtrarHospitales);
  hospital.addEventListener("change", () => {
    municipio.value = hospital.selectedOptions[0]?.dataset.municipio ?? municipio.value;
    filtrarHospitales();
  });
  filtrarHospitales();

  /* Teléfono con formato 612-000-0000 mientras se escribe */
  telefono.addEventListener("input", () => {
    telefono.value = formatearTelefono(telefono.value);
  });

  /* Comprobante: clic o arrastrar y soltar */
  const procesarArchivo = async (file) => {
    if (!file) return;
    estadoArchivo.textContent = "Procesando archivo…";
    dropzone.classList.remove("has-error");
    try {
      comprobante = await prepararComprobante(file);
      estadoArchivo.textContent = `Archivo listo: ${comprobante.nombre} (${formatBytes(comprobante.tamano)}).`;
      dropzone.classList.add("has-file");
    } catch (error) {
      estadoArchivo.textContent = error.message;
      dropzone.classList.add("has-error");
    }
    dropContent.innerHTML = dropzoneContenido();
    inputArchivo.value = ""; // permite volver a elegir el mismo archivo
  };
  inputArchivo.addEventListener("change", () => procesarArchivo(inputArchivo.files[0]));
  ["dragenter", "dragover"].forEach((tipo) =>
    dropzone.addEventListener(tipo, (event) => {
      event.preventDefault();
      dropzone.classList.add("is-dragging");
    }),
  );
  ["dragleave", "drop"].forEach((tipo) =>
    dropzone.addEventListener(tipo, () => dropzone.classList.remove("is-dragging")),
  );
  dropzone.addEventListener("drop", (event) => {
    event.preventDefault();
    procesarArchivo(event.dataTransfer.files[0]);
  });

  /* Envío */
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    errores.hidden = true;
    telefono.setCustomValidity(/^\d{3}-\d{3}-\d{4}$/.test(telefono.value) ? "" : "Escribe 10 dígitos: 612-000-0000.");

    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }
    if (!comprobante && !editando) {
      estadoArchivo.textContent = "Adjunta la foto de la solicitud u orden del banco de sangre.";
      dropzone.classList.add("has-error");
      dropzone.scrollIntoView({ block: "center", behavior: "smooth" });
      inputArchivo.focus();
      return;
    }

    const data = new FormData(form);
    const datos = {
      paciente: { nombre_completo: data.get("nombre_completo"), tipo_sangre: data.get("tipo_sangre") },
      solicitud: {
        hospital_id: Number(data.get("hospital_id")) || data.get("hospital_id"),
        urgencia: data.get("urgencia"),
        motivo: data.get("motivo"),
        componente: data.get("componente"),
        unidades_requeridas: Number(data.get("unidades_requeridas")),
        telefono_contacto: data.get("telefono_contacto"),
        comprobante,
      },
    };
    if (editando) {
      datos.solicitud.unidades_reunidas = Number(data.get("unidades_reunidas"));
      // undefined = conservar el comprobante guardado
      if (comprobante === (editando.comprobante ?? null)) datos.solicitud.comprobante = undefined;
    }

    const boton = form.querySelector("[type='submit']");
    boton.disabled = true;
    boton.textContent = editando ? "Guardando…" : "Enviando…";

    try {
      if (editando) {
        const actualizada = await actualizarSolicitud(editando.id, datos);
        setFlash(`Se guardaron los cambios de la solicitud de ${actualizada.paciente}.`);
        go(actualizada.estado === ESTADOS.PENDIENTE ? "/?vista=pendientes" : "/");
        return;
      }
      const nueva = await registrarSolicitud(datos);
      comprobante = null;
      contenedor.innerHTML = confirmacion(nueva);
      contenedor.querySelector("h2").focus();
      window.scrollTo({ top: 0, behavior: "smooth" });
      contenedor.querySelector("[data-action='otra']").addEventListener("click", () => {
        contenedor.innerHTML = formulario(null);
        enlazarFormulario(contenedor);
        contenedor.querySelector("#nombre_completo").focus();
      });
    } catch (error) {
      errores.textContent = error.message;
      errores.hidden = false;
      boton.disabled = false;
      boton.textContent = editando ? "Guardar cambios" : "Enviar solicitud a revisión";
      errores.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  });
}
