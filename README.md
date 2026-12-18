# Centro de gestión personal

Aplicación web personal para organizar actividades, compromisos y proyectos.

## Arquitectura

- `index.html`: punto de entrada. Descarga y descomprime el paquete principal.
- `app.gz.b64`: paquete comprimido de la aplicación principal.
- `enhancements.js`: cargador secuencial de módulos auxiliares.
- `app-core.js`: registro central de extensiones para persistencia, renderizado, formularios y tarjetas.
- `enhancements-data.gz.b64`: catálogo y lógica auxiliar compartida.
- `startup-alerts.js`, `dashboard-redesign.js`, `activity-location.js`, `task-tools.js`, `subtasks.js`, `workflow-stage2.js`, `recurrence-reminders.js`, `productivity.js`, `completion-check.js` y `mobile-nav.js`: funcionalidades complementarias.
- `mobile.css`: estilos adaptables.

## Fuente editable y artefacto de publicación

- La fuente legible del documento principal está separada en `src/index.html`, `src/styles.css` y `src/app.js`.
- `app.gz.b64` es un artefacto generado; no editarlo manualmente.
- Para reconstruirlo desde la raíz del repositorio, ejecutar `node scripts/build-app.mjs` (Node.js, sin dependencias externas).
- El script ensambla los bloques en sus posiciones originales y valida la integridad del GZIP antes de escribir el artefacto.
- La extracción inicial conserva el documento original; no cambia el cargador, los módulos ni la conexión con Supabase.


## Módulos JavaScript del núcleo

El JavaScript principal se mantiene en fragmentos de fuente dentro de `src/modules/`. El generador los concatena, en el orden indicado en `scripts/build-app.mjs`, dentro de un único script clásico. Esto conserva el ámbito global que utilizan los manejadores HTML, las funciones compartidas y las extensiones de `AppCore`.

Orden actual:

1. `01-state-persistence.js`: estado, almacenamiento local y sincronización.
2. `02-authentication.js`: inicio de sesión, sesión y carga del espacio de trabajo.
3. `03-domain-and-views.js`: utilidades de dominio, tarjetas y renderizado de vistas.
4. `04-activities-and-projects.js`: formularios, navegación y operaciones de actividades/proyectos.
5. `05-backup-export-startup.js`: exportación, importación, informes y arranque.

Editar los fragmentos fuente y ejecutar `node scripts/build-app.mjs` para regenerar el paquete. No cargar estos fragmentos individualmente desde el navegador.

## Validación automática

Antes de integrar cambios, se pueden ejecutar las comprobaciones locales:

```bash
node scripts/check-app.mjs
node scripts/build-app.mjs
git diff --exit-code -- app.gz.b64
```

`check-app.mjs` valida la sintaxis de los módulos fuente, el ensamblado del JavaScript principal y los contratos esenciales de `AppCore` (prioridad, aislamiento de errores y bloqueo ante fallos de `beforePersist`). GitHub Actions ejecuta estas mismas comprobaciones en cada pull request y en cada actualización de `main`, y verifica que el paquete publicado pueda reproducirse sin diferencias.

## Pruebas funcionales

La suite funcional se ejecuta con:

```bash
node scripts/test-functional.mjs
```

Usa entornos aislados con almacenamiento local, DOM y Supabase simulados. Comprueba persistencia y sincronización, fallos de renderizado y de red, generación de tareas recurrentes y reglas de dependencias. No accede a los datos reales del usuario ni necesita credenciales.

## Persistencia y sincronización

Los datos de trabajo no se guardan en el repositorio de GitHub.

- Supabase almacena el espacio de trabajo del usuario en `public.user_workspace`, en la columna JSONB `data`.
- El navegador mantiene una copia local en `localStorage` para la continuidad del trabajo.
- GitHub almacena únicamente el código y los archivos necesarios para publicar la aplicación.

La sincronización se realiza con la sesión autenticada y las políticas RLS de Supabase. El indicador de cuenta permite comprobar el estado de sincronización.

## Núcleo de extensiones

Los módulos no deben reemplazar las funciones compartidas (`persist`, `renderAll`, `taskCard` u `openTask`). Deben registrar sus comportamientos en `window.AppCore` mediante prioridades explícitas:

- `beforePersist`: validaciones y transformaciones que deben ocurrir antes de construir el snapshot local y de nube.
- `afterPersist`: tareas posteriores al ciclo de guardado.
- `beforeRender` / `afterRender`: preparación y actualización de vistas.
- `afterOpenTask`: extensión del formulario una vez cargado el registro.
- `taskCard`: decoradores que reciben el HTML base y devuelven la tarjeta extendida.

El orden se determina por prioridad ascendente. El cargador debe ejecutar `app-core.js` antes de los módulos que registran extensiones. Los errores de presentación se aíslan para que no detengan otras vistas; si falla una validación `beforePersist`, el guardado se cancela y el error se registra para evitar persistir un estado inválido.

## Respaldo y recuperación

La aplicación incluye exportación e importación de respaldos JSON. Antes de cambios estructurales se debe descargar un respaldo y conservar una referencia del código anterior.

## Publicación

El sitio se publica desde la rama `main` mediante GitHub Pages. El archivo `index.html` carga el paquete principal y después ejecuta los módulos auxiliares en el orden definido en `enhancements.js`.

## Reglas de mantenimiento

1. No guardar datos personales de trabajo en el repositorio.
2. No modificar el esquema ni las políticas de Supabase sin una migración revisada.
3. Mantener el guardado de datos independiente del renderizado de vistas.
4. Probar recurrencias, dependencias, recordatorios, respaldos y sincronización después de cambios transversales.
5. Actualizar este documento cuando cambie la estructura o el procedimiento de publicación.
