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
  /** Texto corto para destacarlo arriba de la página (aviso "Nuevo" con enlace). Opcional. */
  destacado?: string;
  /** Leyenda de colores (puntos de color) que se muestra bajo la descripción. Opcional. */
  leyenda?: { color: string; texto: string }[];
  /** Nota aclaratoria en letra chica bajo la descripción. Opcional. */
  nota?: string;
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
  {
    slug: 'calendario-2027',
    categoria: 'Calendarios',
    destacado: 'Calendario 2027 de regalo',
    titulo: 'Calendario 2027',
    descripcion:
      'Los 12 meses del año en una sola pantalla, con los festivos nacionales de México, España, Colombia y Argentina. Cada día festivo lleva un punto del color de su país; si coincide en varios, verás varios puntos. Wallpaper para celular y escritorio, y una versión en PDF tamaño carta para imprimir.',
    leyenda: [
      { color: '#2f6fe0', texto: 'México' },
      { color: '#ef4c55', texto: 'España' },
      { color: '#f5b301', texto: 'Colombia' },
      { color: '#1fc2ad', texto: 'Argentina' },
    ],
    nota: 'Solo festivos nacionales, ya con los traslados a lunes que aplican en 2027. No incluye festivos estatales, regionales ni de provincia. En Argentina, los días no laborables con fines turísticos de 2027 aún no estaban decretados al hacer este calendario.',
    fecha: '2026-12-14',
    variantes: [
      {
        etiqueta: 'Celular',
        detalle: 'Vertical · 1290 × 2796',
        archivo: '/descargas/calendario-2027/glitchmentalmx-calendario-2027-celular.png',
        vista: {
          src: '/descargas/calendario-2027/vista-celular.webp',
          ancho: 640,
          alto: 1387,
          alt: 'Vista previa del calendario 2027 para celular: los doce meses del año sobre fondo azul oscuro, con los días festivos marcados en azul.',
        },
        formato: 'PNG',
      },
      {
        etiqueta: 'Escritorio',
        detalle: 'Horizontal · 3840 × 2160',
        archivo: '/descargas/calendario-2027/glitchmentalmx-calendario-2027-escritorio.png',
        vista: {
          src: '/descargas/calendario-2027/vista-escritorio.webp',
          ancho: 1200,
          alto: 675,
          alt: 'Vista previa del calendario 2027 para escritorio: los doce meses del año en cuatro columnas sobre fondo azul oscuro, con los días festivos marcados en azul.',
        },
        formato: 'PNG',
      },
      {
        etiqueta: 'Para imprimir',
        detalle: 'Carta horizontal · fondo blanco',
        archivo: '/descargas/calendario-2027/glitchmentalmx-calendario-2027-imprimible.pdf',
        vista: {
          src: '/descargas/calendario-2027/vista-pdf.webp',
          ancho: 1200,
          alto: 927,
          alt: 'Vista previa del calendario 2027 imprimible: los doce meses del año sobre fondo blanco, con los días festivos marcados en azul.',
        },
        formato: 'PDF',
      },
    ],
  },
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
