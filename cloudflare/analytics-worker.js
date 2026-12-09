// worker.js — Analytics propio de glitchmentalMX. Sin cookies, sin IP
// guardada, sin identificador que sobreviva entre días.
//
// Necesita, configurados en el Worker (Settings -> Variables and Secrets):
//   ANALYTICS_SALT   (secreto, Encrypt) — sal para el hash diario de visitante
//   STATS_TOKEN      (secreto, Encrypt) — token para poder leer /stats
// Y un binding de D1 (Settings -> Bindings) llamado exactamente:
//   DB               -> la base de datos creada con analytics-schema.sql
//
// Rutas:
//   POST    /collect  -> recibe un hit del beacon, lo guarda en D1
//                        (los latidos pueden traer `clicks`: ver recordClicks)
//   GET     /stats     -> JSON con las métricas, requiere Authorization: Bearer <STATS_TOKEN>
//   OPTIONS *          -> preflight CORS
//   *                  -> 404

const ALLOWED_ORIGINS = ['https://glitchmental.com', 'https://www.glitchmental.com'];

// Palabras que delatan tráfico de bot/crawler/monitor en el User-Agent.
const BOT_UA_RE =
  /bot|crawl|spider|slurp|headless|preview|facebookexternalhit|whatsapp|telegrambot|discordbot|pingdom|uptimerobot|monitor|lighthouse|pagespeed|ahrefs|semrush|mj12bot|petalbot/i;

// Solo señales que un navegador real casi nunca incumple. A propósito NO se
// filtra por país, ASN/hosting ni VPN: VPNs, redes de universidades y
// empresas dan orígenes raros en visitas humanas válidas.
function isLikelyBot(request, ua, width) {
  if (BOT_UA_RE.test(ua)) return true;
  if (!request.headers.get('Accept-Language')) return true;
  if (typeof width === 'number' && width === 0) return true;
  return false;
}

// Asistentes de IA. Se evalúa ANTES que buscadores: gemini.google.com
// también coincidiría con "google.". ChatGPT manda utm_source=chatgpt.com; también se ha visto utm_source=openai.
const AI_RE =
  /chatgpt\.com|chat\.openai\.com|openai|perplexity\.ai|claude\.ai|gemini\.google\.com|copilot\.microsoft\.com|copilot\.cloud\.microsoft|meta\.ai|grok\.com|chat\.mistral\.ai|poe\.com|deepseek\.com|phind\.com|you\.com/i;
const SEARCH_HOST_RE = /google\.|bing\.|yahoo\.|duckduckgo\.|baidu\.|yandex\./i;
const SOCIAL_HOST_RE =
  /facebook\.|instagram\.|twitter\.|x\.com|t\.co|linkedin\.|tiktok\.|reddit\.|pinterest\.|threads\.net|bsky\.app|mastodon\.|whatsapp\.|wa\.me|telegram\.|discord\./i;

// Ciudad de México es UTC-6 todo el año (sin horario de verano desde 2022).
// day/hour se guardan en esta hora local, no en UTC, para que "Vistas por
// día" coincida con el calendario real de Jorge en vez de desfasarse hasta
// 6 horas cerca de la medianoche.
const MX_OFFSET_MS = 6 * 60 * 60 * 1000;

function mxDay(date) {
  return new Date(date.getTime() - MX_OFFSET_MS).toISOString().slice(0, 10);
}

function mxHour(date) {
  return new Date(date.getTime() - MX_OFFSET_MS).getUTCHours();
}

// Timestamp unix (segundos) de la medianoche de un día 'YYYY-MM-DD' (hora
// de Ciudad de México).
function mxMidnightTs(dayStr) {
  return Math.floor((Date.parse(`${dayStr}T00:00:00.000Z`) + MX_OFFSET_MS) / 1000);
}

// Timestamp de la medianoche de HOY en hora de México. A diferencia de "1h"
// (ventana móvil), esto es un corte fijo de calendario: no se recorre
// conforme avanza el día, así que nunca mezcla horas del día anterior.
function mxTodayStartTs(date) {
  return mxMidnightTs(mxDay(date));
}

// 'YYYY-MM-DD' del lunes (hora de México) de la semana que contiene `date`.
function mxMondayOf(date) {
  const local = new Date(date.getTime() - MX_OFFSET_MS);
  const dow = local.getUTCDay(); // 0=domingo..6=sábado
  const daysSinceMonday = (dow + 6) % 7;
  local.setUTCDate(local.getUTCDate() - daysSinceMonday);
  return local.toISOString().slice(0, 10);
}

// 'YYYY-MM-DD' del día 1 (hora de México) del mes que contiene `date`.
function mxMonthStart(date) {
  const local = new Date(date.getTime() - MX_OFFSET_MS);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1)).toISOString().slice(0, 10);
}

// Reclasifica en SQL las vistas viejas que ya estaban guardadas como
// 'directo' pero venían de otra página del propio sitio (antes de que el
// Worker distinguiera 'interno'), para que el historial también quede limpio.
// Igual con 'ia': visitas viejas guardadas como referral/búsqueda/directo cuyo
// referrer o utm_source es un asistente de IA (ChatGPT, Perplexity, Claude...).
const AI_SQL_LIKES = ['chatgpt.com','openai','perplexity.ai','claude.ai','gemini.google.com','copilot.microsoft.com','meta.ai','grok.com','chat.mistral.ai','poe.com','deepseek.com','phind.com','you.com']
  .map((h) => `referrer_host LIKE '%${h}%' OR utm_source LIKE '%${h}%'`).join(' OR ');
// Origen que se muestra en "Referrers específicos". Si la visita trae sitio de
// origen, ese sitio. Si no lo trae pero llegó con utm_source (un enlace
// compartido con el botón Compartir, WhatsApp, un correo), se muestra como
// "utm: <fuente>"; sin esto, esas visitas contaban en "Referral" pero no
// aparecían en la lista y parecían referrers sin nombre.
const ORIGIN_SQL = `(CASE
  WHEN referrer_host != '' THEN referrer_host
  WHEN utm_source IS NOT NULL AND utm_source != '' THEN 'utm: ' || utm_source
  ELSE '' END)`;
const SOURCE_SQL = `(CASE
  WHEN traffic_source IN ('referral','busqueda','directo') AND (${AI_SQL_LIKES}) THEN 'ia'
  WHEN traffic_source = 'directo' AND referrer_host LIKE '%glitchmental.com%' THEN 'interno'
  ELSE traffic_source END)`;

// Clics por bloque (home, menú, footer, módulos de artículo). Tabla agregada
// `clicks` (un contador por día/dispositivo/bloque/destino, SIN visitante), así
// que cada clic cuesta como mucho 1 fila escrita y la tabla no crece con el
// tráfico. Los bots no escriben nada. Para apagarlo sin tocar el sitio:
// CLICKS_ENABLED = false; para dejarlo en una fracción: CLICKS_SAMPLE = 0.5.
const CLICKS_ENABLED = true;
const CLICKS_SAMPLE = 1; // 0..1
const CLICKS_MAX_PER_VIEW = 8; // mismo tope que el beacon
const CLICKS_DAILY_CAP = 3000; // clics/día; pasado esto se dejan de guardar hasta el día siguiente
const CLICK_BLK_RE = /^(home|menu|footer|articulo)(-[a-z0-9-]{1,24})?$/;

async function recordClicks(env, day, device, clicks) {
  try {
    if (!CLICKS_ENABLED || !Array.isArray(clicks) || clicks.length === 0) return;
    if (CLICKS_SAMPLE < 1 && Math.random() >= CLICKS_SAMPLE) return;

    // Agrupa repetidos del mismo envío para escribir una fila por (bloque, destino).
    const grouped = new Map();
    for (const c of clicks.slice(0, CLICKS_MAX_PER_VIEW)) {
      if (!Array.isArray(c) || typeof c[0] !== 'string' || typeof c[1] !== 'string') continue;
      const blk = c[0].slice(0, 40);
      const target = c[1].slice(0, 150);
      if (!CLICK_BLK_RE.test(blk)) continue;
      if (!(target.startsWith('/') || target.startsWith('ext:'))) continue;
      const key = blk + '\u0000' + target;
      grouped.set(key, (grouped.get(key) || 0) + 1);
    }
    if (grouped.size === 0) return;

    // Freno diario: solo se evalúa cuando hay clics que guardar (pocos), y
    // lee las filas de HOY (decenas), no la tabla completa.
    const today = await env.DB.prepare('SELECT COALESCE(SUM(n), 0) AS n FROM clicks WHERE day = ?').bind(day).first();
    if ((today && today.n) >= CLICKS_DAILY_CAP) return;

    const dev = device === 'mobile' ? 'm' : device === 'tablet' ? 't' : 'd';
    const stmts = [];
    for (const [key, n] of grouped) {
      const [blk, target] = key.split('\u0000');
      stmts.push(
        env.DB.prepare(
          `INSERT INTO clicks (day, dev, blk, target, n) VALUES (?,?,?,?,?)
           ON CONFLICT(day, dev, blk, target) DO UPDATE SET n = n + excluded.n`
        ).bind(day, dev, blk, target, n)
      );
    }
    await env.DB.batch(stmts);
  } catch (e) {
    // un clic perdido no importa; el sitio nunca debe enterarse
  }
}

// Retención: los datos de analítica se conservan hasta 13 meses (lo mismo que
// dice la Política de Privacidad — si cambias uno, cambia el otro). Sin tarea
// programada: una fracción de las peticiones a /collect dispara la limpieza
// en segundo plano, así que no hay nada extra que configurar en Cloudflare.
const RETENTION_MONTHS = 13;
const PURGE_PROBABILITY = 0.005; // ~1 de cada 200 peticiones

async function purgeOldData(env) {
  try {
    const cutoff = new Date();
    cutoff.setUTCMonth(cutoff.getUTCMonth() - RETENTION_MONTHS);
    const cutoffTs = Math.floor(cutoff.getTime() / 1000);
    await env.DB.batch([
      env.DB.prepare('DELETE FROM hits WHERE ts < ?').bind(cutoffTs),
      env.DB.prepare('DELETE FROM events WHERE ts < ?').bind(cutoffTs),
      env.DB.prepare('DELETE FROM clicks WHERE day < ?').bind(mxDay(cutoff)),
    ]);
  } catch (e) {
    // La limpieza nunca debe afectar al visitante; se reintenta en otra petición.
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin') || '';
    const matchedOrigin = ALLOWED_ORIGINS.find((allowed) => origin === allowed) || ALLOWED_ORIGINS[0];

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders(matchedOrigin) });
    }

    if (url.pathname === '/collect' && request.method === 'POST') {
      if (Math.random() < PURGE_PROBABILITY) ctx.waitUntil(purgeOldData(env));
      return handleCollect(request, env, origin, matchedOrigin);
    }

    if (url.pathname === '/stats' && request.method === 'GET') {
      return handleStats(request, env, url, matchedOrigin);
    }

    return new Response('Not found', { status: 404 });
  },
};

async function handleCollect(request, env, origin, matchedOrigin) {
  // Un beacon nunca debe tronar la experiencia del sitio — cualquier error
  // aquí se traga en silencio y de todas formas se responde 204.
  try {
    // Si el navegador mandó un Origin y no es uno de los nuestros, se ignora
    // el hit (probablemente alguien pegándole al endpoint directo) — pero
    // igual respondemos 204 normal, sin dar pistas.
    if (origin && !ALLOWED_ORIGINS.includes(origin)) {
      return new Response(null, { status: 204, headers: corsHeaders(matchedOrigin) });
    }

    const bodyText = await request.text();
    const data = JSON.parse(bodyText);

    const ua = request.headers.get('User-Agent') || '';
    const ip = request.headers.get('CF-Connecting-IP') || '';
    const country = (request.cf && request.cf.country) || 'XX';

    const now = new Date();
    const day = mxDay(now);
    const hour = mxHour(now);
    const ts = Math.floor(now.getTime() / 1000);

    const visitorHash = await hashVisitor(env.ANALYTICS_SALT || '', day, ip, ua);
    const bot = isLikelyBot(request, ua, data.width) ? 1 : 0;

    // Latido de una vista ya registrada: actualiza duración/scroll/last_seen
    // de la fila con ese pid. MAX() para que un latido tardío o repetido
    // nunca baje un valor. Si el pid no existe (ej. bot filtrado antes), no
    // hace nada.
    if (data.ping === true) {
      const pid = typeof data.pid === 'string' ? data.pid.slice(0, 40) : '';
      if (pid) {
        const dur = Math.max(0, Math.min(Math.round(Number(data.dur) || 0), 1800));
        const scroll = Math.max(0, Math.min(Math.round(Number(data.scroll) || 0), 100));
        await env.DB.prepare(
          `UPDATE hits SET duration = MAX(COALESCE(duration, 0), ?), scroll = MAX(COALESCE(scroll, 0), ?), last_seen = ? WHERE pid = ?`
        )
          .bind(dur, scroll, ts, pid)
          .run();
      }
      // Clics acumulados en la página (solo humanos).
      if (!bot && Array.isArray(data.clicks) && data.clicks.length > 0) {
        await recordClicks(env, day, parseUserAgent(ua).device, data.clicks);
      }
      return new Response(null, { status: 204, headers: corsHeaders(matchedOrigin) });
    }

    // Evento custom (ej. clic en el botón "Fuente preferida") en vez de
    // vista de página: mismo endpoint, payload distinto (trae `event`),
    // va a la tabla `events` en vez de `hits`.
    if (typeof data.event === 'string' && data.event) {
      const path = (typeof data.path === 'string' ? data.path : '/').slice(0, 500);
      const eventName = data.event.slice(0, 100);
      const eventData =
        data.data && typeof data.data === 'object' ? JSON.stringify(data.data).slice(0, 1000) : null;

      await env.DB.prepare(
        `INSERT INTO events (ts, day, name, path, data, visitor_hash, is_bot) VALUES (?,?,?,?,?,?,?)`
      )
        .bind(ts, day, eventName, path, eventData, visitorHash, bot)
        .run();

      return new Response(null, { status: 204, headers: corsHeaders(matchedOrigin) });
    }

    const { device, os, browser } = parseUserAgent(ua);

    const query = typeof data.query === 'string' ? data.query : '';
    const qp = new URLSearchParams(query);
    const utmSource = qp.get('utm_source') || null;
    const utmMedium = qp.get('utm_medium') || null;
    const utmCampaign = qp.get('utm_campaign') || null;

    const referrer = typeof data.referrer === 'string' ? data.referrer : '';
    let referrerHost = '';
    try {
      referrerHost = referrer ? new URL(referrer).hostname : '';
    } catch (e) {
      referrerHost = '';
    }
    const trafficSource = classifyTraffic(referrerHost, utmSource, utmMedium, ua);

    const path = (typeof data.path === 'string' ? data.path : '/').slice(0, 500);
    const width = typeof data.width === 'number' ? Math.round(data.width) : null;

    await env.DB.prepare(
      `INSERT INTO hits
        (ts, day, hour, path, referrer, referrer_host, traffic_source, utm_source, utm_medium, utm_campaign, country, device, os, browser, screen_width, visitor_hash, is_bot, pid, last_seen)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    )
      .bind(
        ts,
        day,
        hour,
        path,
        referrer.slice(0, 500),
        referrerHost.slice(0, 200),
        trafficSource,
        utmSource,
        utmMedium,
        utmCampaign,
        country,
        device,
        os,
        browser,
        width,
        visitorHash,
        bot,
        typeof data.pid === 'string' ? data.pid.slice(0, 40) : null,
        ts
      )
      .run();
  } catch (e) {
    // silencio a propósito
  }

  return new Response(null, { status: 204, headers: corsHeaders(matchedOrigin) });
}

const STATS_CACHE = new Map();
const STATS_CACHE_MS = 60 * 1000;

async function handleStats(request, env, url, matchedOrigin) {
  const auth = request.headers.get('Authorization') || '';
  const token = auth.replace(/^Bearer\s+/i, '').trim();

  // .trim() también del lado del secreto guardado — un salto de línea o
  // espacio invisible que se cuele al pegar el valor en el dashboard de
  // Cloudflare no debe tumbar la comparación.
  const expectedToken = (env.STATS_TOKEN || '').trim();
  if (!expectedToken || token !== expectedToken) {
    return json({ error: 'No autorizado' }, 401, matchedOrigin);
  }

  const rangeParam = url.searchParams.get('range') || 'semana';
  const now = new Date();
  const nowTs = Math.floor(now.getTime() / 1000);

  // "1h" es la única ventana móvil que queda. Todo lo demás es un corte de
  // calendario real en hora de Ciudad de México: "hoy"/"semana"/"mes" van
  // desde el inicio del período hasta ahora (siguen sumando y se reinician
  // solos al cruzar la medianoche/lunes/día 1) y "ayer"/"semana_anterior"
  // son períodos ya cerrados (con tope superior), para que nunca se mezclen
  // con el período actual.
  let sinceTs;
  let untilTs = nowTs;
  if (rangeParam === 'hoy') {
    sinceTs = mxTodayStartTs(now);
  } else if (rangeParam === 'ayer') {
    const todayStart = mxTodayStartTs(now);
    sinceTs = todayStart - 86400;
    untilTs = todayStart;
  } else if (rangeParam === 'semana') {
    sinceTs = mxMidnightTs(mxMondayOf(now));
  } else if (rangeParam === 'semana_anterior') {
    const thisMonday = mxMidnightTs(mxMondayOf(now));
    sinceTs = thisMonday - 7 * 86400;
    untilTs = thisMonday;
  } else if (rangeParam === 'mes') {
    sinceTs = mxMidnightTs(mxMonthStart(now));
  } else if (rangeParam === '1h') {
    sinceTs = nowTs - 3600;
  } else if (rangeParam === 'historico') {
    sinceTs = 0;
  } else {
    sinceTs = mxMidnightTs(mxMondayOf(now));
  }

  // Detalle de un referrer: una fila por visita (página, tiempo, scroll...).
  // Incluye las marcadas como bot, con su bandera, para poder revisarlas.
  const detailHost = url.searchParams.get('referrer');
  if (detailHost) {
    try {
      const rows = await env.DB.prepare(
        `SELECT ts, path, duration, scroll, country, device, browser, is_bot FROM hits
         WHERE ts >= ? AND ts < ? AND ${ORIGIN_SQL} = ? ORDER BY ts DESC LIMIT 50`
      )
        .bind(sinceTs, untilTs, detailHost.slice(0, 200))
        .all();
      return json({ referrer: detailHost, visits: rows.results || [] }, 200, matchedOrigin);
    } catch (e) {
      return json({ error: 'Error leyendo la base de datos', detail: String(e) }, 500, matchedOrigin);
    }
  }

  // Detalle de una fuente (ej. "directo"): las páginas a las que llegó esa
  // gente, para saber si tocan el home o un artículo concreto. Solo lectura
  // (cero escrituras), solo humanos, y solo se pide al abrir la fila.
  const detailSource = url.searchParams.get('source');
  if (detailSource) {
    try {
      const rows = await env.DB.prepare(
        `SELECT path, COUNT(*) AS views, ROUND(AVG(duration)) AS avg_duration, ROUND(AVG(scroll)) AS avg_scroll
         FROM hits WHERE ts >= ? AND ts < ? AND is_bot = 0 AND ${SOURCE_SQL} = ?
         GROUP BY path ORDER BY views DESC LIMIT 20`
      )
        .bind(sinceTs, untilTs, detailSource.slice(0, 20))
        .all();
      return json({ source: detailSource, pages: rows.results || [] }, 200, matchedOrigin);
    } catch (e) {
      return json({ error: 'Error leyendo la base de datos', detail: String(e) }, 500, matchedOrigin);
    }
  }

  // Caché en memoria de 60 s por rango: cada carga del panel dispara ~14
  // consultas, varias recorren muchas filas de D1 (el plan gratis tiene tope
  // diario de lecturas). Dentro de ese minuto, refrescar no vuelve a consultar
  // la base. Es de mejor esfuerzo (vive mientras el worker siga caliente); no se
  // usa la Cache API porque no funciona en dominios workers.dev. La
  // autenticación ya ocurrió arriba, así que solo se sirve a quien trae token.
  const cacheKey = rangeParam + '|' + (matchedOrigin || '');
  const hit = STATS_CACHE.get(cacheKey);
  if (hit && Date.now() - hit.at < STATS_CACHE_MS) {
    return json(hit.body, 200, matchedOrigin);
  }

  // Rango en días (hora de México) para la tabla `clicks`, que guarda `day`.
  const sinceDay = mxDay(new Date(sinceTs * 1000));
  const untilDay = mxDay(new Date((untilTs - 1) * 1000));
  const todayDay = mxDay(now);

  try {
    const [
      totals,
      botTotals,
      cumulative,
      byDay,
      topPages,
      sources,
      referrers,
      countries,
      devices,
      osRows,
      browserRows,
      eventTotals,
      preferredSourceByPlacement,
      engagement,
      clicksByBlock,
      clicksTop,
      homeViews,
      todayHits,
      todayEvents,
      todayClicks,
    ] = await Promise.all([
      env.DB.prepare(
        'SELECT COUNT(*) AS views, COUNT(DISTINCT visitor_hash) AS uniques FROM hits WHERE ts >= ? AND ts < ? AND is_bot = 0'
      )
        .bind(sinceTs, untilTs)
        .all(),
      env.DB.prepare('SELECT COUNT(*) AS views FROM hits WHERE ts >= ? AND ts < ? AND is_bot = 1')
        .bind(sinceTs, untilTs)
        .all(),
      env.DB.prepare('SELECT COUNT(*) AS views FROM hits WHERE is_bot = 0').all(),
      env.DB.prepare(
        'SELECT day, COUNT(*) AS views, COUNT(DISTINCT visitor_hash) AS uniques FROM hits WHERE ts >= ? AND ts < ? AND is_bot = 0 GROUP BY day ORDER BY day'
      )
        .bind(sinceTs, untilTs)
        .all(),
      env.DB.prepare(
        `SELECT path, COUNT(*) AS views,
           ROUND(AVG(duration)) AS avg_duration, ROUND(AVG(scroll)) AS avg_scroll
         FROM hits WHERE ts >= ? AND ts < ? AND is_bot = 0 GROUP BY path ORDER BY views DESC LIMIT 20`
      )
        .bind(sinceTs, untilTs)
        .all(),
      env.DB.prepare(
        `SELECT ${SOURCE_SQL} AS traffic_source, COUNT(*) AS views FROM hits
         WHERE ts >= ? AND ts < ? AND is_bot = 0 GROUP BY 1 ORDER BY views DESC`
      )
        .bind(sinceTs, untilTs)
        .all(),
      env.DB.prepare(
        `SELECT ${ORIGIN_SQL} AS referrer_host, COUNT(*) AS views FROM hits
         WHERE ts >= ? AND ts < ? AND is_bot = 0 AND ${ORIGIN_SQL} != '' GROUP BY 1 ORDER BY views DESC LIMIT 15`
      )
        .bind(sinceTs, untilTs)
        .all(),
      env.DB.prepare(
        'SELECT country, COUNT(*) AS views FROM hits WHERE ts >= ? AND ts < ? AND is_bot = 0 GROUP BY country ORDER BY views DESC LIMIT 20'
      )
        .bind(sinceTs, untilTs)
        .all(),
      env.DB.prepare(
        'SELECT device, COUNT(*) AS views FROM hits WHERE ts >= ? AND ts < ? AND is_bot = 0 GROUP BY device ORDER BY views DESC'
      )
        .bind(sinceTs, untilTs)
        .all(),
      env.DB.prepare(
        'SELECT os, COUNT(*) AS views FROM hits WHERE ts >= ? AND ts < ? AND is_bot = 0 GROUP BY os ORDER BY views DESC'
      )
        .bind(sinceTs, untilTs)
        .all(),
      env.DB.prepare(
        'SELECT browser, COUNT(*) AS views FROM hits WHERE ts >= ? AND ts < ? AND is_bot = 0 GROUP BY browser ORDER BY views DESC'
      )
        .bind(sinceTs, untilTs)
        .all(),
      env.DB.prepare(
        'SELECT name, COUNT(*) AS count FROM events WHERE ts >= ? AND ts < ? AND is_bot = 0 GROUP BY name ORDER BY count DESC'
      )
        .bind(sinceTs, untilTs)
        .all(),
      env.DB.prepare(
        `SELECT json_extract(data, '$.placement') AS placement, COUNT(*) AS count FROM events
         WHERE ts >= ? AND ts < ? AND is_bot = 0 AND name = 'preferred-source-click' GROUP BY placement ORDER BY count DESC`
      )
        .bind(sinceTs, untilTs)
        .all(),
      // Duración y scroll: solo filas con latido (las vistas anteriores a esta
      // función y las que cerraron antes del primer reporte quedan fuera).
      env.DB.prepare(
        `SELECT COUNT(duration) AS measured, ROUND(AVG(duration)) AS avg_duration, ROUND(AVG(scroll)) AS avg_scroll,
                SUM(CASE WHEN duration >= 30 THEN 1 ELSE 0 END) AS read_30s,
                SUM(CASE WHEN duration < 10 THEN 1 ELSE 0 END) AS under_10s
         FROM hits WHERE ts >= ? AND ts < ? AND is_bot = 0 AND duration IS NOT NULL`
      )
        .bind(sinceTs, untilTs)
        .all(),
      // Clics: la tabla es agregada y diminuta (una fila por día/dispositivo/
      // bloque/destino). El rango se traduce a días en hora de México.
      env.DB.prepare(
        `SELECT blk, SUM(n) AS clicks,
                SUM(CASE WHEN dev = 'd' THEN n ELSE 0 END) AS desktop,
                SUM(CASE WHEN dev = 'm' THEN n ELSE 0 END) AS mobile
         FROM clicks WHERE day >= ? AND day <= ? GROUP BY blk ORDER BY clicks DESC`
      )
        .bind(sinceDay, untilDay)
        .all(),
      env.DB.prepare(
        `SELECT blk, target, SUM(n) AS clicks FROM clicks WHERE day >= ? AND day <= ?
         GROUP BY blk, target ORDER BY clicks DESC LIMIT 30`
      )
        .bind(sinceDay, untilDay)
        .all(),
      // Vistas humanas del home en el rango: sirven de denominador para los clics.
      env.DB.prepare(`SELECT COUNT(*) AS views FROM hits WHERE ts >= ? AND ts < ? AND is_bot = 0 AND path = '/'`)
        .bind(sinceTs, untilTs)
        .all(),
      // Consumo de HOY (hora de México), sin importar el rango elegido.
      env.DB.prepare(
        `SELECT COUNT(*) AS hits, COALESCE(SUM(is_bot), 0) AS bots,
                COALESCE(SUM(CASE WHEN duration IS NOT NULL THEN 1 + duration / 30 ELSE 0 END), 0) AS pings
         FROM hits WHERE day = ?`
      )
        .bind(todayDay)
        .all(),
      env.DB.prepare('SELECT COUNT(*) AS n FROM events WHERE day = ?').bind(todayDay).all(),
      env.DB.prepare('SELECT COALESCE(SUM(n), 0) AS n FROM clicks WHERE day = ?').bind(todayDay).all(),
    ]);

    // Con .all() cada resultado trae meta.rows_read: sumarlas da el costo REAL
    // en lecturas de D1 de esta carga del panel (el tope gratis es 5M al día).
    const allResults = [
      totals, botTotals, cumulative, byDay, topPages, sources, referrers, countries, devices, osRows,
      browserRows, eventTotals, preferredSourceByPlacement, engagement, clicksByBlock, clicksTop,
      homeViews, todayHits, todayEvents, todayClicks,
    ];
    const rowsRead = allResults.reduce((acc, r) => acc + ((r && r.meta && r.meta.rows_read) || 0), 0);
    const first = (r) => (r && r.results && r.results[0]) || {};
    const t = first(totals), bt = first(botTotals), cu = first(cumulative), eg = first(engagement);
    const th = first(todayHits);
    const todayEv = first(todayEvents).n || 0;
    const todayCl = first(todayClicks).n || 0;

    // Estimación de lo consumido HOY. Cada fila en `hits` cuesta ~7 escrituras
    // (la fila + 6 índices); cada latido, ~2; cada evento, ~3; cada clic, 1.
    // Peticiones al Worker = vistas + latidos + eventos (los clics viajan
    // dentro de un latido). El conteo de latidos se deduce de la duración
    // medida, así que es una estimación, no una lectura exacta.
    const estWrites = (th.hits || 0) * 7 + Math.round(th.pings || 0) * 2 + todayEv * 3 + todayCl;
    const estRequests = (th.hits || 0) + Math.round(th.pings || 0) + todayEv;

    const body = {
        range: rangeParam,
        totals: { views: t.views || 0, uniques: t.uniques || 0 },
        bot_views: bt.views || 0,
        cumulative_views: cu.views || 0,
        clicks: {
          by_block: clicksByBlock.results || [],
          top_targets: clicksTop.results || [],
          home_views: first(homeViews).views || 0,
        },
        usage: {
          day: todayDay,
          est_writes: estWrites,
          est_requests: estRequests,
          hits_today: th.hits || 0,
          bots_today: th.bots || 0,
          rows_read_this_load: rowsRead,
          limits: { writes: 100000, reads: 5000000, requests: 100000 },
        },
        by_day: byDay.results || [],
        top_pages: topPages.results || [],
        sources: sources.results || [],
        referrers: referrers.results || [],
        countries: countries.results || [],
        devices: devices.results || [],
        os: osRows.results || [],
        browsers: browserRows.results || [],
        events: eventTotals.results || [],
        preferred_source_by_placement: preferredSourceByPlacement.results || [],
        engagement: {
          measured: eg.measured || 0,
          avg_duration: eg.avg_duration ?? null,
          avg_scroll: eg.avg_scroll ?? null,
          read_30s: eg.read_30s || 0,
          under_10s: eg.under_10s || 0,
        },
    };
    STATS_CACHE.set(cacheKey, { at: Date.now(), body });
    return json(body, 200, matchedOrigin);
  } catch (e) {
    return json({ error: 'Error leyendo la base de datos', detail: String(e) }, 500, matchedOrigin);
  }
}

// --- utilidades ---

async function hashVisitor(salt, day, ip, ua) {
  const enc = new TextEncoder();
  const data = enc.encode(salt + '|' + day + '|' + ip + '|' + ua);
  const digest = await crypto.subtle.digest('SHA-256', data);
  const bytes = Array.from(new Uint8Array(digest));
  const hex = bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
  return hex.slice(0, 16);
}

function parseUserAgent(ua) {
  ua = ua || '';

  const isTablet = /iPad|Tablet(?!.*Mobile)/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua));
  const isMobile = !isTablet && /Mobi|iPhone|iPod|Android/i.test(ua);
  const device = isTablet ? 'tablet' : isMobile ? 'mobile' : 'desktop';

  let os = 'Otro';
  if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  let browser = 'Otro';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/OPR\/|Opera/i.test(ua)) browser = 'Opera';
  else if (/CriOS/i.test(ua)) browser = 'Chrome';
  else if (/FxiOS/i.test(ua)) browser = 'Firefox';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) browser = 'Chrome';
  else if (/Safari\//i.test(ua) && /Version\//i.test(ua)) browser = 'Safari';

  return { device, os, browser };
}

// Navegadores dentro de apps (Instagram, Facebook, etc.) casi nunca mandan
// referrer, pero el User-Agent delata de dónde vienen: sin esto caerían en
// "directo" cuando en realidad son redes sociales.
const IN_APP_RE = /FBAN|FBAV|FB_IAB|Instagram|Twitter|LinkedInApp|Snapchat|Pinterest|TikTok|musical_ly|BytedanceWebview/i;

function classifyTraffic(referrerHost, utmSource, utmMedium, ua) {
  if (AI_RE.test(referrerHost || '') || AI_RE.test(utmSource || '')) return 'ia';
  if (utmMedium) {
    const m = utmMedium.toLowerCase();
    if (m.indexOf('social') !== -1) return 'social';
    if (m.indexOf('cpc') !== -1 || m.indexOf('paid') !== -1 || m.indexOf('ppc') !== -1) return 'referral';
    if (m.indexOf('email') !== -1) return 'referral';
  }
  if (utmSource) return 'referral';
  if (!referrerHost) return IN_APP_RE.test(ua || '') ? 'social' : 'directo';
  // Navegación entre páginas del propio sitio: no es "directo" (nadie llegó
  // escribiendo la URL), es alguien que ya estaba aquí.
  if (referrerHost.indexOf('glitchmental.com') !== -1) return 'interno';
  if (SEARCH_HOST_RE.test(referrerHost)) return 'busqueda';
  if (SOCIAL_HOST_RE.test(referrerHost)) return 'social';
  return 'referral';
}

function corsHeaders(origin) {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  };
}

function json(obj, status, origin) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { ...corsHeaders(origin), 'Content-Type': 'application/json' },
  });
}
