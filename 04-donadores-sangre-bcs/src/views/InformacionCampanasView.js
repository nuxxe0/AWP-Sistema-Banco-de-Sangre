import "../styles/views/informacionCampanas.css";
import {
  getPublicaciones,
  getPublicacion,
  eliminarPublicacion,
  TIPOS_PUBLICACION,
  ESTADOS_CAMPANA,
} from "../services/publicacionesService.js";
import { isSupervisor } from "../services/roleService.js";
import { CampanaCard, ArticuloCard, fechaHorario } from "../components/PublicacionCard.js";
import { CampanaDetalle, ArticuloDetalle } from "../components/PublicacionDetalle.js";
import { abrirFormularioPublicacion } from "../components/PublicacionFormModal.js";
import { openModal } from "../components/Modal.js";
import { ICONS } from "../components/icons.js";
import { compartir } from "../utils/share.js";
import { escapeHtml } from "../utils/format.js";

// Vista · Información y Campañas de Donación (/informacion-campanas) — Figma
//   Todos:      campañas próximas / en curso y artículos informativos;
//               "Ver detalles", "Compartir" y "Leer artículo".
//   Supervisor: botón "+ Crear campaña o artículo" e íconos Editar / Eliminar
//               en cada tarjeta (en modo Usuario no se generan).
// Enlace directo: ?campana=<id> o ?articulo=<id> abre su modal (se usa al compartir).

const state = { campanas: [], articulos: [] };

async function cargarDatos() {
  const { campanas, articulos } = await getPublicaciones();
  // Las campañas finalizadas solo las ve el supervisor (para editarlas o darlas de baja)
  state.campanas = isSupervisor() ? campanas : campanas.filter((c) => c.estado !== ESTADOS_CAMPANA.FINALIZADA);
  state.articulos = articulos;
}

const urlPublicacion = (p) => {
  const param = p.tipo === TIPOS_PUBLICACION.ARTICULO ? "articulo" : "campana";
  return new URL(`informacion-campanas?${param}=${encodeURIComponent(p.id)}`, window.location.origin + import.meta.env.BASE_URL).href;
};

/* ───────────── Plantillas ───────────── */

function renderCampanas() {
  if (!state.campanas.length) {
    return `
      <div class="empty-state">
        <span class="empty-state__icon">${ICONS.calendar}</span>
        <h3>No hay campañas programadas</h3>
        <p>${isSupervisor() ? "Crea una con el botón “Crear campaña o artículo”." : "Vuelve pronto: aquí aparecerán las próximas jornadas de donación en BCS."}</p>
      </div>`;
  }
  return state.campanas.map((c) => CampanaCard(c, { supervisor: isSupervisor() })).join("");
}

function renderArticulos() {
  if (!state.articulos.length) {
    return `
      <div class="empty-state">
        <span class="empty-state__icon">${ICONS.fileText}</span>
        <h3>Aún no hay artículos</h3>
      </div>`;
  }
  return state.articulos.map((a) => ArticuloCard(a, { supervisor: isSupervisor() })).join("");
}

/* ───────────── Vista ───────────── */

export default async function InformacionCampanasView() {
  await cargarDatos();
  return `
    <section class="info" aria-labelledby="info-title">
      <header class="info__header">
        <div>
          <h1 id="info-title" class="info__title" tabindex="-1">Información y Campañas de Donación</h1>
          <p class="info__subtitle">Conoce los requisitos oficiales (NOM-253) y participa en jornadas altruistas en BCS</p>
        </div>
        ${
          isSupervisor()
            ? `<button type="button" class="btn btn--primary info__crear" data-pub-action="crear">${ICONS.plus}Crear campaña o artículo</button>`
            : ""
        }
      </header>

      <p class="info__aviso" id="info-aviso" role="status" hidden></p>

      <section class="info__seccion" aria-labelledby="campanas-title">
        <h2 id="campanas-title" class="info__seccion-title">Próximas Campañas en BCS</h2>
        <div class="campanas-grid" id="campanas-grid">${renderCampanas()}</div>
      </section>

      <section class="info__seccion" aria-labelledby="articulos-title">
        <h2 id="articulos-title" class="info__seccion-title">Artículos Informativos</h2>
        <div class="articulos-grid" id="articulos-grid">${renderArticulos()}</div>
      </section>
    </section>`;
}

export function afterRender(root, { query }) {
  const vista = root.querySelector(".info");
  const aviso = vista.querySelector("#info-aviso");
  let avisoTimer;

  const mostrarAviso = (mensaje, tipo = "ok") => {
    clearTimeout(avisoTimer);
    aviso.textContent = mensaje;
    aviso.dataset.tipo = tipo;
    aviso.hidden = false;
    avisoTimer = setTimeout(() => (aviso.hidden = true), 6000);
  };

  const repintar = async () => {
    await cargarDatos();
    vista.querySelector("#campanas-grid").innerHTML = renderCampanas();
    vista.querySelector("#articulos-grid").innerHTML = renderArticulos();
  };

  const buscar = (id) => [...state.campanas, ...state.articulos].find((p) => String(p.id) === String(id));

  async function compartirPublicacion(p) {
    const esCampana = p.tipo === TIPOS_PUBLICACION.CAMPANA;
    const resultado = await compartir({
      title: p.titulo,
      text: esCampana ? `${p.titulo} · ${fechaHorario(p)} · ${p.sede}` : p.resumen,
      url: urlPublicacion(p),
    });
    if (resultado === "copiado") mostrarAviso("Enlace copiado al portapapeles. ¡Compártelo!");
    if (resultado === "error") mostrarAviso(`No se pudo compartir. Copia este enlace: ${urlPublicacion(p)}`, "error");
  }

  /** Modal de lectura; deja ?campana= / ?articulo= en la URL mientras está abierto. */
  function abrirLectura(p) {
    const esCampana = p.tipo === TIPOS_PUBLICACION.CAMPANA;
    const ruta = window.location.pathname;
    window.history.replaceState({}, "", `${ruta}?${esCampana ? "campana" : "articulo"}=${encodeURIComponent(p.id)}`);
    openModal({
      title: escapeHtml(p.titulo),
      body: esCampana ? CampanaDetalle(p) : ArticuloDetalle(p),
      size: "md",
      variant: "lectura",
      onClose: () => {
        // Solo si seguimos en esta vista (al navegar, el router ya cambió la URL)
        if (window.location.pathname === ruta) window.history.replaceState({}, "", ruta);
      },
      onMount(dialog) {
        dialog.querySelector("[data-detalle-action='compartir']")?.addEventListener("click", () => compartirPublicacion(p));
      },
    });
  }

  vista.addEventListener("click", async (event) => {
    const boton = event.target.closest("[data-pub-action]");
    if (!boton) return;
    const accion = boton.dataset.pubAction;
    const p = buscar(boton.dataset.id);

    if (accion === "ver" || accion === "leer") {
      if (p) abrirLectura(p);
      return;
    }
    if (accion === "compartir") {
      if (p) await compartirPublicacion(p);
      return;
    }

    // Acciones de supervisor (la UI no las muestra al Usuario; se verifica de nuevo)
    if (!isSupervisor()) return;

    if (accion === "crear" || accion === "editar") {
      await abrirFormularioPublicacion({
        publicacion: accion === "editar" ? p : null,
        onGuardado: async (_pub, mensaje) => {
          await repintar();
          mostrarAviso(mensaje);
        },
      });
      return;
    }

    if (accion === "eliminar" && p) {
      const tipoTexto = p.tipo === TIPOS_PUBLICACION.ARTICULO ? "el artículo" : "la campaña";
      if (!window.confirm(`¿Eliminar ${tipoTexto} “${p.titulo}”? Dejará de ser visible para la comunidad.`)) return;
      try {
        await eliminarPublicacion(p.id);
        await repintar();
        mostrarAviso(`Se eliminó ${tipoTexto} “${p.titulo}”.`);
      } catch (error) {
        mostrarAviso(error.message, "error");
      }
    }
  });

  // Enlace compartido: /informacion-campanas?campana=2 abre directamente su detalle
  const idCompartido = query.get("campana") ?? query.get("articulo");
  if (idCompartido) {
    getPublicacion(idCompartido).then((p) => {
      const visible = p && buscar(p.id);
      if (visible) abrirLectura(visible);
      else {
        window.history.replaceState({}, "", window.location.pathname);
        mostrarAviso("Esa publicación ya no está disponible.", "error");
      }
    });
  }
}
