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

// Festivos NACIONALES por país, ya con los traslados aplicados (m-d, mes base 1).
// Verificados 2026-12-14 contra BOE (13 oct 2026, España), Ley Emiliani + Ley 2578 de 2026 (Colombia),
// Ley 27.399 (Argentina; el decreto 2027 aún no estaba publicado) y LFT art. 74 (México).
// Cada comunidad, estado o provincia suma festivos propios que NO se incluyen.
// OJO: son datos de 2027. Para otro año hay que cargar sus propias fechas.
const PAISES = [
  { id: 'mx', nombre: 'México', color: '#2f6fe0', colorClaro: '#0066ff' },
  { id: 'es', nombre: 'España', color: '#ef4c55', colorClaro: '#d6333a' },
  { id: 'co', nombre: 'Colombia', color: '#f5b301', colorClaro: '#e09b00' },
  { id: 'ar', nombre: 'Argentina', color: '#1fc2ad', colorClaro: '#10a08e' },
];
const FESTIVOS_POR_ANIO = {
  2027: {
    mx: ['1-1', '2-1', '3-15', '5-1', '9-16', '11-15', '12-25'],
    es: ['1-1', '1-6', '3-26', '5-1', '8-15', '10-12', '11-1', '12-6', '12-8', '12-25'],
    co: ['1-1', '1-11', '3-22', '3-25', '3-26', '5-1', '5-10', '5-31', '6-7', '7-5', '7-12', '7-20', '8-7', '8-16', '10-18', '11-1', '11-15', '12-8', '12-25'],
    ar: ['1-1', '2-8', '2-9', '3-24', '3-26', '4-2', '5-1', '5-25', '6-20', '6-21', '7-9', '8-16', '10-11', '11-20', '12-8', '12-25'],
  },
};
const DATOS = FESTIVOS_POR_ANIO[YEAR];
if (!DATOS) throw new Error(`No hay festivos cargados para ${YEAR}: agrégalos en FESTIVOS_POR_ANIO.`);
const festivosDe = (m, d) => PAISES.filter((p) => DATOS[p.id].includes(`${m + 1}-${d}`));

function mes(m) {
  const offset = new Date(YEAR, m, 1).getDay();
  const n = new Date(YEAR, m + 1, 0).getDate();
  let celdas = DIAS.map((d, i) => `<i class="dw${i === 0 ? ' dom' : ''}">${d}</i>`).join('');
  for (let i = 0; i < offset; i++) celdas += '<i></i>';
  for (let d = 1; d <= n; d++) {
    const dom = (offset + d - 1) % 7 === 0;
    const f = festivosDe(m, d);
    const puntos = f.map((p) => `<u class="p-${p.id}"></u>`).join('');
    celdas += `<i class="${[dom ? 'dom' : '', f.length ? 'fest' : ''].join(' ').trim()}">${d}${puntos ? `<span class="pts">${puntos}</span>` : ''}</i>`;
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
const leyenda = (clave) => `<span class="leyenda"><em style="font-style:normal">Festivos nacionales:</em>${PAISES.map((p) => `<span style="--c:${p[clave]}">${p.nombre}</span>`).join('')}</span>`;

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
.dias i.fest{color:var(--tf);font-weight:600}
.pts{position:absolute;left:0;right:0;bottom:var(--pb);display:flex;justify-content:center;gap:var(--pg)}
.pts u{display:block;width:var(--pd);height:var(--pd);border-radius:50%}
.leyenda{color:var(--f);display:flex;align-items:center;gap:1.6em;white-space:nowrap}
.leyenda span{display:inline-flex;align-items:center;gap:.5em}
.leyenda span::before{content:'';width:.8em;height:.8em;border-radius:50%;background:var(--c)}
`;

const coloresCss = (clave) => PAISES.map((p) => `.p-${p.id}{background:${p[clave]}}`).join('');
const DARK = `--bg:#0a0b0f;--g:#eef0f4;--m:#4d94ff;--mx:#6b7180;--h:#eef0f4;--t:#dfe3ec;--f:#6b7180;--tf:#ffffff;`;
const LIGHT = `--bg:#ffffff;--g:#14161c;--m:#0066ff;--mx:#8891a0;--h:#14161c;--t:#2a2f3a;--f:#8891a0;--tf:#14161c;`;

const fondoOscuro = `background:radial-gradient(ellipse 70% 55% at 50% 0%,#0d2147 0%,#0a0b0f 70%);`;

const escritorio = `<!doctype html><meta charset="utf-8"><style>${FONTS}${BASE}
:root{${DARK}${coloresCss('color')}--pb:4px;--pg:6px;--pd:13px}
body{${fondoOscuro}background-color:var(--bg);width:3840px;height:2160px;padding:110px 190px 90px;display:flex;flex-direction:column}
.top{display:flex;align-items:baseline;justify-content:space-between;margin-bottom:70px}
.top .anio{font-family:'Fraunces',serif;font-weight:600;font-size:200px;line-height:1;color:var(--h);letter-spacing:-.02em}
.top .logo{font-size:92px}
.grid{flex:1;display:grid;grid-template-columns:repeat(4,1fr);grid-template-rows:repeat(3,1fr);gap:50px 100px}
.mes h2{font-size:58px;margin-bottom:18px}
.dias i{font-size:40px;aspect-ratio:auto;height:63px;padding-bottom:9px}
.dias i.dw{font-size:30px;height:54px}
.pie{display:flex;justify-content:space-between;margin-top:30px;font-size:34px;color:var(--f)}
</style><body><div class="top"><div class="anio">${YEAR}</div>${logo}</div><div class="grid">${meses}</div><div class="pie">${leyenda('color')}<span>glitchmental.com</span></div></body>`;

const celular = `<!doctype html><meta charset="utf-8"><style>${FONTS}${BASE}
:root{${DARK}${coloresCss('color')}--pb:3px;--pg:4px;--pd:10px}
body{${fondoOscuro}background-color:var(--bg);width:1290px;height:2796px;padding:520px 70px 150px;display:flex;flex-direction:column}
.top{display:flex;align-items:baseline;justify-content:space-between;margin-bottom:56px}
.top .anio{font-family:'Fraunces',serif;font-weight:600;font-size:130px;line-height:1;color:var(--h);letter-spacing:-.02em}
.top .logo{font-size:56px}
.grid{flex:1;display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:repeat(4,auto);gap:64px 44px;align-content:start}
.mes h2{font-size:41px;margin-bottom:12px}
.dias i{font-size:27px;aspect-ratio:auto;height:54px;padding-bottom:7px}
.dias i.dw{font-size:20px;height:38px}
.pie{display:flex;justify-content:space-between;margin-top:30px;font-size:21px;color:var(--f)}
.pie .leyenda{gap:1.1em}
</style><body><div class="top"><div class="anio">${YEAR}</div>${logo}</div><div class="grid">${meses}</div><div class="pie">${leyenda('color')}<span>glitchmental.com</span></div></body>`;

const pdf = `<!doctype html><meta charset="utf-8"><style>@page{size:11in 8.5in;margin:0}${FONTS}${BASE}
:root{${LIGHT}${coloresCss('colorClaro')}--pb:1pt;--pg:1.6pt;--pd:4.2pt}
body{background:#fff;width:11in;height:8.5in;padding:.5in .6in .4in;display:flex;flex-direction:column}
.top{display:flex;align-items:baseline;justify-content:space-between;margin-bottom:.22in;border-bottom:1px solid #e4e6eb;padding-bottom:.14in}
.top .anio{font-family:'Fraunces',serif;font-weight:600;font-size:46pt;line-height:1;color:var(--h)}
.top .logo{font-size:26pt}
.grid{flex:1;display:grid;grid-template-columns:repeat(4,1fr);grid-template-rows:repeat(3,1fr);gap:.12in .32in}
.mes h2{font-size:13pt;margin-bottom:4pt}
.dias i{font-size:9pt;aspect-ratio:auto;height:.235in;padding-bottom:2.2pt}
.dias i.dw{font-size:7pt;height:.2in}
.pie{display:flex;justify-content:space-between;margin-top:.08in;font-size:8pt;color:var(--f)}
</style><body><div class="top"><div class="anio">${YEAR}</div>${logo}</div><div class="grid">${meses}</div><div class="pie">${leyenda('colorClaro')}<span>glitchmental.com</span></div></body>`;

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
