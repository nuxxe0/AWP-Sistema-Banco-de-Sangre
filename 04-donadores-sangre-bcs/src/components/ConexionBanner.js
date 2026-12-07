// Aviso discreto bajo el header cuando el navegador pierde la conexión:
// "Modo sin conexión · Mostrando datos guardados localmente".
// Desaparece solo al recuperar internet (eventos online / offline).
export function mountConexionBanner() {
  const banner = document.querySelector("[data-offline-banner]");
  if (!banner) return;
  const actualizar = () => {
    const sinConexion = navigator.onLine === false;
    banner.hidden = !sinConexion;
    document.documentElement.classList.toggle("is-offline", sinConexion);
  };
  window.addEventListener("online", actualizar);
  window.addEventListener("offline", actualizar);
  actualizar();
}
