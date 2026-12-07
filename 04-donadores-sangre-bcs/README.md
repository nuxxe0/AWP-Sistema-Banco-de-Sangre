# Dona BCS

Red de donadores de sangre de Baja California Sur. PWA con Vanilla JavaScript (módulos ES6), HTML5 y CSS3 modular, sobre Vite.
Proyecto académico UABCS · DASC.

## Ejecutar

```bash
npm install
npm run dev      # servidor de desarrollo en http://localhost:5173
npm run build    # compilación de producción en dist/
npm run preview  # sirve dist/ para probar la compilación
```

Copia `.env.example` a `.env` y define `VITE_API_URL` para usar la API REST. Si la dejas vacía, la app usa `public/data/solicitudes.json` y guarda una copia en `localStorage`.

## Estructura

```
index.html                 App Shell (header, #app-content, footer)
public/data/solicitudes.json   Datos semilla relacionales (municipios, hospitales, pacientes, solicitudes)
public/data/publicaciones.json Datos semilla de campañas y artículos
src/main.js                Entrada: estilos globales, shell y rutas
src/router/router.js       Router SPA con History API
src/components/            AppShell, HeaderAlertas, tarjetas, modales e icons
src/services/              apiClient (VITE_API_URL), servicios REST, localDb (respaldo), alertas, roleService
src/views/                 Una vista por ruta
src/styles/                variables, shell, main, header-alertas y views/ (un CSS por vista)
```

## Módulos

| Ruta | Módulo | Estado |
|---|---|---|
| `/` | Inicio: solicitudes verificadas y revisión del Supervisor | ✅ Funcional |
| `/registrar-paciente` | Registrar solicitud de paciente | ✅ Funcional |
| `/informacion-campanas` | Información y Campañas de Donación | ✅ Funcional |

El botón **Usuario / Supervisor** del header alterna el rol.

### Alertas del header

- **Mi sangre**: el donador elige su tipo de sangre (y, opcional, su municipio). Se guarda anónimamente en `localStorage` y se pide permiso de notificaciones.
- **Campana**: muestra las alertas con un contador de no leídas. Se genera una alerta (y una notificación nativa si hay permiso) cuando el Supervisor verifica una solicitud compatible con ese tipo de sangre o publica una campaña nueva.
- Sin backend, las alertas llegan solo al mismo navegador. Con API, el siguiente paso sería Web Push desde el servidor.
