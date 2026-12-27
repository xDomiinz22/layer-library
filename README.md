# Layer Library

Biblioteca **local** para archivos de impresión 3D (STL, 3MF, …): miniaturas reales,
búsqueda instantánea, detección de duplicados y cola de impresión. Inspirada en
[LayerMate](https://www.layermate.app/). Nada sale de tu equipo.

## Capturas

La biblioteca, con el panel de detalle abierto. El tiempo estimado, los gramos y los
colores de filamento salen del propio 3MF, sumando todos los platos.

![La rejilla con el panel de detalle abierto](docs/capturas/biblioteca.png)

El visor 3D abre STL, OBJ y 3MF sin salir de la app, sobre una cama con cuadros de 10 mm.

![Visor 3D](docs/capturas/visor.png)

La cola reparte los trabajos por impresora y suma tiempo y filamento de cada una. Se
ordena y se reasigna arrastrando.

![Cola de impresión con una columna por impresora](docs/capturas/cola.png)

Los duplicados se agrupan por huella sha256, así que caza la misma pieza aunque esté
con otro nombre o en otra biblioteca. Eliges qué copia conservar, una a una o con una
regla para todas, y el resto se va a la papelera del sistema.

![Duplicados agrupados por huella](docs/capturas/duplicados.png)

> Las capturas están hechas con archivos de prueba.

## Manejo

- **Tema claro, oscuro o el del sistema**, desde el botón de la barra superior.
- **Rejilla o lista**, con tamaño de miniatura ajustable. En la lista se ordena pulsando
  las cabeceras.
- **Favoritos y notas** en cada modelo. El buscador también mira en las notas.
- **Selección múltiple** para añadir a la cola, a una colección o mover a la papelera
  varios modelos de golpe.
- **Clic derecho** sobre un modelo o una biblioteca para ver sus acciones.
- **Arrastra una carpeta** a la ventana para añadirla como biblioteca.

| Tecla | Acción |
|---|---|
| `/` | Buscar |
| `Ctrl` + `1`…`5` | Cambiar de sección |
| Flechas | Recorrer los modelos |
| `Intro` / `Espacio` | Abrir en el laminador / ver en 3D |
| `F` / `Q` / `C` | Favorito / a la cola / a una colección |
| `Supr` | Mover a la papelera |
| `Ctrl` + clic, `Mayús` + clic, `Ctrl` + `A` | Seleccionar varios |
| `?` | Ver todos los atajos |

## Stack

- **Electron 38** + `electron-vite`
- **React 19** + TypeScript (renderer)
- **`node:sqlite`** con FTS5 (índice y búsqueda) — sin módulos nativos que compilar
- **chokidar** (escaneo incremental + watch)
- **three** (miniaturas en ventana oculta y visor 3D)

## Flujo de uso

Un archivo entra al añadir una carpeta, el pipeline lo indexa solo, y desde la
biblioteca buscable se organiza en duplicados, cola de impresión o colecciones —
con un relaminado bajo demanda si a alguno le faltan tiempo o gramos.

![Flujo de uso de Layer Library](docs/flow.svg)

## Cómo funciona

Indexar es una cadena de cuatro etapas que se encadenan solas: cada una llama a la
siguiente en su última línea, sin orquestador. Todas son idempotentes y se
auto-deduplican, así que da igual cuántas veces se disparen.

![Pipeline de indexado](docs/pipeline.svg)

Dos atajos que no se ven en el diagrama:

- **El thumbnailer aprovecha el buffer.** Cuando abre un 3MF para sacar la
  miniatura, extrae de paso el tiempo y los gramos; así `metadata.ts` solo tiene
  que ocuparse del backfill de lo que ya estaba indexado.
- **El relaminado no está en la cadena.** Es una rama bajo demanda: sale del botón
  del panel de detalle y va a `slicer.ts`, que lanza el CLI de Bambu Studio en una
  cola de uno en uno. No es automático porque cuesta un par de minutos por archivo.

## Instalación

**Windows 10 y 11** (`x64`) — descarga el instalador de la [última
release](https://github.com/xDomiinz22/layer-library/releases/latest) y ejecútalo.
Al final del asistente hay una casilla **"Crear acceso directo en el
escritorio"**, marcada por defecto — el acceso directo en el menú inicio se
crea siempre, el del escritorio ahora es opcional.

Se instala **para tu usuario** en `%LOCALAPPDATA%\Programs\Layer Library`, sin
pedir permisos de administrador y sin preguntar por la carpeta. Es a propósito:
es lo que permite que la auto-actualización no tenga que pedir UAC cada vez.

**Linux** — mismo enlace de arriba, `.AppImage`: dale permiso de ejecución
(`chmod +x`) y ábrelo, no hace falta instalar nada más.

Al abrirlo en Windows, muestra una pantalla azul **"Windows protegió tu PC"**
— es normal, pasa con cualquier instalador nuevo sin firma digital (no es un
antivirus detectando nada malo, solo que Windows todavía no "conoce" este
programa). Para continuar: pulsa **Más información** (el enlace pequeño
arriba, no el botón grande de abajo) y luego **Ejecutar de todas formas**.
Solo hace falta la primera vez que se instala en cada equipo.

A partir de ahí la app **se actualiza sola**: comprueba las releases de GitHub al
arrancar (y cada 6 h), descarga la nueva versión en segundo plano y muestra en el
pie de la barra lateral un botón para reiniciar e instalarla. Si no reinicias, se
instala al cerrar la app.

## Desarrollo

```bash
npm install
npm run dev          # app con HMR
npm run dist         # instalador local -> dist/Layer Library-<v>-setup.exe
```

Sin dependencias nativas: no hace falta toolchain de C++.

## Publicar una versión nueva

1. Sube el número en `package.json` (`version`).
2. Publica:

   ```bash
   GH_TOKEN=$(gh auth token) npm run release
   ```

   Compila y sube a GitHub una release con el `.exe`, su `.blockmap` y el
   `latest.yml` que el auto-updater necesita. Revisa/edita las notas de la
   release en GitHub después.

## Formatos

| Formato | Indexado | Miniatura |
|---|---|---|
| STL, OBJ | ✅ | render Three.js |
| 3MF | ✅ | PNG embebida del slicer (si no, render) |
| GCODE | ✅ | PNG embebida del slicer |
| STEP / STP | ✅ | — (sin kernel CAD) |

## Estructura

Las tres capas de Electron. Todo lo que toca disco vive en el principal; el
renderer solo pinta, y `preload` es la única puerta entre ambos. Las llamadas van
hacia la derecha y los eventos (`library:changed`, `scan:progress`) vuelven, que es
lo que hace que las miniaturas aparezcan solas sin refrescar nada.

![Arquitectura por capas](docs/architecture.svg)

```
src/
  main/      proceso principal: ventana, DB, IPC, escaneo (Node)
  preload/   puente contextIsolation -> window.api
  renderer/  UI React
  shared/    tipos compartidos main <-> renderer
```

## Roadmap

- [x] **Fase 0** — Scaffold, ventana, DB, alta/baja de carpetas raíz (locales, externas, red)
- [x] **Fase 1** — Escaneo recursivo STL/3MF, indexado incremental, hashing (sha256), watch en vivo
- [x] **Fase 2** — Miniaturas: PNG embebido de 3MF + render STL/3MF con Three.js, cola en segundo plano, grid de tarjetas
- [x] **Fase 3** — Cuadrícula virtualizada, filtros (formato/biblioteca/fecha/duplicados), panel de detalle con metadatos de malla
- [x] **Fase 4** — Vista de duplicados + borrado a Papelera, cola de impresión por impresora, colecciones/creadores
- [x] **Fase 5** — OBJ (render) · GCODE (miniatura embebida) · STEP (indexado), limpieza de caché, icono, instalador NSIS (`npm run dist`)
- [x] **Fase 6** — Metadatos de impresión: colores, tiempo y gramos leídos del 3MF/G-code, sumando todos los platos; orden por tiempo y por filamento
- [x] **Fase 7** — Relaminado bajo demanda con el CLI de Bambu Studio / OrcaSlicer para los archivos que no traen datos, y auto-actualización contra las releases de GitHub
- [x] **Fase 8** — Interfaz nueva con tema claro y oscuro, visor 3D, favoritos, notas, vista de lista, selección múltiple, menú contextual, atajos de teclado y cola con arrastrar y soltar
