# Fuente editable

El documento de publicación se mantiene separado en archivos legibles:

- `index.html`: estructura HTML; incluye marcadores para los bloques embebidos.
- `styles.css`: estilos originales del documento.
- `app.js`: JavaScript principal original de la aplicación.

Para regenerar el artefacto que consume GitHub Pages, desde la raíz del repositorio ejecutar:

```bash
node scripts/build-app.mjs
```

Se requiere Node.js 18 o superior. El script no necesita dependencias externas. Ensambla los bloques en sus posiciones originales, genera GZIP determinista y valida el resultado con `gunzipSync` antes de escribir `app.gz.b64`.

Los archivos fuente son el lugar para hacer cambios; `app.gz.b64` es un artefacto generado. El despliegue sigue usando el mismo cargador y la misma ruta, por lo que esta separación no modifica la autenticación ni la persistencia de Supabase.
