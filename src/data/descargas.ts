// Fuente única de la sección /descargas/. Para agregar un recurso nuevo:
//   1. Sube los archivos a public/descargas/<slug-del-recurso>/ (fuera de
//      public/images/, así el prebuild nunca los recomprime).
//   2. Agrega un objeto a `recursos` abajo. La plantilla de la página no se toca.
// El tamaño de cada archivo se calcula al compilar leyendo el disco; no se escribe a mano.

export interface Variante {
  /** Etiqueta visible: "Celular", "Escritorio", "PDF", etc. */
  etiqueta: string;
  /** Texto corto bajo la etiqueta, p. ej. "Vertical · 941 × 1672". */
  detalle: string;
  /** Ruta pública del archivo descargable (se sirve tal cual, sin compresión). */
  archivo: string;
  /** Vista previa ligera (webp). Si falta, se muestra solo la tarjeta de descarga. */
  vista?: { src: string; ancho: number; alto: number; alt: string };
  /** Formato en mayúsculas para el botón, p. ej. "PNG". */
  formato: string;
}

export interface Recurso {
  slug: string;
  /** Agrupa recursos en la página: "Wallpapers", "Plantillas", etc. */
  categoria: string;
  titulo: string;
  descripcion: string;
  /** ISO, YYYY-MM-DD */
  fecha: string;
  variantes: Variante[];
}

/**
 * Posts decembrinos que se muestran al final de /descargas/. Lista MANUAL: el
 * orden es el que se ve en la página y NO se calcula nada. Para sumar uno nuevo,
 * agrega su slug (nombre del archivo en src/content/posts/, sin .md) al final.
 */
export const postsDecembrinos: string[] = [
  'spotify-wrapped-algoritmo-datos', // 30 nov 2026
  'soledad-navidena-inteligencia-artificial', // 3 dic 2026
  'fotos-familiares-editadas-ia', // 8 dic 2026
  'suscripciones-olvidadas-negocio', // 10 dic 2026
];

/** Un wallpaper con sus dos versiones (celular + escritorio), en PNG original. */
function wallpaper(
  slug: string,
  archivoBase: string,
  titulo: string,
  descripcion: string,
  altVista: string,
): Recurso {
  const dir = `/descargas/${slug}`;
  return {
    slug,
    categoria: 'Wallpapers',
    titulo,
    descripcion,
    fecha: '2026-12-14',
    variantes: [
      {
        etiqueta: 'Celular',
        detalle: 'Vertical · 941 × 1672',
        archivo: `${dir}/${archivoBase}-celular.png`,
        vista: { src: `${dir}/vista-celular.webp`, ancho: 640, alto: 1137, alt: `${altVista} Versión vertical.` },
        formato: 'PNG',
      },
      {
        etiqueta: 'Escritorio',
        detalle: 'Horizontal · 1672 × 941',
        archivo: `${dir}/${archivoBase}-escritorio.png`,
        vista: { src: `${dir}/vista-escritorio.webp`, ancho: 1200, alto: 675, alt: `${altVista} Versión horizontal.` },
        formato: 'PNG',
      },
    ],
  };
}

// El orden del arreglo es el orden en la página (todos comparten fecha).
export const recursos: Recurso[] = [
  wallpaper(
    'wallpaper-navidad',
    'glitchmentalmx-wallpaper-navidad',
    'Árbol de Navidad glitch',
    'Un árbol de Navidad hecho de glitch y un regalo, sobre fondo oscuro. Minimalista, para que tus iconos respiren.',
    'Un árbol de Navidad pixelado con efecto glitch y un regalo sobre fondo azul oscuro.',
  ),
  wallpaper(
    'computadora-retro-arbol',
    'glitchmentalmx-wallpaper-navidad-computadora-retro-arbol',
    'Computadora retro con árbol',
    'Una computadora de los noventa con gorro de Santa, una taza de invasor pixelado y un árbol descargándose en pantalla.',
    'Una computadora retro con gorro de Santa que muestra un árbol de Navidad pixelado y un ícono de descarga, junto a una taza y un regalo.',
  ),
  wallpaper(
    'caja-de-regalo',
    'glitchmentalmx-wallpaper-navidad-caja-de-regalo',
    'Caja de regalo digital',
    'Una caja de regalo que se abre y suelta íconos de imágenes, arte y música en una noche de nieve.',
    'Una caja de regalo abierta de la que salen íconos luminosos de imagen, pantalla, paleta y música, junto a una taza y un gorro de Santa.',
  ),
  wallpaper(
    'laptop-gorro',
    'glitchmentalmx-wallpaper-navidad-laptop-gorro',
    'Laptop con gorro navideño',
    'Una laptop con gorro de Santa, un regalo con invasor pixelado y la taza gmMX, listos para una noche de descarga.',
    'Una laptop con gorro de Santa que muestra un ícono de descarga, junto a un regalo luminoso y una taza gmMX.',
  ),
  wallpaper(
    'computadora-retro-caja',
    'glitchmentalmx-wallpaper-navidad-computadora-retro-caja',
    'Computadora retro con caja',
    'La computadora retro otra vez, ahora recibiendo una caja con invasor pixelado, con audífonos y lámpara de fondo.',
    'Una computadora retro con gorro de Santa que muestra una caja con una flecha de descarga, junto a una taza, audífonos y un regalo.',
  ),
];
