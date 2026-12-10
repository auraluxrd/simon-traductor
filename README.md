# Simón Traductor de Voz Español – Inglés

PWA (se instala en Android como app, con tu logo). Voz → texto (Web Speech API de Chrome), traducción por internet (Google → MyMemory como respaldo; no usa el traductor del teléfono) y texto → voz.

## Publicar en GitHub Pages
1. Crea un repositorio nuevo en GitHub (ej. `simon-traductor`).
2. Sube TODO el contenido de esta carpeta a la raíz (incluido `.nojekyll`).
3. Settings → Pages → Source: *Deploy from a branch* → `main` / `/ (root)` → Save.
4. Abre `https://TU-USUARIO.github.io/simon-traductor/` en **Chrome Android**, acepta el micrófono.

## Instalar en el teléfono
Chrome → menú ⋮ → **Instalar aplicación**. Chrome crea una app real (WebAPK) con tu logo.

## Generar un .apk descargable (opcional)
Con la URL de Pages ya publicada, entra a https://www.pwabuilder.com, pega la URL → *Package for stores* → Android → descarga el APK/AAB (usa Chrome por dentro, por lo que el micrófono funciona).

## Notas
- Necesita internet (reconocimiento y traducción).
- Solo Chrome/Edge basados en Chromium reconocen voz; Firefox no.
