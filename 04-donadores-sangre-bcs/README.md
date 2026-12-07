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
src/main.js                Entrada: estilos globales, shell y rutas
src/router/router.js       Router SPA con History API (rutas por rol)
src/components/            AppShell, SolicitudCard, ModuloEnDesarrollo, icons
src/services/              apiClient (VITE_API_URL), solicitudesService (REST), localDb (respaldo), roleService
src/views/                 Una vista por ruta
src/styles/                variables, shell, main y views/ (un CSS por vista)
```

## Estado de los módulos

| Ruta | Módulo | Estado |
|---|---|---|
| `/` | Inicio: alertas urgentes | ✅ Funcional |
| `/registrar-paciente` | Registrar paciente | 🚧 En desarrollo |
| `/quiero-ser-donador` | Quiero ser Donador (rol Usuario) | 🚧 En desarrollo |
| `/informacion-campanas` | Información y Campañas (rol Supervisor) | 🚧 En desarrollo |

El botón **Usuario / Supervisor** del header alterna el rol. En modo Supervisor aparecen los KPIs y los botones de las tarjetas.
