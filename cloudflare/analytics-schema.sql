-- Schema de analytics-worker.js — pegar completo en la consola de D1
-- (Cloudflare Dashboard -> Workers & Pages -> D1 -> tu base de datos -> Console).
-- Una sola tabla, sin resúmenes/rollups por ahora.

CREATE TABLE IF NOT EXISTS hits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts INTEGER NOT NULL,              -- unix timestamp, segundos
  day TEXT NOT NULL,                -- 'YYYY-MM-DD' (UTC), para agrupar rápido
  hour INTEGER NOT NULL,            -- 0-23 (UTC)
  path TEXT NOT NULL,
  referrer TEXT,
  referrer_host TEXT,
  traffic_source TEXT NOT NULL,     -- busqueda | social | referral | directo | ia | interno
  utm_source TEXT,
  utm_medium TEXT,
  utm_campaign TEXT,
  country TEXT,                     -- código de 2 letras (MX, US, ES...) o XX
  device TEXT,                      -- desktop | mobile | tablet
  os TEXT,
  browser TEXT,
  screen_width INTEGER,
  visitor_hash TEXT NOT NULL,       -- rota cada día, nunca guarda IP
  is_bot INTEGER NOT NULL DEFAULT 0,
  pid TEXT,                         -- id aleatorio de ESTA vista (no persiste, no es del visitante)
  duration INTEGER,                 -- segundos con la pestaña visible
  scroll INTEGER,                   -- % máximo de scroll alcanzado (0-100)
  last_seen INTEGER                 -- unix ts del último latido (para "ahora")
);

CREATE INDEX IF NOT EXISTS idx_hits_day ON hits(day);
CREATE INDEX IF NOT EXISTS idx_hits_ts ON hits(ts);
CREATE INDEX IF NOT EXISTS idx_hits_bot ON hits(is_bot);
CREATE INDEX IF NOT EXISTS idx_hits_path ON hits(path);
CREATE INDEX IF NOT EXISTS idx_hits_pid ON hits(pid);
CREATE INDEX IF NOT EXISTS idx_hits_last_seen ON hits(last_seen);

-- Eventos custom (clics, no vistas de página) — tabla aparte de `hits` para
-- no forzar columnas de pageview (referrer, utm, país, etc.) en algo que no
-- las tiene. Primer uso: el botón "Fuentes preferidas" de Google.
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts INTEGER NOT NULL,
  day TEXT NOT NULL,
  name TEXT NOT NULL,               -- ej. 'preferred-source-click'
  path TEXT NOT NULL,
  data TEXT,                        -- JSON string con detalle extra (ej. {"placement":"footer"})
  visitor_hash TEXT NOT NULL,
  is_bot INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_events_day ON events(day);
CREATE INDEX IF NOT EXISTS idx_events_name ON events(name);

-- Clics por bloque (home, menú, footer, módulos de artículo). TABLA AGREGADA:
-- un contador por día / dispositivo / bloque / destino. No guarda visitante,
-- IP ni página de origen, y no crece con el tráfico (solo con las
-- combinaciones distintas). Sin índices extra: cada clic cuesta 1 fila escrita.
-- dev: d = escritorio, m = móvil, t = tablet.
CREATE TABLE IF NOT EXISTS clicks (
  day TEXT NOT NULL,                -- 'YYYY-MM-DD' (hora de México)
  dev TEXT NOT NULL,
  blk TEXT NOT NULL,                -- ej. 'home-panel', 'menu', 'articulo-relacionados'
  target TEXT NOT NULL,             -- ruta interna ('/series/') o 'ext:dominio.com'
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, dev, blk, target)
) WITHOUT ROWID;
