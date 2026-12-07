// Botón luna / sol del header: alterna modo claro ↔ oscuro.
// - Preferencia guardada en localStorage ("dona_bcs_theme": "light" | "dark").
// - Sin preferencia guardada se sigue al sistema (prefers-color-scheme), también
//   si el sistema cambia mientras la app está abierta.
// - Actualiza <meta name="theme-color"> para que la barra del navegador/PWA combine.
// El tema inicial lo aplica un script en <head> de index.html (antes de pintar,
// sin parpadeo); este módulo solo lo mantiene sincronizado.
import { ICONS } from "./icons.js";

const STORAGE_KEY = "dona_bcs_theme";
const THEME_COLOR = { light: "#B91C1C", dark: "#6B141A" };
const consultaSistema = window.matchMedia("(prefers-color-scheme: dark)");

function temaGuardado() {
  try {
    const valor = localStorage.getItem(STORAGE_KEY);
    return valor === "dark" || valor === "light" ? valor : null;
  } catch {
    return null;
  }
}

const temaActual = () => temaGuardado() ?? (consultaSistema.matches ? "dark" : "light");

function aplicarTema(tema, boton) {
  document.documentElement.dataset.theme = tema;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_COLOR[tema]);
  if (!boton) return;
  const oscuro = tema === "dark";
  // Muestra el ícono del modo al que se cambiará
  boton.innerHTML = oscuro ? ICONS.sun : ICONS.moon;
  boton.setAttribute("aria-pressed", String(oscuro));
  const texto = oscuro ? "Cambiar a modo claro" : "Cambiar a modo oscuro";
  boton.setAttribute("aria-label", texto);
  boton.title = texto;
}

export function mountThemeToggle(boton) {
  if (!boton) return;
  aplicarTema(temaActual(), boton);

  boton.addEventListener("click", () => {
    const nuevo = temaActual() === "dark" ? "light" : "dark";
    try {
      localStorage.setItem(STORAGE_KEY, nuevo);
    } catch {
      /* almacenamiento no disponible: el cambio dura solo esta sesión */
    }
    aplicarTema(nuevo, boton);
  });

  consultaSistema.addEventListener("change", () => {
    if (!temaGuardado()) aplicarTema(temaActual(), boton);
  });
}
