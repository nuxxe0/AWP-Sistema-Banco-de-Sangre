// Compartir con Web Share API (menú nativo del celular) y, si no existe,
// copiar el enlace al portapapeles.
//
// @returns {Promise<"compartido"|"cancelado"|"copiado"|"error">}
export async function compartir({ title, text, url }) {
  if (navigator.share) {
    try {
      await navigator.share({ title, text, url });
      return "compartido";
    } catch (error) {
      if (error?.name === "AbortError") return "cancelado"; // el usuario cerró el menú
      // Otros errores (p. ej. NotAllowedError): se intenta copiar
    }
  }
  const contenido = `${title}\n${url}`;
  try {
    await navigator.clipboard.writeText(contenido);
    return "copiado";
  } catch {
    return copiarConTextarea(contenido) ? "copiado" : "error";
  }
}

/**
 * Copia un texto al portapapeles (Clipboard API y, si falla, execCommand).
 * @returns {Promise<boolean>} true si se copió
 */
export async function copiarTexto(contenido) {
  try {
    await navigator.clipboard.writeText(contenido);
    return true;
  } catch {
    return copiarConTextarea(contenido);
  }
}

/**
 * Copia SIEMPRE el texto completo al portapapeles (listo para Ctrl+V en
 * WhatsApp/Facebook) y además abre el menú nativo de compartir si existe.
 * La copia va primero: navigator.share abre una ventana que quita el foco
 * a la página y el portapapeles ya no se podría escribir.
 *
 * @returns {Promise<{copiado: boolean, compartido: "compartido"|"cancelado"|"no-disponible"|"error"}>}
 */
export async function copiarYCompartir({ title, text, url }) {
  const copiado = await copiarTexto(text);
  if (!navigator.share) return { copiado, compartido: "no-disponible" };
  try {
    await navigator.share({ title, text, url });
    return { copiado, compartido: "compartido" };
  } catch (error) {
    return { copiado, compartido: error?.name === "AbortError" ? "cancelado" : "error" };
  }
}

/** Respaldo para navegadores sin Clipboard API (o contexto no seguro). */
function copiarConTextarea(contenido) {
  const area = document.createElement("textarea");
  area.value = contenido;
  area.setAttribute("readonly", "");
  area.style.cssText = "position:fixed;opacity:0;pointer-events:none";
  document.body.append(area);
  area.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  area.remove();
  return ok;
}
