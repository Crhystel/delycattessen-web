# Cómo repetir las pruebas de la web

Desde la carpeta del proyecto (Node 22):

```powershell
npm ci
npm run lint
npm test
npm run test:coverage
npm run build
```

- `npm test` corre la suite una vez (Vitest + Testing Library + jsdom).
- `npm run test:coverage` además genera `coverage/lcov.info` y el resumen por archivo. El umbral mínimo está en `vite.config.js` (bloque `test.coverage.thresholds`); si la cobertura baja de él, el comando falla.
- Las pruebas viven junto al archivo que prueban (`X.test.js` o `X.test.jsx`) y los nombres de los casos están en inglés.

## Qué cubre

| Área | Archivos de prueba |
|---|---|
| Cliente HTTP y sesión: Bearer, un solo refresco compartido ante 401, un único reenvío, `SESSION_EXPIRED`, sin reintentos en 5xx o red | `src/services/apiClient.test.js`, `src/lib/tokenStore.test.js`, `src/lib/idleSession.test.js` |
| Autenticación y roles: login de administrador, rechazo de otros roles, cierre por inactividad, rutas protegidas | `src/context/AuthContext.test.jsx`, `src/features/auth/**` |
| Catálogo e inventario (RF-05) | `src/features/catalog/**`, `src/features/menu/**` |
| Analítica de ventas (RF-07) y reportes de crédito docente | `src/features/dashboard/**`, `src/features/reports/**` |
| Usuarios del personal | `src/features/users/**` |
| Regresión de correcciones (el hash del commit está en el nombre o en un comentario del caso) | `f5104de`, `42a0ce2`, `a550892`, `1329035`, `d8f5549`, `437d30a`, `11e92cc` |

## CI

`.github/workflows/ci-cd.yml`: en cada pull request y push corren Lint y Tests (con cobertura, resumen en la corrida y artefacto `coverage-lcov` durante 3 días); el Build espera a ambos. También corre cada noche a las 07:00 UTC (sin publicar). El despliegue a GitHub Pages solo se ejecuta en push a `main`.

## Límites conocidos

- No se prueban de forma automática las pantallas grandes (menú mensual, gestión de usuarios) ni los modales; la cobertura de líneas ronda el 52 %.
- No hay pruebas de extremo a extremo contra un backend real ni en navegador.
- La web no muestra fotos de estudiantes; las fotos de menores (cifradas en el servidor) solo las consume la app móvil.
