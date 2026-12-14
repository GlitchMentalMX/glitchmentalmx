// Genera el calendario de regalo de /descargas/ (PNG celular, PNG escritorio, PDF carta)
// con Chrome headless, usando las mismas fuentes y colores del sitio (logo incluido,
// armado con texto en Fraunces 600, igual que el header).
//   uso: node scripts/generar-calendario.mjs [año]     (por defecto 2027)
// Salida: public/descargas/calendario-<año>/  (fuera de public/images: el prebuild no lo toca)
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(import.meta.dirname, '..');
const YEAR = Number(process.argv[2] ?? 2027);
const OUT = path.join(ROOT, 'public', 'descargas', `calendario-${YEAR}`);
const TMP = process.env.CAL_TMP ?? path.join(ROOT, 'node_modules', '.cache', 'calendario');
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
mkdirSync(OUT, { recursive: true });
mkdirSync(TMP, { recursive: true });

const MESES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
const DIAS = ['D','L','M','M','J','V','S'];

// Días de descanso obligatorio (Ley Federal del Trabajo, art. 74). El 1 de dic de
// cada 6 años (2024, 2030…) no cae en 2027.
function nthMonday(m, n) {
  const first = new Date(YEAR, m, 1).getDay();
  return 1 + ((8 - first) % 7) + 7 * (n - 1);
}
const festivos = new Set([
  `0-1`, `1-${nthMonday(1, 1)}`, `2-${nthMonday(2, 3)}`, `4-1`, `8-16`, `10-${nthMonday(10, 3)}`, `11-25`,
]);

function mes(m) {
  const offset = new Date(YEAR, m, 1).getDay();
  const n = new Date(YEAR, m + 1, 0).getDate();
  let celdas = DIAS.map((d, i) => `<i class="dw${i === 0 ? ' dom' : ''}">${d}</i>`).join('');
  for (let i = 0; i < offset; i++) celdas += '<i></i>';
  for (let d = 1; d <= n; d++) {
    const dom = (offset + d - 1) % 7 === 0;
    const fest = festivos.has(`${m}-${d}`);
    celdas += `<i class="${[dom ? 'dom' : '', fest ? 'fest' : ''].join(' ').trim()}">${d}</i>`;
  }
  return `<section class="mes"><h2>${MESES[m]}</h2><div class="dias">${celdas}</div></section>`;
}
const meses = Array.from({ length: 12 }, (_, m) => mes(m)).join('');

const fuente = (f) => pathToFileURL(path.join(ROOT, 'node_modules', f)).href;
const FONTS = `
@font-face{font-family:'Fraunces';src:url('${fuente('@fontsource-variable/fraunces/files/fraunces-latin-wght-normal.woff2')}');font-weight:100 900}
@font-face{font-family:'Inter';src:url('${fuente('@fontsource/inter/files/inter-latin-400-normal.woff')}');font-weight:400}
@font-face{font-family:'Inter';src:url('${fuente('@fontsource/inter/files/inter-latin-600-normal.woff')}');font-weight:600}`;

const logo = `<span class="logo"><b class="g">glitch</b><b class="m">Mental</b><sup>MX</sup></span>`;
const LEYENDA = 'Día festivo oficial en México';

const BASE = `
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:100%;height:100%}
body{font-family:'Inter',sans-serif;-webkit-font-smoothing:antialiased}
.logo{font-family:'Fraunces',Georgia,serif;font-weight:600;letter-spacing:-.01em;white-space:nowrap}
.logo .g{color:var(--g);font-weight:600}.logo .m{color:var(--m);font-weight:600}
.logo sup{color:var(--mx);font-size:.58em;vertical-align:super;margin-left:.04em;font-weight:600}
.mes h2{font-family:'Fraunces',Georgia,serif;font-weight:600;color:var(--h)}
.dias{display:grid;grid-template-columns:repeat(7,1fr);font-variant-numeric:tabular-nums;text-align:center}
.dias i{font-style:normal;color:var(--t);display:flex;align-items:center;justify-content:center;aspect-ratio:1/1;position:relative}
.dias i.dw{color:var(--f);font-weight:600;aspect-ratio:auto}
.dias i.dom{color:var(--f)}
.dias i.fest{color:var(--fc);font-weight:600}
.dias i.fest::before{content:'';position:absolute;top:6%;left:50%;height:88%;aspect-ratio:1/1;transform:translateX(-50%);border-radius:50%;background:var(--fb);z-index:0}
.dias i.fest{z-index:1}
.leyenda{color:var(--f);display:flex;align-items:center;gap:.6em}
.leyenda::before{content:'';width:.9em;height:.9em;border-radius:50%;background:var(--fb);display:inline-block}
`;

const DARK = `--bg:#0a0b0f;--g:#eef0f4;--m:#4d94ff;--mx:#6b7180;--h:#eef0f4;--t:#dfe3ec;--f:#6b7180;--fc:#ffffff;--fb:#2f6fe0;`;
const LIGHT = `--bg:#ffffff;--g:#14161c;--m:#0066ff;--mx:#8891a0;--h:#14161c;--t:#2a2f3a;--f:#8891a0;--fc:#ffffff;--fb:#0066ff;`;

const fondoOscuro = `background:radial-gradient(ellipse 70% 55% at 50% 0%,#0d2147 0%,#0a0b0f 70%);`;

const escritorio = `<!doctype html><meta charset="utf-8"><style>${FONTS}${BASE}
:root{${DARK}}
body{${fondoOscuro}background-color:var(--bg);width:3840px;height:2160px;padding:110px 190px 90px;display:flex;flex-direction:column}
.top{display:flex;align-items:baseline;justify-content:space-between;margin-bottom:70px}
.top .anio{font-family:'Fraunces',serif;font-weight:600;font-size:200px;line-height:1;color:var(--h);letter-spacing:-.02em}
.top .logo{font-size:92px}
.grid{flex:1;display:grid;grid-template-columns:repeat(4,1fr);grid-template-rows:repeat(3,1fr);gap:50px 100px}
.mes h2{font-size:58px;margin-bottom:18px}
.dias i{font-size:40px;aspect-ratio:auto;height:60px}
.dias i.dw{font-size:30px;height:54px}
.pie{display:flex;justify-content:space-between;margin-top:30px;font-size:34px;color:var(--f)}
</style><body><div class="top"><div class="anio">${YEAR}</div>${logo}</div><div class="grid">${meses}</div><div class="pie"><span class="leyenda">${LEYENDA}</span><span>glitchmental.com</span></div></body>`;

const celular = `<!doctype html><meta charset="utf-8"><style>${FONTS}${BASE}
:root{${DARK}}
body{${fondoOscuro}background-color:var(--bg);width:1290px;height:2796px;padding:520px 70px 150px;display:flex;flex-direction:column}
.top{display:flex;align-items:baseline;justify-content:space-between;margin-bottom:56px}
.top .anio{font-family:'Fraunces',serif;font-weight:600;font-size:130px;line-height:1;color:var(--h);letter-spacing:-.02em}
.top .logo{font-size:56px}
.grid{flex:1;display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:repeat(4,auto);gap:64px 44px;align-content:start}
.mes h2{font-size:41px;margin-bottom:12px}
.dias i{font-size:27px;aspect-ratio:auto;height:48px}
.dias i.dw{font-size:20px;height:38px}
.pie{display:flex;justify-content:space-between;margin-top:30px;font-size:24px;color:var(--f)}
</style><body><div class="top"><div class="anio">${YEAR}</div>${logo}</div><div class="grid">${meses}</div><div class="pie"><span class="leyenda">${LEYENDA}</span><span>glitchmental.com</span></div></body>`;

const pdf = `<!doctype html><meta charset="utf-8"><style>@page{size:11in 8.5in;margin:0}${FONTS}${BASE}
:root{${LIGHT}}
body{background:#fff;width:11in;height:8.5in;padding:.5in .6in .4in;display:flex;flex-direction:column}
.top{display:flex;align-items:baseline;justify-content:space-between;margin-bottom:.22in;border-bottom:1px solid #e4e6eb;padding-bottom:.14in}
.top .anio{font-family:'Fraunces',serif;font-weight:600;font-size:46pt;line-height:1;color:var(--h)}
.top .logo{font-size:26pt}
.grid{flex:1;display:grid;grid-template-columns:repeat(4,1fr);grid-template-rows:repeat(3,1fr);gap:.12in .32in}
.mes h2{font-size:13pt;margin-bottom:4pt}
.dias i{font-size:9pt;aspect-ratio:auto;height:.22in}
.dias i.dw{font-size:7pt;height:.2in}
.pie{display:flex;justify-content:space-between;margin-top:.08in;font-size:8pt;color:var(--f)}
</style><body><div class="top"><div class="anio">${YEAR}</div>${logo}</div><div class="grid">${meses}</div><div class="pie"><span class="leyenda">${LEYENDA}</span><span>glitchmental.com</span></div></body>`;

const archivos = {
  escritorio: [escritorio, 3840, 2160, `glitchmentalmx-calendario-${YEAR}-escritorio.png`],
  celular: [celular, 1290, 2796, `glitchmentalmx-calendario-${YEAR}-celular.png`],
};
for (const [k, [html, w, h, salida]] of Object.entries(archivos)) {
  const f = path.join(TMP, `${k}.html`);
  writeFileSync(f, html);
  execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
    `--window-size=${w},${h}`, '--virtual-time-budget=4000', `--screenshot=${path.join(OUT, salida)}`, pathToFileURL(f).href], { stdio: 'ignore' });
}
const fp = path.join(TMP, 'pdf.html');
writeFileSync(fp, pdf);
execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--no-pdf-header-footer', '--virtual-time-budget=4000',
  `--print-to-pdf=${path.join(OUT, `glitchmentalmx-calendario-${YEAR}-imprimible.pdf`)}`, pathToFileURL(fp).href], { stdio: 'ignore' });
// Vistas previas ligeras para la página (webp) — el PDF se previsualiza con una captura de su propio HTML.
const vistaPdf = path.join(TMP, 'vista-pdf.png');
execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1.5', '--window-size=1056,816',
  '--virtual-time-budget=4000', `--screenshot=${vistaPdf}`, pathToFileURL(fp).href], { stdio: 'ignore' });
await sharp(path.join(OUT, archivos.celular[3])).resize({ width: 640 }).webp({ quality: 85 }).toFile(path.join(OUT, 'vista-celular.webp'));
await sharp(path.join(OUT, archivos.escritorio[3])).resize({ width: 1200 }).webp({ quality: 85 }).toFile(path.join(OUT, 'vista-escritorio.webp'));
await sharp(vistaPdf).resize({ width: 1200 }).webp({ quality: 85 }).toFile(path.join(OUT, 'vista-pdf.webp'));
console.log('listo →', OUT);
