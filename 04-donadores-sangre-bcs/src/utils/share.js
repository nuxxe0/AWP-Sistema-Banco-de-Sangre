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
