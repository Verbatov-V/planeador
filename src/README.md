# Fuente de la aplicación

Este directorio contiene la fuente legible del documento principal que se publica mediante `app.gz.b64`.

- `app.html`: documento HTML completo extraído del paquete vigente.
- El paquete comprimido de la raíz es un artefacto generado; no debe editarse manualmente.

Para reconstruirlo desde la raíz del repositorio:

```bash
node scripts/build-app.mjs
```

La generación no accede a Supabase ni modifica datos de usuario. Solo reconstruye el archivo de publicación a partir de esta fuente.
