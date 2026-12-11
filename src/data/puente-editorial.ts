// Puente "IA sin letra chiquita" → contenido editorial.
//
// Las fichas de Precios de IA y Descuentos para estudiantes son la puerta de
// entrada de casi todo el tráfico; este mapa les da a TODAS (no solo a las más
// populares, que llevan enlaces a mano en el texto) un bloque "Para ir más
// allá" con artículos editoriales afines al tipo de herramienta.
//
// Criterio: curado a mano por afinidad temática, no un campo del CMS. Cada
// categoría tiene 4 artículos y cada ficha muestra 2, elegidos por un hash
// estable del herramientaId, para que las fichas de una misma categoría no
// repitan siempre el mismo par. El componente descarta los que la ficha ya
// enlaza en su texto y los que no existen. Para cambiar el lote basta con
// editar este archivo.
export type CategoriaPuente = 'asistentes' | 'codigo' | 'imagen' | 'video' | 'voz' | 'trabajo' | 'estudio' | 'suscripciones';

export const ARTICULOS_PUENTE: Record<CategoriaPuente, string[]> = {
  asistentes: [
    'como-funcionan-los-llms-realmente-guia-sin-rodeos',
    'por-que-la-ia-alucina-como-funciona-realmente',
    'las-limitaciones-reales-de-la-ia-que-nadie-anuncia',
    'que-ia-usar-segun-lo-que-necesitas-hacer',
  ],
  codigo: [
    'ia-agentica-en-2026-que-es-y-como-cambia-tu-trabajo',
    'un-agente-de-ia-borro-la-base-de-datos-en-9-segundos',
    'claude-code-chrome-y-cowork-la-revolucion-de-la-ia-que-trabaja-por-ti',
    'el-prompt-engineer-murio-que-reemplazo-al-rol',
  ],
  imagen: [
    'la-fotografia-de-stock-murio-y-nadie-fue-al-velorio',
    'disenadores-freelance-e-ia-el-colapso-del-nivel-medio',
    'fotos-familiares-editadas-ia',
    'dismorfia-digital-y-filtros-ar-el-negocio-de-venderte-una-cara-que-no-existe',
  ],
  video: [
    'el-video-generado-por-ia-y-el-fin-de-la-produccion-barata',
    'openai-cancela-sora-el-video-costaba-demasiado-y-la-ipo-no-espera',
    'seedance-20-hollywood-vs-bytedance',
    'del-texto-al-video-corto-como-cambian-los-formatos',
  ],
  voz: [
    'la-voz-no-compitio-con-la-ia-se-apropiaron',
    'tu-voz-ya-no-es-tuya-biometria-banca-rota',
    'clonacion-de-voz-por-ia-se-incrementa-en-mexico',
    'el-negocio-de-la-musica-de-fondo-ya-no-necesita-musicos',
  ],
  trabajo: [
    'las-habilidades-que-mas-importan-en-la-era-de-la-ia',
    'la-ia-no-te-da-mas-tiempo-libre-te-da-mas-trabajo',
    'los-100-prompts-de-productividad-no-sirven-para-nada',
    'ia-en-el-trabajo-sin-capacitacion-quien-paga-el-riesgo',
  ],
  estudio: [
    'ia-en-las-aulas-de-latam-uso-masivo-regulacion-nula',
    'perdida-de-habilidades-ia',
    'por-que-la-ia-alucina-como-funciona-realmente',
    'como-preparar-tu-carrera-para-la-ia-en-2026-guia-real',
  ],
  suscripciones: [
    'el-truco-del-lock-in-te-atrapan-gratis-te-cobran-despues',
    'cancelar-cuesta-mas-que-contratar-patron-oscuro',
    'suscripciones-olvidadas-negocio',
    'tu-privacidad-como-producto-lo-que-cedes-sin-leerlo',
  ],
};

const lista = (c: CategoriaPuente, ids: string) =>
  Object.fromEntries(ids.split(/\s+/).filter(Boolean).map((id) => [id, c]));

// herramientaId → categoría. Lo que no esté aquí cae en 'asistentes'.
export const CATEGORIA_HERRAMIENTA: Record<string, CategoriaPuente> = {
  ...lista('asistentes', `chatgpt chatgpt-go chatgpt-pro claude claude-max gemini google-ai-plus google-ai-ultra grok supergrok-heavy
    deepseek perplexity perplexity-max meta-ai kimi kimi-max le-chat poe monica-ai sider-ai genspark manus-ai question-ai character-ai copilot`),
  ...lista('codigo', `claude-code codex cursor cursor-pro-plus github-copilot github-copilot-max github-copilot-pro-plus
    github-student-developer-pack windsurf replit lovable bolt-new v0 tabnine amazon-q-developer`),
  ...lista('imagen', `midjourney adobe adobe-firefly adobe-firefly-pro ideogram ideogram-pro leonardo-ai krea-ai recraft-ai
    playground-ai freepik photoroom remove-bg canva`),
  ...lista('video', `runway kling-ai luma-ai hailuo-ai hailuo-ai-pro pika pixverse vidu veo higgsfield-ai invideo-ai pictory
    heygen synthesia opus-clip submagic capcut descript`),
  ...lista('voz', `elevenlabs murf-ai speechify suno udio riverside-fm otter-ai fireflies-ai`),
  ...lista('trabajo', `notion notion-ai clickup slack zapier microsoft-365 microsoft-teams google-workspace gamma beautiful-ai
    framer figma zoom manychat copy-ai jasper-ai linkedin canva-business`),
  ...lista('estudio', `grammarly quillbot deepl copyleaks photomath scispace elicit consensus-app notebooklm gauth duolingo`),
  ...lista('suscripciones', `netflix youtube discord snapchat-plus telegram-premium amazon-prime spotify spotify-duo spotify-family
    apple-music nest-aware ring-protect 23andme-plus`),
};

function hash(s: string): number {
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

// Devuelve hasta `n` slugs de artículos para la ficha, sin los ya enlazados.
export function puenteParaHerramienta(herramientaId: string, cuerpo: string, n = 2): string[] {
  const cat = CATEGORIA_HERRAMIENTA[herramientaId] ?? 'asistentes';
  const todos = ARTICULOS_PUENTE[cat];
  const inicio = hash(herramientaId) % todos.length;
  const rotados = todos.map((_, i) => todos[(inicio + i) % todos.length]);
  return rotados.filter((slug) => !cuerpo.includes(`/articulos/${slug}/`)).slice(0, n);
}
