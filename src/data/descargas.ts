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

export const recursos: Recurso[] = [
  {
    slug: 'wallpaper-navidad',
    categoria: 'Wallpapers',
    titulo: 'Wallpaper navideño',
    descripcion:
      'Un árbol de Navidad hecho de glitch y un regalo, sobre fondo oscuro. Dos versiones, en PNG original sin compresión.',
    fecha: '2026-12-14',
    variantes: [
      {
        etiqueta: 'Celular',
        detalle: 'Vertical · 941 × 1672',
        archivo: '/descargas/wallpaper-navidad/glitchmentalmx-wallpaper-navidad-celular.png',
        vista: {
          src: '/descargas/wallpaper-navidad/vista-celular.webp',
          ancho: 640,
          alto: 1137,
          alt: 'Vista previa del wallpaper navideño vertical: un árbol de Navidad pixelado con efecto glitch y un regalo sobre fondo azul oscuro.',
        },
        formato: 'PNG',
      },
      {
        etiqueta: 'Escritorio',
        detalle: 'Horizontal · 1672 × 941',
        archivo: '/descargas/wallpaper-navidad/glitchmentalmx-wallpaper-navidad-escritorio.png',
        vista: {
          src: '/descargas/wallpaper-navidad/vista-escritorio.webp',
          ancho: 1200,
          alto: 675,
          alt: 'Vista previa del wallpaper navideño horizontal: un árbol de Navidad pixelado con efecto glitch y un regalo sobre fondo azul oscuro.',
        },
        formato: 'PNG',
      },
    ],
  },
];
