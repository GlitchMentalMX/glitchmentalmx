// Duplicado como MESES_ES en astro.config.mjs — ese archivo corre en Node
// plano para calcular el lastmod del sitemap y no puede importar este
// módulo (fuera del pipeline de Astro/TS). Si cambias este array, cambia
// también la copia en astro.config.mjs o el sitemap generará lastmod con
// datos viejos sin lanzar ningún error.
const MONTHS_ES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

export function formatDate(date: Date): string {
  return `${date.getUTCDate()} de ${MONTHS_ES[date.getUTCMonth()]} de ${date.getUTCFullYear()}`;
}

export function formatDateShort(date: Date): string {
  return `${date.getUTCDate()} ${MONTHS_ES[date.getUTCMonth()].slice(0, 3)} ${date.getUTCFullYear()}`;
}

// Convierte 'Septiembre 2026' (el campo `mes` del Índice glitchMentalMX) en la
// fecha de su última actualización real — para article:modified_time, sin
// tener que mantener una fecha aparte a mano cada mes en el JSON del índice.
export function parseMesEs(mes: string): Date {
  const [monthName, year] = mes.split(' ');
  const monthIndex = MONTHS_ES.indexOf(monthName.toLowerCase());
  return new Date(Date.UTC(Number(year), monthIndex, 1, 12));
}

// Suma días a una fecha 'YYYY-MM-DD' y devuelve el resultado en el mismo
// formato — para priceValidUntil del JSON-LD de Offer, que Google exige
// posterior a validFrom. Parsea a mediodía en vez de medianoche UTC para
// evitar que el corrimiento de zona horaria reste un día en el resultado.
export function addDaysISO(fechaISO: string, days: number): string {
  const d = new Date(`${fechaISO}T12:00:00-06:00`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// Title tag corto para la serie "Precios de IA" — deliberadamente distinto
// del H1 (que se queda largo y descriptivo). Nombres de herramienta cortos
// (<=12) usan la plantilla larga con pregunta; nombres largos usan la
// plantilla compacta para no rebasar el ancho de píxel que trunca Google.
export function buildPrecioIATitleTag(herramienta: string): string {
  return herramienta.length <= 12
    ? `¿Cuánto cuesta ${herramienta} hoy? Precio en México (MXN)`
    : `${herramienta}: precio en MXN hoy, no en USD`;
}

// Mismo criterio que buildPrecioIATitleTag, para las otras 3 series de "IA
// sin letra chiquita" — el título largo del frontmatter se queda para el H1
// y las redes sociales; el <title> real que ve Google sale de aquí. El
// nombre más largo del catálogo (Adobe Creative Cloud, 21) ya cabe sin
// truncar en las tres, así que no hace falta la rama compacta que sí
// necesita buildPrecioIATitleTag.
export function buildEntrenaIATitleTag(herramienta: string): string {
  return `¿${herramienta} entrena su IA con tus datos?`;
}

export function buildPruebaGratisTitleTag(herramienta: string): string {
  return `¿${herramienta}: prueba gratis sin tarjeta?`;
}

export function buildCodigoDescuentoTitleTag(herramienta: string): string {
  return `¿${herramienta}: código de descuento real?`;
}

// Quinta serie ("Descuentos para estudiantes"): la pregunta real del lector
// no es solo si existe la oferta sino si APLICA EN MÉXICO — por eso va en el
// <title>. Mismo ancho que las otras tres plantillas cortas (<=45 caracteres
// con el nombre más largo del catálogo), sin rama compacta.
export function buildEstudiantesTitleTag(herramienta: string): string {
  return `${herramienta} para estudiantes: ¿aplica en México?`;
}

// Recorta un texto a `max` caracteres en el último espacio antes del corte
// (nunca a mitad de palabra) y agrega "…" — para <title>/meta description
// de piezas sin título editorial propio (Dato Incómodo, Insights Visuales),
// donde el texto de la pieza puede pasarse de lo que Google trunca.
export function truncate(text: string, max: number): string {
  const clean = text.trim().replace(/\s+/g, ' ');
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(' ');
  return (lastSpace > max * 0.5 ? cut.slice(0, lastSpace) : cut).trimEnd() + '…';
}

export function readingTime(text: string): number {
  const words = text.trim().split(/\s+/).length;
  return Math.max(1, Math.round(words / 200));
}

// Escapa HTML y convierte **negritas** en <strong> — para campos de texto plano
// (no markdown) del CMS que necesitan un énfasis puntual, como resúmenes o
// conclusiones editoriales.
export function mdBold(text: string): string {
  const escaped = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return escaped.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
}

// Igual que mdBold, pero para titulares: convierte **frase** en un <span>
// acentuado en azul en vez de negritas — usado por PageHeader para resaltar
// la palabra o frase de mayor impacto en el título de cada landing.
export function mdAccent(text: string): string {
  const escaped = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return escaped.replace(/\*\*(.+?)\*\*/g, '<span class="accent">$1</span>');
}

// Quita los marcadores **frase** sin envolver nada en HTML — para usar un
// headline (pensado para mdAccent) como texto plano, p. ej. en breadcrumbs o
// JSON-LD, donde los asteriscos literales no deben aparecer.
export function mdStrip(text: string): string {
  return text.replace(/\*\*(.+?)\*\*/g, '$1');
}
