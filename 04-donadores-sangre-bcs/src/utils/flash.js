// Mensaje "flash": se guarda antes de navegar y lo muestra la vista destino
// una sola vez (p. ej. "Cambios guardados" al volver a Inicio).
const KEY = "dona-bcs:flash";

export function setFlash(message) {
  try {
    sessionStorage.setItem(KEY, message);
  } catch {
    /* sin almacenamiento: no se muestra el mensaje */
  }
}

export function takeFlash() {
  try {
    const message = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    return message;
  } catch {
    return null;
  }
}
