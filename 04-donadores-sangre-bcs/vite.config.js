import { defineConfig } from "vite";

// appType "spa" (valor por defecto) hace que el servidor de desarrollo
// devuelva index.html en rutas como /registrar-paciente, así el router
// con History API funciona también al recargar.
export default defineConfig({
  appType: "spa",
  server: {
    // En Windows "localhost" puede resolverse solo a IPv6 (::1) y el
    // navegador no conecta por IPv4. Fijamos 127.0.0.1 para que ambas
    // direcciones (localhost y 127.0.0.1) funcionen.
    host: "127.0.0.1",
    port: 5173,
    strictPort: false, // si 5173 está ocupado, usa el siguiente libre
    open: true,
  },
});
