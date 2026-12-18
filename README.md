# Centro de gestión personal

Aplicación web personal para organizar actividades, compromisos y proyectos.

## Arquitectura

- `index.html`: punto de entrada. Descarga y descomprime el paquete principal.
- `app.gz.b64`: paquete comprimido de la aplicación principal.
- `enhancements.js`: cargador secuencial de módulos auxiliares.
- `enhancements-data.gz.b64`: catálogo y lógica auxiliar compartida.
- `startup-alerts.js`, `dashboard-redesign.js`, `activity-location.js`, `task-tools.js`, `subtasks.js`, `workflow-stage2.js`, `recurrence-reminders.js`, `productivity.js`, `completion-check.js` y `mobile-nav.js`: funcionalidades complementarias.
- `mobile.css`: estilos adaptables.

## Persistencia y sincronización

Los datos de trabajo no se guardan en el repositorio de GitHub.

- Supabase almacena el espacio de trabajo del usuario en `public.user_workspace`, en la columna JSONB `data`.
- El navegador mantiene una copia local en `localStorage` para la continuidad del trabajo.
- GitHub almacena únicamente el código y los archivos necesarios para publicar la aplicación.

La sincronización se realiza con la sesión autenticada y las políticas RLS de Supabase. El indicador de cuenta permite comprobar el estado de sincronización.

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
