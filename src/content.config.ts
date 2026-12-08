import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';

// Lee un único archivo JSON plano (sin envolver en lista, sin campo id) y lo
// expone como una sola entrada de la colección — necesario porque Decap CMS
// escribe/lee este archivo como objeto plano, mientras que el loader
// genérico file() de Astro espera una lista.
function singleJsonEntryLoader(relativePath, entryId) {
  return {
    name: 'single-json-entry-loader',
    load: async ({ store, config }) => {
      const url = new URL(relativePath, config.root);
      const raw = await readFile(url, 'utf-8');
      const data = JSON.parse(raw);
      store.clear();
      store.set({ id: entryId, data });
    },
  };
}

const posts = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/posts' }),
  schema: z.object({
    title: z.string(),
    category: z.enum(['Inteligencia Artificial', 'Cultura Digital', 'Tendencias Digitales', 'Tecnología de Consumo']),
    pubDate: z.coerce.date(),
    updatedDate: z.preprocess((val) => (val === '' ? undefined : val), z.coerce.date().optional()),
    description: z.string(),
    heroImage: z.string(),
    heroImageAlt: z.string(),
    draft: z.boolean().default(false),
    // true = el artículo sigue publicado (URL, archivo, categorías, buscador, RSS)
    // pero no ocupa el destacado ni los "recientes" del home.
    ocultarEnHome: z.boolean().default(false),
    // Impacto y Negocios — sección B2B. Estos campos NO se editan en Sveltia
    // (ahí son widgets ocultos que solo preservan el valor): se redactan en
    // la revisión periódica (skill revision-impacto). Un artículo con
    // is_impacto: true sin los tres textos rompe el build a propósito, para
    // no publicar nunca una tarjeta incompleta.
    is_impacto: z.boolean().default(false),
    // 'latam' = el artículo se centra en México/LATAM (va arriba en la landing);
    // 'global' = enfoque global o europeo (va abajo).
    impacto_ambito: z.enum(['latam', 'global']).optional(),
    impacto_quien_paga: z.string().optional(),
    impacto_quien_gana: z.string().optional(),
    impacto_riesgo: z.string().optional(),
  }).superRefine((data, ctx) => {
    if (!data.is_impacto) return;
    if (!data.impacto_ambito) {
      ctx.addIssue({
        code: 'custom',
        path: ['impacto_ambito'],
        message: "is_impacto: true exige impacto_ambito: 'latam' o 'global'.",
      });
    }
    for (const campo of ['impacto_quien_paga', 'impacto_quien_gana', 'impacto_riesgo'] as const) {
      if (!data[campo]?.trim()) {
        ctx.addIssue({
          code: 'custom',
          path: [campo],
          message: `is_impacto: true exige que ${campo} tenga texto (Impacto y Negocios nunca muestra tarjetas incompletas).`,
        });
      }
    }
  }),
});

const editorialCollections = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/collections' }),
  schema: z.object({
    title: z.string(),
    kind: z.enum(['series', 'hub']),
    status: z.enum(['published', 'coming-soon']).default('published'),
    description: z.string(),
    intro: z.string().optional(),
    postSlugs: z.array(z.string()).default([]),
    sections: z
      .array(
        z.object({
          title: z.string(),
          description: z.string(),
          posts: z.array(
            z.object({
              slug: z.string(),
              tag: z.enum(['ancla', 'serie', 'caso', 'debate']).optional(),
              label: z.string().optional(),
            })
          ),
        })
      )
      .optional(),
    findings: z.array(z.string()).optional(),
    conclusion: z.string().optional(),
    capstone: z.string().optional(),
    capstoneLabel: z.string().optional(),
    subtitle: z.string().optional(),
    closing: z.string().optional(),
    chapterLabels: z.record(z.string(), z.string()).optional(),
    relatedBook: z.string().optional(),
    related: z.array(z.string()).default([]),
    order: z.number().default(0),
    group: z.string().optional(),
    startIndex: z.number().optional(),
    audio: z
      .object({
        src: z.string(),
        durationSeconds: z.number(),
        transcript: z.string(),
        description: z.string().optional(),
      })
      .optional(),
  }),
});

const pages = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/pages' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    eyebrow: z.string(),
    headline: z.string(),
    dek: z.string().optional(),
    noIndex: z.boolean().default(false),
  }),
});

// Compartido entre visualInsights y datoIncomodo — la página individual de
// Dato Incómodo reusa el mismo mapeo categoría → destino que ya usa el grid
// de Insights Visuales (src/data/insightCategoryLinks.ts), así que ambas
// colecciones deben poder guardar exactamente los mismos valores.
const CATEGORIAS_INSIGHTS = [
  'Inteligencia Artificial',
  'Narrativa de la IA',
  'Sistemas Autónomos',
  'IA Agéntica',
  'Futuro del Trabajo',
  'Cultura Digital',
  'Psicología Digital',
  'Tecnología de Consumo',
  'Tendencias Digitales',
] as const;

// slug: override manual opcional para la URL de la página individual — si
// se deja vacío, se calcula del texto principal de la pieza en build time
// (ver src/lib/pieceSlug.mjs). keywords: temas libres del autor, opcional;
// si hay valores se incluyen en el JSON-LD ImageObject de la página
// individual, no se usa como <meta name="keywords"> (Google no lo lee).
const pieceSeoFields = {
  slug: z.preprocess((val) => (val === '' ? undefined : val), z.string().optional()),
  keywords: z.array(z.string()).optional(),
};

const visualInsights = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/insights' }),
  schema: z.object({
    titulo: z.string(),
    resumen: z.string(),
    imagen: z.string(),
    imagenAlt: z.string().optional(),
    enlace: z.string().nullable().optional(),
    date: z.coerce.date(),
    draft: z.boolean().default(false),
    categoria: z.preprocess((val) => (val === '' ? undefined : val), z.enum(CATEGORIAS_INSIGHTS).optional()),
    // Solo para el home y material de RS — nunca se muestra en los cards de /insights-visuales/.
    // El CMS guarda '' cuando el campo se deja vacío: se normaliza a undefined
    // para que el home caiga al título y nunca muestre un titular en blanco.
    punchline: z.preprocess((val) => (typeof val === 'string' && val.trim() === '' ? undefined : val), z.string().optional()),
    // Fuente del dato de la microcolumna. Opcional: las piezas viejas no la tienen.
    fuente: z.preprocess((val) => (typeof val === 'string' && val.trim() === '' ? undefined : val), z.string().optional()),
    fuenteUrl: z.preprocess((val) => (typeof val === 'string' && val.trim() === '' ? undefined : val), z.string().url().optional()),
    ...pieceSeoFields,
  }),
});

const datoIncomodo = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/dato-incomodo' }),
  schema: z.object({
    titulo: z.string(),
    resumen: z.string(),
    imagen: z.string(),
    // Obligatorio: las 138 entradas existentes se migraron con un backfill
    // retroactivo (copiando `resumen`, ver scripts/migrate-dato-insights-seo.mjs)
    // — necesario para la página individual y para elegibilidad en Discover.
    imagenAlt: z.string(),
    date: z.coerce.date(),
    draft: z.boolean().default(false),
    categoria: z.preprocess((val) => (val === '' ? undefined : val), z.enum(CATEGORIAS_INSIGHTS).optional()),
    ...pieceSeoFields,
  }),
});

// Colección separada de "posts" a propósito: estos 14 artículos son contenido
// utilitario/referencial (precio del día, no análisis editorial) y no deben
// mezclarse con el campo `category` de posts (que clasifica tema editorial,
// no tipo de contenido) ni aparecer en RSS/archivo/home, que solo leen
// `posts`. Comparten la ruta /articulos/[slug].astro con `posts` (unión en
// getStaticPaths) para mantener la URL que pide el brief y reutilizar la
// plantilla de artículo ya construida.
const preciosIA = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/precios-ia' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    // Plantilla opcional solo para la <meta description> y el dek de la ficha: {mxn}
    // se sustituye en build por el precio en pesos (FIX de Banxico del día). Las
    // tarjetas y listados siguen leyendo `description`, que no lleva pesos.
    metaDescription: z.string().optional(),
    herramienta: z.string(),
    herramientaId: z.string(),
    sitioOficial: z.string().url(),
    pubDate: z.coerce.date(),
    updatedDate: z.preprocess((val) => (val === '' ? undefined : val), z.coerce.date().optional()),
    heroImage: z.string().optional(),
    heroImageAlt: z.string().optional(),
    draft: z.boolean().default(false),
  }),
});

// Colección hermana de `preciosIA`, mismo criterio de separación: contenido
// utilitario/referencial (veredicto de privacidad, no análisis editorial),
// no debe mezclarse con `category` de posts ni aparecer en RSS/archivo/home.
// Comparte la ruta /articulos/[slug].astro con `posts` y `preciosIA` (unión
// en getStaticPaths) para reutilizar la plantilla de artículo ya construida.
const entrenaIA = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/entrena-ia' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    herramienta: z.string(),
    herramientaId: z.string(),
    empresa: z.string(),
    sitioOficial: z.string().url(),
    veredicto: z.enum(['rojo', 'verde', 'amarillo']),
    fraseCorta: z.string(),
    fuentePolitica: z.string(),
    pubDate: z.coerce.date(),
    updatedDate: z.preprocess((val) => (val === '' ? undefined : val), z.coerce.date().optional()),
    heroImage: z.string().optional(),
    heroImageAlt: z.string().optional(),
    draft: z.boolean().default(false),
  }),
});

// Tercera colección de la familia "IA sin letra chiquita", mismo criterio de
// separación que preciosIA/entrenaIA: contenido utilitario/referencial (si
// una herramienta pide tarjeta para su prueba gratis), no debe mezclarse con
// `category` de posts ni aparecer en RSS/archivo/home. Comparte la ruta
// /articulos/[slug].astro con las otras dos (unión en getStaticPaths).
const pruebaGratis = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/prueba-gratis' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    herramienta: z.string(),
    herramientaId: z.string(),
    empresa: z.string(),
    sitioOficial: z.string().url(),
    veredicto: z.enum(['rojo', 'verde', 'amarillo']),
    fraseCorta: z.string(),
    fuenteVerificacion: z.string(),
    pubDate: z.coerce.date(),
    updatedDate: z.preprocess((val) => (val === '' ? undefined : val), z.coerce.date().optional()),
    heroImage: z.string().optional(),
    heroImageAlt: z.string().optional(),
    draft: z.boolean().default(false),
  }),
});

// Cuarta colección de la familia "IA sin letra chiquita", mismo criterio de
// separación que preciosIA/entrenaIA/pruebaGratis: contenido utilitario/
// referencial (si el código de descuento que circula para una herramienta es
// real o falso), no debe mezclarse con `category` de posts ni aparecer en
// RSS/archivo/home. Comparte la ruta /articulos/[slug].astro con las otras
// tres (unión en getStaticPaths). `veredicto` reusa los mismos 3 valores por
// consistencia con el resto de la familia, pero la semántica es propia de
// esta serie: rojo = no existe código real, amarillo = solo promos oficiales
// limitadas, verde = sí existe un código/promo activa y verificable hoy.
// Familia hermana de preciosIA pero fuera de "IA sin letra chiquita" a
// propósito: suscripciones digitales sin ángulo de IA (VPNs, antivirus,
// gestores de contraseñas, streaming, gaming...). Mismo esquema y misma
// mecánica de calculadora/Banxico que preciosIA, pero colección e historial
// separados para que el ticker y el buscador de la serie de IA nunca se
// contaminen con estas entidades. Solo precio por ahora — sin series
// hermanas de privacidad/prueba gratis/códigos de descuento para esta familia.
const preciosDigitales = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/precios-digitales' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    // Plantilla opcional solo para la <meta description> y el dek de la ficha: {mxn}
    // se sustituye en build por el precio en pesos (FIX de Banxico del día). Las
    // tarjetas y listados siguen leyendo `description`, que no lleva pesos.
    metaDescription: z.string().optional(),
    herramienta: z.string(),
    herramientaId: z.string(),
    sitioOficial: z.string().url(),
    pubDate: z.coerce.date(),
    updatedDate: z.preprocess((val) => (val === '' ? undefined : val), z.coerce.date().optional()),
    heroImage: z.string().optional(),
    heroImageAlt: z.string().optional(),
    draft: z.boolean().default(false),
  }),
});

const codigosDescuento = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/codigos-descuento' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    herramienta: z.string(),
    herramientaId: z.string(),
    empresa: z.string(),
    sitioOficial: z.string().url(),
    veredicto: z.enum(['rojo', 'verde', 'amarillo']),
    fraseCorta: z.string(),
    fuenteVerificacion: z.string(),
    pubDate: z.coerce.date(),
    updatedDate: z.preprocess((val) => (val === '' ? undefined : val), z.coerce.date().optional()),
    heroImage: z.string().optional(),
    heroImageAlt: z.string().optional(),
    draft: z.boolean().default(false),
  }),
});

// Quinta serie hermana de "IA sin letra chiquita", mismo criterio de
// separación que las demás: contenido utilitario/referencial (si una
// herramienta tiene plan gratis o descuento para estudiantes — y si APLICA EN
// MÉXICO, que es el ángulo propio de la serie), no debe mezclarse con
// `category` de posts ni aparecer en RSS/archivo/home. Comparte la ruta
// /articulos/[slug].astro con las demás (unión en getStaticPaths).
// `veredicto`: verde = oferta vigente que aplica a estudiantes en México;
// amarillo = existe pero algo la limita (instituciones específicas, cupo,
// tarjeta, vence pronto, la empresa no confirma México); rojo = no hay oferta
// que aplique en México. `vigenteHasta` (opcional) solo cuando hay un plazo
// firme verificado — permite detectar ofertas vencidas sin leer el cuerpo.
const estudiantes = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/estudiantes' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    herramienta: z.string(),
    herramientaId: z.string(),
    empresa: z.string(),
    sitioOficial: z.string().url(),
    veredicto: z.enum(['rojo', 'verde', 'amarillo']),
    fraseCorta: z.string(),
    fuenteVerificacion: z.string(),
    pubDate: z.coerce.date(),
    updatedDate: z.preprocess((val) => (val === '' ? undefined : val), z.coerce.date().optional()),
    vigenteHasta: z.preprocess((val) => (val === '' ? undefined : val), z.coerce.date().optional()),
    heroImage: z.string().optional(),
    heroImageAlt: z.string().optional(),
    draft: z.boolean().default(false),
  }),
});

// Taxonomía de capacidades para "¿Qué IA me conviene?" — insumo del motor de
// scoring del recomendador. Un solo JSON (mismo patrón que indice/actual.json)
// en vez de un archivo por herramienta: para el puñado de campos que mide,
// es más fácil de auditar de un vistazo que un archivo markdown por cada una.
// Se une con precios-ia/entrena-ia/prueba-gratis/codigos-descuento por
// herramientaId — este archivo NO repite precio ni privacidad, eso ya vive
// en esas colecciones.
const nivelUso = z.enum(['no', 'basico', 'fuerte']);

const herramientasIA = defineCollection({
  loader: singleJsonEntryLoader('./src/content/herramientas-ia/actual.json', 'actual'),
  schema: z.object({
    herramientas: z.array(
      z.object({
        herramientaId: z.string(),
        escritura: nivelUso,
        investigacion: nivelUso,
        codigo: nivelUso,
        imagenes: nivelUso,
        video: nivelUso,
        // Usos que solo se califican por funciones de un usuario final en el
        // producto (app o web): lo que existe únicamente por API no cuenta.
        // Ausente = "no" (no se encontró la función en documentación oficial).
        audio: nivelUso.optional(),
        musica: nivelUso.optional(),
        // Mide calidad de la respuesta en español (naturalidad, modismos
        // regionales, sin traducción forzada) — NO disponibilidad de interfaz,
        // que hoy es casi universal y no discrimina entre herramientas.
        espanol: nivelUso,
        api: z.boolean(),
        memoria: z.boolean(),
        voz: z.boolean(),
        integraciones: z.boolean(),
        disponibleMexico: z.boolean(),
        // Una fuente/fecha por herramienta, no por eje — evaluación editorial
        // de una sola pasada, no una auditoría independiente por campo.
        fuenteCapacidades: z.string(),
        fechaVerificacion: z.coerce.date(),
        // Generalista (chat de propósito general) o especialista (aporta
        // datos propios, una modalidad que el chat no resuelve bien, o un
        // flujo profesional). Solo cambia cómo se presenta; el scoring es
        // el mismo para todas.
        // (singleJsonEntryLoader no pasa por parseData, así que los defaults
        // de Zod no se aplican: las páginas resuelven ausente = generalista.)
        tipo: z.enum(['generalista', 'especialista']).optional(),
        // Frase corta de qué es y para qué sirve, solo para especialistas.
        especialidad: z.string().optional(),
        // Afinación por subuso (las preguntas condicionales del quiz). Solo
        // se llena lo VERIFICADO en fuente oficial: un subuso ausente no se
        // asume — el motor lo cuenta como neutral y lo etiqueta "sin
        // verificar" (o "no" si la herramienta ni ofrece el uso padre).
        subusos: z
          .object({
            papers: nivelUso,
            documentos: nivelUso,
            web: nivelUso,
            vector: nivelUso,
            comercial: nivelUso,
            generar: nivelUso,
            avatar: nivelUso,
            clips: nivelUso,
            editor: nivelUso,
            apps: nivelUso,
          })
          .partial()
          .optional(),
        // "Qué hace que un chat generalista no" — solo especialistas, con
        // fuente primaria enlazada. Es lo que vuelve legible la exactitud
        // del recomendador (y lo que Google puede citar).
        queHaceDiferente: z
          .object({
            texto: z.string(),
            fuente: z.string(),
            url: z.string().url(),
          })
          .optional(),
      })
    ),
  }),
});

const indiceGlitchmentalmx = defineCollection({
  loader: singleJsonEntryLoader('./src/content/indice/actual.json', 'actual'),
  schema: z.object({
    mes: z.string(),
    ranking: z.array(
      z.object({
        pos: z.number(),
        nombre: z.string(),
        pts: z.number(),
      })
    ),
    destacados: z.array(
      z.object({
        pos: z.number(),
        nombre: z.string(),
        texto: z.string(),
      })
    ),
    sube: z.string(),
    baja: z.string(),
    insight: z.string(),
  }),
});

// Capítulo de muestra de cada novela, en HTML indexable y sin registro. El id
// de la entrada es "{libro}/capitulo-{n}" y coincide con la URL pública
// /novelas/{libro}/capitulo-{n}/. `book` debe ser el id de src/data/books.ts.
const novelaChapters = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/novelas' }),
  schema: z.object({
    book: z.string(),
    number: z.number(),
    title: z.string(),
    description: z.string(),
  }),
});

// Laboratorio: experimentos con datos propios de glitchMentalMX (ver
// "Glitch Mental/laboratorio/MANIFIESTO_Y_REGLAS.md"). Colección aparte de
// `posts` a propósito: tiene anatomía fija (resumen, protocolo, evidencia en
// HTML, lectura, datos abiertos), URL propia /laboratorio/[slug]/ y no debe
// aparecer en RSS/archivo/home/categorías, que solo leen `posts`.
// Una pieza con draft: true NO se genera en producción; para previsualizarla
// en build, LABORATORIO_PREVIEW=1 (ver src/lib/laboratorio.ts).
// heroImage es opcional solo mientras draft sea true: al publicar exige la
// imagen editorial 16:9 y que el archivo exista en /public.
const laboratorio = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/laboratorio' }),
  schema: z
    .object({
      title: z.string(),
      description: z.string(),
      kicker: z.string(),
      experimento: z.number().int().positive(),
      pubDate: z.coerce.date(),
      updatedDate: z.preprocess((val) => (val === '' ? undefined : val), z.coerce.date().optional()),
      heroImage: z.string().optional(),
      heroImageAlt: z.string().optional(),
      csv: z.string().optional(),
      // Título corto (~60 caracteres) solo para <title>, og:title y JSON-LD;
      // el H1 puede ser largo y contar el resultado completo.
      seoTitle: z.string().max(70).optional(),
      // Nota de transparencia al inicio de la pieza. `modelos`: prueba a
      // modelos de lenguaje; `datos`: cruce de datos propios del sitio.
      // `roles` es la oración con quién hizo qué en esa pieza.
      nota: z.enum(['modelos', 'datos']).optional(),
      roles: z.string().optional(),
      draft: z.boolean().default(true),
    })
    .superRefine((data, ctx) => {
      if (data.draft) return;
      if (!data.heroImage || !data.heroImageAlt?.trim()) {
        ctx.addIssue({
          code: 'custom',
          path: ['heroImage'],
          message: 'Una pieza del Laboratorio publicada (draft: false) exige heroImage y heroImageAlt.',
        });
      } else if (!existsSync(new URL(`../public${data.heroImage}`, import.meta.url))) {
        ctx.addIssue({
          code: 'custom',
          path: ['heroImage'],
          message: `heroImage apunta a ${data.heroImage}, que no existe en /public.`,
        });
      }
    }),
});

export const collections = {
  posts,
  editorialCollections,
  pages,
  visualInsights,
  datoIncomodo,
  indiceGlitchmentalmx,
  preciosIA,
  entrenaIA,
  pruebaGratis,
  codigosDescuento,
  estudiantes,
  preciosDigitales,
  herramientasIA,
  novelaChapters,
  laboratorio,
};
