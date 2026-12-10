# D'Elycattessen — Prototipo de Alta Fidelidad (Web)

Prototipo funcional de navegación (sin backend, sin persistencia real) construido para
la sección **1.1.5 — Prototipo de alta fidelidad** del Capstone. Implementa la
**Alternativa 2** de arquitectura definida en el documento (MVC: Django + **React.js** +
Flutter + PostgreSQL), cubriendo únicamente los módulos web.

## Alcance de este prototipo (frontend)

Incluye los módulos cuya interfaz está definida como **web/React.js** en el documento:

| Caso de uso del documento | Pantallas del prototipo |
|---|---|
| Procesar Venta en Punto de Servicio (RF-02, RF-04, RF-06) | `Identificación` → `Venta` → `Confirmación` |
| Administrar Catálogo e Inventario (RF-05) | `Catálogo e Inventario` (CRUD + Mermas) |
| Administrar Catálogo e Inventario (RF-05) | `Menú y Promociones` |
| Generar Analítica de Ventas (RF-07) | `Dashboard` |
| Trazabilidad de consumo docente (RF-06/RF-07) | `Consumo Docentes` |

**Fuera de alcance de este prototipo** (porque pertenecen al módulo móvil/Flutter según
la arquitectura seleccionada): Gestionar Billetera Digital y Configurar Controles
Parentales y Alérgenos desde la app del padre de familia. El prototipo web solo *consume*
esos datos (ya configurados) durante la venta — no permite configurarlos.

## Cómo ejecutarlo

```bash
npm install
npm run dev
npm test            # tests (Vitest); npm run test:coverage agrega cobertura
```

Abre la URL que indica la terminal (por defecto `http://localhost:5173`). En el login,
elige el perfil **Administrador** o **Personal Operativo** para entrar a cada módulo.

## Pipeline CI/CD

El pipeline vive en `.github/workflows/ci-cd.yml` y se ve por etapas en la pestaña Actions:

```
1 · Lint ───────────┐
                    ├─► 4 · Build ─► 5 · Deploy a GitHub Pages (solo push a main)
2 · Tests ──────────┘
3 · Auditoría (informativa, no bloquea)
```

- Corre en cada push o pull request hacia `main` y `develop` (no si solo cambian `.md`) y **cada noche a las 07:00 UTC** (sin despliegue), para detectar dependencias vulnerables o tests rotos aunque nadie haga push.
- **1 · Lint:** `npm run lint`. **2 · Tests:** `npm run test:coverage` (Vitest + Testing Library); falla si la cobertura baja de los umbrales de `vite.config.js`, escribe el porcentaje de líneas cubiertas en el resumen del job y sube `coverage/lcov.info` como artefacto (3 días). **3 · Auditoría:** `npm audit` de producción; informa en el resumen sin bloquear.
- **4 · Build:** espera a Lint y Tests; ejecuta `npm run build` y guarda `dist/` como artefacto (3 días; la corrida nocturna no lo guarda).
- **5 · Deploy:** publica `dist/` en GitHub Pages solo en un push a `main` (nunca en pull requests ni en la corrida nocturna). Hay que activar Pages una vez en *Settings > Pages > Source: GitHub Actions*; para exigir aprobación manual, *Settings > Environments > github-pages > Required reviewers*.
- La URL del backend se toma de la variable del repositorio `STAGING_API_URL` (*Settings > Secrets and variables > Actions > Variables*) y debe ser **HTTPS**. El backend debe incluir `https://<usuario>.github.io` en `CORS_ALLOWED_ORIGINS`.
- En local nada cambia: `VITE_BASE` solo lo define el CI (en local la app se sirve desde `/`).

## Stack

- React 19 + Vite
- React Router (navegación entre pantallas)
- Tailwind CSS v4 (tema con la paleta de marca en `src/index.css`)
- Recharts (gráficos del dashboard)
- lucide-react (iconografía)

Todos los datos (`src/data/mockData.js`) son simulados. Las acciones de "Guardar",
"Publicar", "Exportar", etc. modifican únicamente el estado en memoria del navegador
(`useState`/Context) para demostrar el flujo: no hay API ni base de datos real.

## Estructura

```
src/
├── data/mockData.js          → productos, menús, promociones, ventas, usuarios POS
├── context/PosContext.jsx    → estado compartido de la sesión de venta (carrito, validaciones)
├── components/
│   ├── ui/                   → Button, Badge, Card, Modal, StatCard, Field
│   ├── admin/                → Sidebar, Topbar del backoffice
│   └── pos/                  → Topbar con indicador de pasos del POS
├── layouts/
│   ├── AdminLayout.jsx
│   └── PosLayout.jsx
└── pages/
    ├── Login.jsx
    ├── admin/
    │   ├── Dashboard.jsx        (RF-07)
    │   ├── Productos.jsx        (RF-05 — catálogo + mermas)
    │   ├── Menu.jsx             (RF-05 — menú semanal + promociones)
    │   └── ReporteDocentes.jsx  (RF-06/07)
    └── pos/
        ├── Identificacion.jsx   (RF-06)
        ├── Venta.jsx            (RF-02, RF-04)
        └── Confirmacion.jsx     (cobro / entrega de preorden)
```

## Reglas de negocio simuladas en el flujo de venta

- **Bloqueo por alérgenos (RF-02):** si un producto del carrito comparte un alérgeno
  con el perfil identificado, se marca visualmente y se bloquea el botón de cobro.
- **Control parental (RF-04):** si el total proyectado supera el límite diario
  configurado, se bloquea el cobro con una alerta.
- **Modalidad docente (RF-06):** los docentes no usan saldo/efectivo; el consumo se
  registra automáticamente como crédito a consolidar en `Consumo Docentes`.
- **Preorden (RF-01/RF-06):** si el usuario identificado tiene un pedido prepagado
  pendiente, el flujo ofrece una pantalla de entrega en vez de cobro.
