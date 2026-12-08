# Sprites externos para Juicios (opcional)

Puedes poner aquí tus propios sprites PNG/GIF/WebP; si no hay ninguno, la web usa los sprites SVG propios. **Esta carpeta está en `.gitignore` (salvo este archivo): tus imágenes no se suben al repositorio público.** No incluyas material con derechos de autor en un repositorio público.

## Convención

`img/juicios/<clave>/<pose>.<png|gif|webp>`

Poses: `idle` (obligatoria), `talk`, `slam`, `sweat`, `shock`. Las que falten usan `idle`. Sin `idle` el personaje se ignora (usa el SVG). La extensión se prueba en orden **webp, gif, png**. Imágenes con fondo transparente, todas con el mismo tamaño y la misma base de pies. Cada sprite se muestra en una caja **4:3** con `object-fit: cover`, apoyado abajo (`object-position: 50% 100%`) y `image-rendering: auto` (suavizado, no pixelado).

Poses ignoradas a propósito (lista `BAD` de `js/juicios-art.js`, mal recortadas o sin transparencia; usan `idle`): `judge/slam`, `edgeworth/slam`, `larry/shock`, `phoenix/slam`. El recuadro de cada pose (y el centro del cuerpo `cx`, para que un brazo extendido no la descentre) sale de `scripts/build_juicios_sprite_box.py` -> `data/juicios-sprite-box.json`; vuelve a ejecutarlo si cambias sprites.

Poses que faltan hoy (usan `idle`): `mia/talk`, `franziska/sweat`, `apollo/slam`, `klavier/shock`, `vonkarma/shock`, `ema/talk`, `judge/sweat`, `judge/shock`, `edgeworth/shock`, `winston/talk`, `winston/sweat`.

## Descarga automática

`img/juicios/descargar-consola.js`: pégalo en la consola del navegador con una pestaña abierta en aceattorney.fandom.com; te pide elegir la carpeta `img/juicios` y baja los sprites en ella. Todo queda solo en local (la carpeta está en `.gitignore`).

Fondos opcionales (solo png):

- `img/juicios/bg/court.png`: sala completa en 4:3; sustituye al fondo dibujado (la pared, los estandartes y el escudo se ocultan).
- `img/juicios/bg/gate.png`: imagen que se muestra al abrir la pestaña en lugar de las puertas.

## Claves y nombres exactos

- `phoenix`: `img/juicios/phoenix/idle.png`, `talk.png`, `slam.png`, `sweat.png`, `shock.png`
- `maya`: `img/juicios/maya/idle.png`, `talk.png`, `slam.png`, `sweat.png`, `shock.png`
- `edgeworth`: `img/juicios/edgeworth/idle.png`, `talk.png`, `slam.png`, `sweat.png`, `shock.png`
- `mia`: `img/juicios/mia/idle.png`, `talk.png`, `slam.png`, `sweat.png`, `shock.png`
- `franziska`: `img/juicios/franziska/idle.png`, `talk.png`, `slam.png`, `sweat.png`, `shock.png`
- `larry`: `img/juicios/larry/idle.png`, `talk.png`, `slam.png`, `sweat.png`, `shock.png`
- `godot`: `img/juicios/godot/idle.png`, `talk.png`, `slam.png`, `sweat.png`, `shock.png`
- `judge`: `img/juicios/judge/idle.png`, `talk.png`, `slam.png`, `sweat.png`, `shock.png`
- `pearl`: `img/juicios/pearl/idle.png`, `talk.png`, `slam.png`, `sweat.png`, `shock.png`
- `gumshoe`: `img/juicios/gumshoe/idle.png`, `talk.png`, `slam.png`, `sweat.png`, `shock.png`
- `athena`: `img/juicios/athena/idle.png`, `talk.png`, `slam.png`, `sweat.png`, `shock.png`
- `apollo`: `img/juicios/apollo/idle.png`, `talk.png`, `slam.png`, `sweat.png`, `shock.png`
- `trucy`: `img/juicios/trucy/idle.png`, `talk.png`, `slam.png`, `sweat.png`, `shock.png`
- `klavier`: `img/juicios/klavier/idle.png`, `talk.png`, `slam.png`, `sweat.png`, `shock.png`
- `vonkarma`: `img/juicios/vonkarma/idle.png`, `talk.png`, `slam.png`, `sweat.png`, `shock.png`
- `ema`: `img/juicios/ema/idle.png`, `talk.png`, `slam.png`, `sweat.png`, `shock.png`
- `kay`: `img/juicios/kay/idle.png`, `talk.png`, `slam.png`, `sweat.png`, `shock.png`
- `iris`: `img/juicios/iris/idle.png`, `talk.png`, `slam.png`, `sweat.png`, `shock.png`
- `winston`: `img/juicios/winston/idle.png`, `talk.png`, `slam.png`, `sweat.png`, `shock.png`
- `lotta`: `img/juicios/lotta/idle.png`, `talk.png`, `slam.png`, `sweat.png`, `shock.png`

Tras copiar los archivos, recarga con Ctrl+F5. Los 404 de archivos que no existen aparecen en la pestaña Red del navegador; es normal.
