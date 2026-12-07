import "../styles/views/supervisor-login.css";
import { login, haySesion } from "../services/authService.js";
import { isApiEnabled } from "../services/apiClient.js";
import { go } from "../router/router.js";

// Vista · Acceso de Supervisor (/#/supervisor o /supervisor)
// Pantalla limpia de inicio de sesión. Valida contra POST /api/auth/login;
// con sesión iniciada lleva directo a Inicio en modo supervisor.

export default function SupervisorLoginView() {
  const sinServidor = !isApiEnabled();
  return `
    <section class="login" aria-labelledby="login-titulo">
      <form class="login__card" id="login-form" novalidate>
        <span class="login__icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>
        </span>
        <h1 class="login__title" id="login-titulo" tabindex="-1">Acceso de supervisor</h1>
        <p class="login__subtitle">Solo personal autorizado del banco de sangre.</p>

        <label class="login__field">
          <span>Usuario</span>
          <input type="text" name="usuario" autocomplete="username" autocapitalize="none" spellcheck="false" required ${sinServidor ? "disabled" : ""} />
        </label>
        <label class="login__field">
          <span>Contraseña o PIN</span>
          <input type="password" name="password" autocomplete="current-password" required ${sinServidor ? "disabled" : ""} />
        </label>

        <p class="login__error" id="login-error" role="alert" ${sinServidor ? "" : "hidden"}>
          ${sinServidor ? "El acceso de supervisor necesita conexión con el servidor de Dona BCS." : ""}
        </p>

        <button type="submit" class="btn btn--primary login__submit" ${sinServidor ? "disabled" : ""}>Iniciar sesión</button>
        <a class="login__back" href="/" data-link>Volver al inicio</a>
      </form>
    </section>`;
}

export function afterRender(root) {
  // Ya hay sesión: directo al panel de supervisor
  if (haySesion()) {
    go("/", { replace: true });
    return;
  }

  const form = root.querySelector("#login-form");
  const error = root.querySelector("#login-error");
  const boton = form.querySelector("[type='submit']");
  form.querySelector("[name='usuario']")?.focus();

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const datos = new FormData(form);
    const usuario = String(datos.get("usuario") ?? "").trim();
    const password = String(datos.get("password") ?? "");
    if (!usuario || !password) {
      error.textContent = "Escribe tu usuario y tu contraseña o PIN.";
      error.hidden = false;
      return;
    }

    boton.disabled = true;
    boton.textContent = "Verificando…";
    error.hidden = true;
    try {
      await login(usuario, password);
      go("/", { replace: true }); // Inicio en modo supervisor
    } catch (e) {
      error.textContent =
        e.status === 0 ? "No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo." : e.message;
      error.hidden = false;
      form.querySelector("[name='password']").value = "";
      form.querySelector("[name='password']").focus();
      boton.disabled = false;
      boton.textContent = "Iniciar sesión";
    }
  });
}
