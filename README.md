# Centro de gestión personal

Aplicación web estática para organizar actividades, compromisos y proyectos.

## Archivos

- `index.html`: punto de entrada del sitio.
- `app.gz.b64`: paquete comprimido de la aplicación. El punto de entrada lo descomprime en el navegador.

## Publicación con GitHub Pages

El repositorio se mantiene privado. Para publicar con GitHub Pages desde un repositorio privado se requiere un plan GitHub Pro, Team o Enterprise. En GitHub Free, Pages requiere un repositorio público. Los sitios de Pages son accesibles en internet aunque el repositorio de origen sea privado.

Cuando se autorice la publicación:
1. Abrir **Settings → Pages**.
2. En **Build and deployment**, elegir **Deploy from a branch**.
3. Seleccionar la rama **main** y la carpeta **/(root)**.
4. Guardar y esperar a que finalice la publicación.

## Persistencia de datos

Esta versión conserva sus actividades en `localStorage` del navegador. Los datos no se sincronizan entre dispositivos ni se guardan en GitHub. Para sincronización multidispositivo real hace falta conectar un servicio de base de datos y autenticación, por ejemplo Supabase.

No se deben almacenar contraseñas, datos personales sensibles ni información confidencial en el repositorio o en el sitio público.
