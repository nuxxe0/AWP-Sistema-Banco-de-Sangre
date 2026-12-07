// Modal "Nueva Publicación" (EXCLUSIVO del Supervisor) — diseño Figma.
//   Paso 1: tipo (Campaña / Evento · Artículo Informativo), píldoras segmentadas.
//   Paso 2: detalles; los campos cambian según el tipo. El grupo inactivo se
//           desactiva (<fieldset disabled>), así no se valida ni se envía.
// Con `publicacion` abre en modo edición ("Guardar cambios").
import { openModal } from "./Modal.js";
import { ICONS } from "./icons.js";
import { getHospitales } from "../services/hospitalesService.js";
import { crearPublicacion, actualizarPublicacion } from "../services/publicacionesService.js";
import { alertarNuevaCampana } from "../services/alertasService.js";
import { MUNICIPIOS, TIPOS_PUBLICACION, CATEGORIAS_ARTICULO } from "../utils/constants.js";
import { escapeHtml } from "../utils/format.js";
import { fechaISO } from "../utils/fechas.js";

const { CAMPANA, ARTICULO } = TIPOS_PUBLICACION;

// Instituciones sugeridas además del catálogo de hospitales
const INSTITUCIONES_EXTRA = [
  { nombre: "UABCS Campus La Paz & CETS BCS", municipio: "La Paz" },
  { nombre: "HGZ No. 38 IMSS", municipio: "Los Cabos" },
];

const v = (valor) => escapeHtml(valor ?? "");

const opciones = (lista, seleccion, placeholder) =>
  `<option value="" disabled ${seleccion ? "" : "selected"}>${placeholder}</option>` +
  lista.map((x) => `<option value="${v(x)}" ${x === seleccion ? "selected" : ""}>${v(x)}</option>`).join("");

function formulario(p, instituciones) {
  const tipo = p?.tipo ?? CAMPANA;
  const c = p?.tipo === CAMPANA ? p : null;
  const a = p?.tipo === ARTICULO ? p : null;

  const segmento = (valor, etiqueta) => `
    <label class="segmented__option">
      <input type="radio" name="tipo" value="${valor}" ${tipo === valor ? "checked" : ""} />
      <span>${etiqueta}</span>
    </label>`;

  return `
    <form class="pub-form" novalidate>
      <section class="pub-form__step" aria-labelledby="paso-1">
        <h3 class="pub-form__step-title" id="paso-1"><span class="pub-form__num">1</span>Tipo de publicación</h3>
        <div class="segmented" role="radiogroup" aria-labelledby="paso-1">
          ${segmento(CAMPANA, "Campaña / Evento")}
          ${segmento(ARTICULO, "Artículo Informativo")}
        </div>
      </section>

      <section class="pub-form__step" aria-labelledby="paso-2">
        <h3 class="pub-form__step-title" id="paso-2"><span class="pub-form__num">2</span>Detalles principales</h3>

        <div class="pub-field">
          <label for="pub-titulo">Título</label>
          <input id="pub-titulo" name="titulo" type="text" required minlength="5" maxlength="100" autocomplete="off"
                 data-placeholder-campana="Ej. Jornada Universitaria de Donación Altruista"
                 data-placeholder-articulo="Ej. ¿Puedo donar sangre? Empieza aquí"
                 value="${v(p?.titulo)}" />
        </div>

        <fieldset class="pub-form__grupo" data-campos="${CAMPANA}">
          <legend class="sr-only">Datos de la campaña</legend>
          <div class="pub-field">
            <label for="pub-institucion">Institución/Hospital en BCS</label>
            <span class="pub-input-icon">
              <input id="pub-institucion" name="institucion" type="text" list="pub-instituciones" required
                     minlength="3" maxlength="100" autocomplete="off"
                     placeholder="Selecciona o escribe una institución" value="${v(c?.institucion)}" />
              ${ICONS.chevronDown}
            </span>
            <datalist id="pub-instituciones">
              ${instituciones.map((i) => `<option value="${v(i.nombre)}"></option>`).join("")}
            </datalist>
          </div>

          <div class="pub-form__row">
            <div class="pub-field">
              <label for="pub-municipio">Municipio</label>
              <span class="pub-select">
                <select id="pub-municipio" name="municipio" required>
                  ${opciones(MUNICIPIOS, c?.municipio, "Selecciona un municipio")}
                </select>
                ${ICONS.chevronDown}
              </span>
            </div>
            <div class="pub-field">
              <label for="pub-fecha">Fecha y Horario</label>
              <input id="pub-fecha" name="fecha" type="date" required ${c ? "" : `min="${fechaISO()}"`}
                     value="${v(c?.fecha)}" />
            </div>
          </div>

          <div class="pub-form__row">
            <div class="pub-field">
              <label for="pub-hora-inicio">Hora de inicio</label>
              <input id="pub-hora-inicio" name="hora_inicio" type="time" required step="900" value="${v(c?.horaInicio ?? "08:00")}" />
            </div>
            <div class="pub-field">
              <label for="pub-hora-fin">Hora de fin</label>
              <input id="pub-hora-fin" name="hora_fin" type="time" required step="900" value="${v(c?.horaFin ?? "14:00")}" />
            </div>
          </div>

          <div class="pub-field">
            <label for="pub-sede">Sede exacta</label>
            <span class="pub-input-icon">
              <input id="pub-sede" name="sede" type="text" required minlength="3" maxlength="120" autocomplete="off"
                     placeholder="Ej. Poliforo Cultural Universitario, La Paz" value="${v(c?.sede)}" />
              ${ICONS.mapPin}
            </span>
          </div>

          <div class="pub-field">
            <label for="pub-descripcion">Descripción/Contenido</label>
            <textarea id="pub-descripcion" name="descripcion" rows="5" required minlength="20" maxlength="3000"
                      placeholder="Comparte el objetivo, los requisitos y cómo participar…">${v(c?.descripcion)}</textarea>
          </div>
        </fieldset>

        <fieldset class="pub-form__grupo" data-campos="${ARTICULO}">
          <legend class="sr-only">Datos del artículo</legend>
          <div class="pub-form__row">
            <div class="pub-field">
              <label for="pub-categoria">Categoría</label>
              <span class="pub-select">
                <select id="pub-categoria" name="categoria" required>
                  ${opciones(CATEGORIAS_ARTICULO, a?.categoria, "Selecciona una categoría")}
                </select>
                ${ICONS.chevronDown}
              </span>
            </div>
            <div class="pub-field">
              <label for="pub-lectura">Tiempo de lectura</label>
              <span class="pub-input-sufijo">
                <input id="pub-lectura" name="lectura_min" type="number" inputmode="numeric" required min="1" max="60"
                       step="1" value="${v(a?.lecturaMin ?? 3)}" />
                <span aria-hidden="true">min lectura</span>
              </span>
            </div>
          </div>

          <div class="pub-field">
            <label for="pub-resumen">Resumen corto</label>
            <textarea id="pub-resumen" name="resumen" rows="2" required minlength="20" maxlength="200"
                      placeholder="Dos líneas que inviten a leer el artículo…">${v(a?.resumen)}</textarea>
          </div>

          <div class="pub-field">
            <label for="pub-contenido">Contenido completo del artículo</label>
            <textarea id="pub-contenido" name="contenido" rows="8" required minlength="50" maxlength="8000"
                      placeholder="Escribe el artículo completo…">${v(a?.contenido)}</textarea>
          </div>
        </fieldset>

        <p class="pub-form__ayuda">Formato: deja una línea en blanco entre párrafos, inicia con “## ” un subtítulo y con “- ” una viñeta.</p>
      </section>

      <p class="pub-form__error" role="alert" hidden></p>

      <button type="submit" class="btn btn--primary btn--block">${p ? "Guardar cambios" : "Publicar en Dona BCS"}</button>
      <p class="pub-form__nota">La publicación será visible para toda la comunidad.</p>
    </form>`;
}

/**
 * @param {{publicacion?: object|null, onGuardado: (pub: object, mensaje: string) => void}} options
 */
export async function abrirFormularioPublicacion({ publicacion = null, onGuardado }) {
  const hospitales = await getHospitales().catch(() => []);
  const instituciones = [
    ...INSTITUCIONES_EXTRA,
    ...hospitales.map((h) => ({ nombre: h.nombre, municipio: h.municipio })),
  ];

  openModal({
    eyebrow: "Vista supervisor",
    title: publicacion ? "Editar publicación" : "Nueva Publicación",
    subtitle: "Comparte una oportunidad de donar o información que ayude a nuestra comunidad.",
    body: formulario(publicacion, instituciones),
    size: "md",
    variant: "form",
    onMount(dialog, close) {
      const form = dialog.querySelector(".pub-form");
      const error = form.querySelector(".pub-form__error");
      const titulo = form.querySelector("#pub-titulo");
      const grupos = form.querySelectorAll("[data-campos]");

      /* Paso 1 → muestra solo los campos del tipo elegido */
      const aplicarTipo = () => {
        const tipo = form.tipo.value;
        grupos.forEach((g) => {
          const activo = g.dataset.campos === tipo;
          g.hidden = !activo;
          g.disabled = !activo;
        });
        titulo.placeholder = titulo.dataset[tipo === ARTICULO ? "placeholderArticulo" : "placeholderCampana"];
        error.hidden = true;
      };
      form.addEventListener("change", (event) => {
        if (event.target.name === "tipo") aplicarTipo();
      });
      aplicarTipo();

      /* Elegir una institución conocida fija su municipio */
      form.querySelector("#pub-institucion").addEventListener("change", (event) => {
        const conocida = instituciones.find((i) => i.nombre === event.target.value.trim());
        if (conocida) form.querySelector("#pub-municipio").value = conocida.municipio;
      });

      titulo.focus();

      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        error.hidden = true;
        if (!form.checkValidity()) {
          form.reportValidity();
          return;
        }
        const datos = Object.fromEntries(new FormData(form)); // los <fieldset disabled> no se incluyen
        const boton = form.querySelector("[type='submit']");
        const textoBoton = boton.textContent;
        boton.disabled = true;
        boton.textContent = publicacion ? "Guardando…" : "Publicando…";
        try {
          const guardada = publicacion
            ? await actualizarPublicacion(publicacion.id, datos)
            : await crearPublicacion(datos);
          // Campaña NUEVA → alerta en la campana del header + notificación nativa
          if (!publicacion && guardada.tipo === CAMPANA) alertarNuevaCampana(guardada);
          const tipoTexto = guardada.tipo === ARTICULO ? "El artículo" : "La campaña";
          close();
          onGuardado?.(
            guardada,
            publicacion
              ? `Se guardaron los cambios de “${guardada.titulo}”.`
              : `${tipoTexto} “${guardada.titulo}” ya es visible para toda la comunidad.`,
          );
        } catch (e) {
          error.textContent = e.message;
          error.hidden = false;
          boton.disabled = false;
          boton.textContent = textoBoton;
          error.scrollIntoView({ block: "nearest", behavior: "smooth" });
        }
      });
    },
  });
}
