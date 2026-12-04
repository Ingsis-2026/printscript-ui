# Tests de punta a punta contra un entorno desplegado

`cypress/e2e` prueba la UI sola, con `/api` stubbeado. Estos no stubbean nada: corren contra dev (o prod), con el
login de verdad de Auth0, y cada acción pasa por nginx, snippet-service, permission-service, language-service,
asset-service y Redis. Cada spec crea sus propios snippets (con nombre `cy-<spec>-…`) y los borra al terminar.

## Antes de correrlos

1. En Auth0 (tenant de desarrollo) → User Management → Users → Create User, con la conexión
   `Username-Password-Authentication`, dos usuarios: uno que crea los snippets y otro con quien se comparten.
2. Entrar una vez a mano con cada uno en la UI de dev, para aceptar el consentimiento si Auth0 lo pide.
3. Copiar `cypress.env.example.json` a `cypress.env.json` (no se commitea) y poner los dos usuarios.

## Correr

```bash
npm run test:e2e:real                                   # contra dev, deja un video por spec en cypress/videos
CYPRESS_BASE_URL=https://snippetsearcher-ingsis2026.duckdns.org npm run test:e2e:real   # contra prod
npm run cypress:real                                    # en la ventana de Cypress, para verlos correr
```
