import { defineConfig } from "vite";

// Solo en `npm run build`: genera dist/precache-manifest.json con todos los
// JS/CSS/imágenes de la compilación (incluidas las vistas que se cargan bajo
// demanda). public/sw.js lo descarga al instalarse para que la app abra
// completa sin conexión desde la primera visita.
function precacheManifest() {
  return {
    name: "dona-bcs-precache-manifest",
    apply: "build",
    generateBundle(_opciones, bundle) {
      const archivos = Object.values(bundle)
        .map((salida) => salida.fileName)
        .filter((nombre) => !nombre.endsWith(".map") && nombre !== "index.html")
        .map((nombre) => `/${nombre}`);
      this.emitFile({
        type: "asset",
        fileName: "precache-manifest.json",
        source: JSON.stringify({ version: Date.now(), archivos }, null, 2),
      });
    },
  };
}

export default defineConfig({
  appType: "spa",
  plugins: [precacheManifest()],
  server: { host: "127.0.0.1", port: 5173, strictPort: false, open: true },
});
