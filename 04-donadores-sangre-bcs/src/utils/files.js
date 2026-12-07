// Manejo del comprobante médico (foto u orden del banco de sangre).
//
// localStorage tiene un límite aproximado de 5 MB por sitio y Base64 ocupa
// ~33 % más que el archivo original. Por eso:
//   - Las imágenes se redimensionan (máx. 1600 px) y se recomprimen a JPEG.
//   - Los PDF no se pueden comprimir en el navegador: se limitan a 1 MB.

export const TIPOS_ACEPTADOS = ["image/jpeg", "image/png", "application/pdf"];
export const MAX_IMAGEN_BYTES = 15 * 1024 * 1024; // antes de comprimir
export const MAX_PDF_BYTES = 1024 * 1024;
const MAX_LADO = 1600;
const CALIDAD_JPEG = 0.75;

export function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function leerComoDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("No se pudo leer el archivo."));
    reader.readAsDataURL(file);
  });
}

function cargarImagen(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("La imagen está dañada o no es válida."));
    img.src = src;
  });
}

async function comprimirImagen(file) {
  const original = await leerComoDataUrl(file);
  const img = await cargarImagen(original);
  const escala = Math.min(1, MAX_LADO / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.width * escala);
  canvas.height = Math.round(img.height * escala);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff"; // fondo blanco para PNG con transparencia
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const comprimida = canvas.toDataURL("image/jpeg", CALIDAD_JPEG);
  // Si por alguna razón la versión "comprimida" pesa más, se queda la original
  return comprimida.length < original.length ? comprimida : original;
}

/** Tamaño aproximado en bytes del contenido de un DataURL Base64. */
const bytesDeDataUrl = (dataUrl) => Math.round(((dataUrl.length - dataUrl.indexOf(",") - 1) * 3) / 4);

/**
 * Valida y convierte el archivo a un objeto listo para guardar.
 * @returns {Promise<{nombre: string, tipo: string, tamano: number, dataUrl: string}>}
 */
export async function prepararComprobante(file) {
  if (!file) throw new Error("No se seleccionó ningún archivo.");
  if (!TIPOS_ACEPTADOS.includes(file.type)) throw new Error("Formato no válido. Usa JPG, PNG o PDF.");

  if (file.type === "application/pdf") {
    if (file.size > MAX_PDF_BYTES) {
      throw new Error(`El PDF pesa ${formatBytes(file.size)}; el máximo es ${formatBytes(MAX_PDF_BYTES)}. Puedes enviar una foto en su lugar.`);
    }
    const dataUrl = await leerComoDataUrl(file);
    return { nombre: file.name, tipo: file.type, tamano: file.size, dataUrl };
  }

  if (file.size > MAX_IMAGEN_BYTES) throw new Error(`La imagen pesa ${formatBytes(file.size)}; el máximo es 15 MB.`);
  const dataUrl = await comprimirImagen(file);
  const tipo = dataUrl.startsWith("data:image/jpeg") ? "image/jpeg" : file.type;
  return { nombre: file.name, tipo, tamano: bytesDeDataUrl(dataUrl), dataUrl };
}

/**
 * DataURL → URL de objeto (blob:). Sirve para mostrar PDFs en un <iframe>
 * (los navegadores bloquean los PDF en data:). Recuerda revocarla al cerrar.
 */
export function dataUrlABlobUrl(dataUrl) {
  const [cabecera, base64] = dataUrl.split(",");
  const tipo = /data:([^;]+)/.exec(cabecera)?.[1] ?? "application/octet-stream";
  const binario = atob(base64);
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
  return URL.createObjectURL(new Blob([bytes], { type: tipo }));
}
