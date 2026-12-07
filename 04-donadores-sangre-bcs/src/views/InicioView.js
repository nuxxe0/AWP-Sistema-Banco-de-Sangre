import "../styles/views/inicio.css";
import { getSolicitudes, calcularKpis } from "../services/solicitudesService.js";
import { isSupervisor } from "../services/roleService.js";
import SolicitudCard from "../components/SolicitudCard.js";
import { ICONS } from "../components/icons.js";
import { MUNICIPIOS, TIPOS_SANGRE } from "../utils/constants.js";

// Vista · Inicio (Alertas urgentes)
//   Supervisor: KPIs + tarjetas con "Editar paciente" y "Ver compatibles".
//   Usuario:    filtros + tarjetas.
// Los filtros viven en la URL (?municipio=La%20Paz&tipo=O-) para poder
// compartir o recargar la búsqueda.

let solicitudes = [];

function filtrosDesdeUrl(query) {
  const municipio = query.get("municipio") ?? "";
  // URLSearchParams convierte "+" en espacio: "A+" llega como "A "
  const tipo = (query.get("tipo") ?? "").replace(" ", "+");
  return {
    municipio: MUNICIPIOS.includes(municipio) ? municipio : "",
    tipo: TIPOS_SANGRE.includes(tipo) ? tipo : "",
  };
}

const filtrar = ({ municipio, tipo }) =>
  solicitudes.filter((s) => (!municipio || s.municipio === municipio) && (!tipo || s.tipoSangre === tipo));

function renderKpis() {
  const { activas, criticas, faltantes } = calcularKpis(solicitudes);
  const kpi = (valor, etiqueta, icono, critico = false) => `
    <li class="kpi ${critico ? "kpi--critical" : ""}">
      <div>
        <span class="kpi__value">${valor}</span>
        <span class="kpi__label">${etiqueta}</span>
      </div>
      <span class="kpi__icon">${icono}</span>
    </li>`;
  return `
    <ul class="kpis" aria-label="Indicadores">
      ${kpi(activas, "Alertas activas", ICONS.activity)}
      ${kpi(criticas, "Críticas", ICONS.alertTriangle, true)}
      ${kpi(faltantes, "Solicitudes faltantes", ICONS.bloodBag)}
    </ul>`;
}

function renderGrid(filtros) {
  const lista = filtrar(filtros);
  if (!lista.length) {
    return `
      <div class="empty-state">
        <h3>Sin solicitudes con estos filtros</h3>
        <p>Prueba con otro municipio o tipo de sangre.</p>
      </div>`;
  }
  const supervisor = isSupervisor();
  return lista.map((s) => SolicitudCard(s, { supervisor })).join("");
}

const pill = (value, label, checked) => `
  <label class="pill">
    <input type="radio" name="municipio" value="${value}" ${checked ? "checked" : ""} />
    <span>${label}</span>
  </label>`;

export default async function InicioView({ query }) {
  solicitudes = await getSolicitudes();
  const filtros = filtrosDesdeUrl(query);

  return `
    <section class="inicio" aria-labelledby="inicio-title">
      <h1 id="inicio-title" class="sr-only" tabindex="-1">Solicitudes urgentes de sangre en Baja California Sur</h1>

      ${isSupervisor() ? renderKpis() : ""}

      <form class="filtros" id="filtros" aria-label="Filtrar solicitudes">
        <div class="filtros__municipios" role="radiogroup" aria-labelledby="filtro-municipio">
          <span class="filtros__label" id="filtro-municipio">Municipio</span>
          <div class="pills">
            ${pill("", "Todos", !filtros.municipio)}
            ${MUNICIPIOS.map((m) => pill(m, m, filtros.municipio === m)).join("")}
          </div>
        </div>

        <label class="filtros__tipo">
          <span class="filtros__label">Tipo de sangre</span>
          <span class="select">
            <select name="tipo">
              <option value="">Todos</option>
              ${TIPOS_SANGRE.map((t) => `<option value="${t}" ${filtros.tipo === t ? "selected" : ""}>${t}</option>`).join("")}
            </select>
            ${ICONS.chevronDown}
          </span>
        </label>
      </form>

      <div class="section-head">
        <h2 class="section-head__title">Solicitudes activas</h2>
        <span class="count-badge" id="solicitudes-count">${filtrar(filtros).length}</span>
        <span class="section-head__meta">Críticas primero</span>
      </div>

      <p class="inicio__aviso" id="inicio-aviso" role="status" hidden></p>

      <div class="solicitudes-grid" id="solicitudes-grid">
        ${renderGrid(filtros)}
      </div>
    </section>
  `;
}

export function afterRender(root) {
  const vista = root.querySelector(".inicio");
  const form = vista.querySelector("#filtros");
  const grid = vista.querySelector("#solicitudes-grid");
  const count = vista.querySelector("#solicitudes-count");
  const aviso = vista.querySelector("#inicio-aviso");

  form.addEventListener("submit", (event) => event.preventDefault());

  form.addEventListener("change", () => {
    const data = new FormData(form);
    const filtros = { municipio: data.get("municipio") ?? "", tipo: data.get("tipo") ?? "" };
    grid.innerHTML = renderGrid(filtros);
    count.textContent = filtrar(filtros).length;

    // Filtros en la URL sin crear entradas de historial
    const params = new URLSearchParams();
    if (filtros.municipio) params.set("municipio", filtros.municipio);
    if (filtros.tipo) params.set("tipo", filtros.tipo);
    const search = params.toString();
    window.history.replaceState({}, "", window.location.pathname + (search ? `?${search}` : ""));
  });

  // "Ver compatibles" (Supervisor): la búsqueda de donadores llega en un módulo posterior
  vista.addEventListener("click", (event) => {
    const boton = event.target.closest("[data-action='compatibles']");
    if (!boton) return;
    aviso.textContent = `La búsqueda de donadores compatibles con ${boton.dataset.tipo} estará disponible en el módulo de Donadores.`;
    aviso.hidden = false;
  });
}
