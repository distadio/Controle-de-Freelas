// Gera um projeto HyperFrames por vídeo a partir de uma definição simples.
// Uso: node montar.mjs <id>   (as definições ficam em videos.mjs)
import fs from 'node:fs';
import path from 'node:path';
import { VIDEOS } from './videos.mjs';

const AQUI = path.dirname(new URL(import.meta.url).pathname);
const REPO = path.resolve(AQUI, '../../../..');
const CLIPS = path.join(AQUI, '../../gravacoes');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
// "Texto com *destaque*" -> span amarelo
const rico = (s) => esc(s).replace(/\*([^*]+)\*/g, '<span class="am">$1</span>');

export function montar(id) {
  const v = VIDEOS[id];
  if (!v) throw new Error('vídeo desconhecido: ' + id);
  const dir = path.join(AQUI, 'proj', id);
  fs.mkdirSync(path.join(dir, 'assets'), { recursive: true });
  const copia = (de, nome) => { const para = path.join(dir, 'assets', nome); if (!fs.existsSync(para) || fs.statSync(para).mtimeMs < fs.statSync(de).mtimeMs) fs.copyFileSync(de, para); };
  copia(path.join(REPO, 'node_modules/@fontsource/bebas-neue/files/bebas-neue-latin-400-normal.woff2'), 'bebas.woff2');
  copia(path.join(REPO, 'src/assets/fonts/oswald-latin-600-normal.woff2'), 'oswald600.woff2');
  copia(path.join(REPO, 'public/icons/icon-512.png'), 'icone.png');
  copia(path.join(REPO, 'public/marca/olho.png'), 'olho.png');
  copia(path.join(REPO, 'public/marca/pulo-do-gato-vertical-branco.png'), 'pulodogato.png');

  // ---- linha do tempo ----
  const HOOK = v.hook ? (v.hookDur ?? 2.6) : 0;
  const FIM = v.fimDur ?? 3.4;
  let t = HOOK;
  const videos = [], titulos = [], legendas = [], zooms = [];
  v.cenas.forEach((c, i) => {
    copia(path.join(CLIPS, 'app-' + c.clip + '.mp4'), c.clip + '.mp4');
    const rate = c.rate ?? 1;
    const dur = (c.ate - c.de) / rate;
    videos.push({ i, src: `assets/${c.clip}.mp4`, start: t, dur, de: c.de, rate });
    if (c.titulo) titulos.push({ i, start: t, dur, titulo: c.titulo, sobre: c.sobre });
    (c.legendas || []).forEach((l, k) => legendas.push({ id: `l${i}_${k}`, start: t + (l.t - c.de) / rate, dur: l.dur ?? 2.2, texto: l.texto, lado: l.lado ?? (k % 2 ? 'dir' : 'esq'), y: Math.min(l.y ?? 1180, 1390) }));
    (c.zooms || []).forEach((z) => zooms.push({ start: t + (z.t - c.de) / rate, dur: z.dur ?? 1.6, escala: z.escala ?? 1.35, oy: z.oy ?? 50, ox: z.ox ?? 50 }));
    t += dur;
  });
  const TELEFONE_FIM = t;
  const TOTAL = +(t + FIM).toFixed(3);

  const css = `
@font-face { font-family: "Bebas Neue"; src: url("assets/bebas.woff2") format("woff2"); font-display: block; }
@font-face { font-family: "Oswald"; font-weight: 600; src: url("assets/oswald600.woff2") format("woff2"); font-display: block; }
* { box-sizing: border-box; }
html, body { margin: 0; width: 1080px; height: 1920px; overflow: hidden; background: #070707; }
#root { position: relative; width: 100%; height: 100%; overflow: hidden; background: #070707; color: #fff7e0; font-family: system-ui, sans-serif; }
.fundo { position: absolute; inset: 0; background: linear-gradient(180deg, #050505 0%, #0d0d0d 42%, #1a1303 78%, #2b1d00 100%); }
.feixe { position: absolute; top: -60px; width: 520px; height: 2100px; transform-origin: 50% 0; opacity: .5; }
.feixe.f1 { left: -140px; background: linear-gradient(180deg, rgba(255,157,0,.55), rgba(255,157,0,0) 78%); clip-path: polygon(44% 0, 56% 0, 100% 100%, 0 100%); }
.feixe.f2 { left: 250px; background: linear-gradient(180deg, rgba(255,210,74,.42), rgba(255,210,74,0) 80%); clip-path: polygon(45% 0, 55% 0, 96% 100%, 4% 100%); }
.feixe.f3 { left: 700px; background: linear-gradient(180deg, rgba(255,191,5,.5), rgba(255,191,5,0) 78%); clip-path: polygon(44% 0, 56% 0, 100% 100%, 0 100%); }
.vinheta { position: absolute; inset: 0; background: radial-gradient(ellipse at 50% 46%, rgba(0,0,0,0) 38%, rgba(0,0,0,.72) 100%); }
.am { color: #ffbf05; }
.clip { position: absolute; }
/* gancho */
.gancho { inset: 0; display: flex; flex-direction: column; justify-content: center; padding: 0 84px 120px; }
.gancho .sel { font: 700 34px/1 system-ui, sans-serif; letter-spacing: .3em; text-transform: uppercase; color: #ffbf05; margin: 0 0 36px; }
.gancho .lin { font: 400 ${v.hookTam ?? 176}px/0.92 "Bebas Neue", sans-serif; letter-spacing: .01em; margin: 0; display: block; }
.gancho .lin .am { text-shadow: 0 0 44px rgba(255,191,5,.45); }
/* telefone */
#tel { position: absolute; left: 230px; top: 440px; width: 620px; height: 1309px; opacity: 0; }
#tel .corpo { position: absolute; inset: -16px; border-radius: 92px; background: linear-gradient(145deg, #3a3a3a, #101010 38%, #050505); box-shadow: 0 0 0 2px #4b4b4b, 0 60px 120px rgba(0,0,0,.75), 0 0 140px rgba(255,191,5,.16); }
#tel .tela { position: absolute; inset: 0; border-radius: 76px; overflow: hidden; background: #000; }
#tel .tela .zoom { position: absolute; inset: 0; }
#tel video { position: absolute; left: 0; top: 0; width: 620px; height: 1309px; object-fit: cover; }
#tel .ilha { position: absolute; left: 50%; top: 18px; width: 150px; height: 40px; margin-left: -75px; border-radius: 22px; background: #000; z-index: 3; }
#tel .brilho { position: absolute; inset: 0; border-radius: 76px; background: linear-gradient(125deg, rgba(255,255,255,.10) 0%, rgba(255,255,255,0) 22%); z-index: 4; }
/* título de cada cena */
.tit { left: 70px; right: 70px; top: 150px; height: 260px; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; text-align: center; }
.tit .sobre { font: 700 30px/1 system-ui, sans-serif; letter-spacing: .3em; text-transform: uppercase; color: #ffbf05; margin: 0 0 18px; }
.tit h2 { font: 400 ${v.titTam ?? 104}px/0.95 "Bebas Neue", sans-serif; margin: 0; letter-spacing: .01em; }
/* legendas flutuantes */
.leg { height: 96px; display: flex; align-items: center; }
.leg.esq { left: 54px; } .leg.dir { right: 150px; } /* a coluna de botões do Reels cobre a borda direita */
.leg .pil { display: block; padding: 22px 34px; border-radius: 28px; background: #ffbf05; color: #0d0d0d; font: 800 38px/1.1 system-ui, sans-serif; box-shadow: 0 18px 44px rgba(0,0,0,.55); white-space: nowrap; }
/* cartão final */
.fim { inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; padding-bottom: 140px; text-align: center; }
.fim .olho { width: 300px; height: 300px; border-radius: 50%; box-shadow: 0 0 120px rgba(255,191,5,.55); margin-bottom: 44px; display: block; }
.fim .nome { font: 400 178px/0.9 "Bebas Neue", sans-serif; margin: 0; }
.fim .nome .e { font-family: "Oswald", sans-serif; font-weight: 600; font-size: 150px; color: #ffbf05; }
.fim .fr { font: 500 46px/1.25 system-ui, sans-serif; color: #f3e9c9; margin: 34px 70px 0; }
.fim .cta { display: block; margin-top: 54px; padding: 28px 56px; border-radius: 34px; background: linear-gradient(135deg, #ffbf05, #ffd24a 55%, #ff9d00); color: #0d0d0d; font: 400 64px/1 "Bebas Neue", sans-serif; letter-spacing: .08em; box-shadow: 0 18px 60px rgba(255,191,5,.4); }
.fim .arroba { font: 700 44px/1 system-ui, sans-serif; margin-top: 44px; color: #fff; }
.fim .pdg { font: 500 28px/1 system-ui, sans-serif; letter-spacing: .26em; text-transform: uppercase; color: #b9a97a; margin-top: 26px; }
`;

  const ganchoHtml = v.hook ? `
    <section id="gancho" class="clip gancho" data-start="0" data-duration="${HOOK}" data-track-index="2">
      ${v.hook.sel ? `<p class="sel" id="g-sel">${esc(v.hook.sel)}</p>` : ''}
      ${v.hook.linhas.map((l, i) => `<span class="lin" id="g-l${i}">${rico(l)}</span>`).join('\n      ')}
    </section>` : '';

  const html = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=1080, height=1920" />
<title>${esc(v.nome)}</title>
<script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js"></script>
<style>${css}</style>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-width="1080" data-height="1920" data-duration="${TOTAL}">
  <div class="fundo"></div>
  <div class="feixe f1" id="f1"></div><div class="feixe f2" id="f2"></div><div class="feixe f3" id="f3"></div>
  <div class="vinheta"></div>
  ${ganchoHtml}
  <div id="tel">
    <div class="corpo"></div>
    <div class="tela"><div class="zoom" id="zoom">
      ${videos.map(x => `<video id="v${x.i}" src="${x.src}" data-start="${x.start.toFixed(3)}" data-duration="${x.dur.toFixed(3)}" data-media-start="${x.de}" ${x.rate !== 1 ? `data-playback-rate="${x.rate}"` : ''} data-track-index="1" muted playsinline></video>`).join('\n      ')}
    </div><div class="ilha"></div><div class="brilho"></div></div>
  </div>
  ${titulos.map(x => `<section id="t${x.i}" class="clip tit" data-start="${x.start.toFixed(3)}" data-duration="${x.dur.toFixed(3)}" data-track-index="3">${x.sobre ? `<p class="sobre" id="t${x.i}s">${esc(x.sobre)}</p>` : ''}<h2 id="t${x.i}h">${rico(x.titulo)}</h2></section>`).join('\n  ')}
  ${legendas.map(x => `<div id="${x.id}" class="clip leg ${x.lado}" style="top:${x.y}px" data-start="${x.start.toFixed(3)}" data-duration="${x.dur}" data-track-index="4"><span class="pil" id="${x.id}p">${esc(x.texto)}</span></div>`).join('\n  ')}
  <section id="fim" class="clip fim" data-start="${TELEFONE_FIM.toFixed(3)}" data-duration="${FIM}" data-track-index="5">
    <img class="olho" id="fim-olho" src="assets/icone.png" alt="" />
    <h1 class="nome" id="fim-nome">CONTROLE <span class="e">&amp;</span> FREELA</h1>
    <p class="fr" id="fim-fr">${rico(v.fim?.frase ?? 'O controle das suas finanças e os freelas da sua área, *num lugar só.*')}</p>
    <span class="cta" id="fim-cta">${esc(v.fim?.cta ?? 'GRÁTIS • LINK NA BIO')}</span>
    <div class="arroba" id="fim-arroba">@pulodogatoead</div>
    <div class="pdg" id="fim-pdg">Uma iniciativa Pulo do Gato EAD</div>
  </section>
</div>
<script>
  const tl = gsap.timeline({ paused: true });
  // feixes de palco: balanço lento, sem repetição infinita
  tl.fromTo("#f1", { rotation: -7 }, { rotation: 5, duration: ${TOTAL}, ease: "sine.inOut" }, 0);
  tl.fromTo("#f2", { rotation: 5 }, { rotation: -5, duration: ${TOTAL}, ease: "sine.inOut" }, 0);
  tl.fromTo("#f3", { rotation: 7 }, { rotation: -6, duration: ${TOTAL}, ease: "sine.inOut" }, 0);
  ${v.hook ? `
  ${v.hook.sel ? `tl.from("#g-sel", { opacity: 0, y: 20, duration: 0.35, ease: "power2.out" }, 0.05);` : ''}
  ${v.hook.linhas.map((_, i) => `tl.from("#g-l${i}", { opacity: 0, y: 90, duration: 0.5, ease: "power4.out" }, ${(0.12 + i * (v.hook.passo ?? 0.28)).toFixed(2)});`).join('\n  ')}
  tl.to("#gancho", { opacity: 0, y: -80, duration: 0.32, ease: "power2.in" }, ${(HOOK - 0.34).toFixed(2)});` : ''}
  // telefone entra
  tl.fromTo("#tel", { opacity: 0, y: 900, rotation: 5, scale: 0.92 }, { opacity: 1, y: 0, rotation: 0, scale: 1, duration: 0.85, ease: "power3.out" }, ${Math.max(0, HOOK - 0.25).toFixed(2)});
  // respiração leve do telefone
  tl.to("#tel", { y: -14, duration: ${(TELEFONE_FIM - HOOK - 1.6).toFixed(2)}, ease: "sine.inOut" }, ${(HOOK + 0.7).toFixed(2)});
  ${titulos.map(x => `
  ${x.sobre ? `tl.from("#t${x.i}s", { opacity: 0, y: 16, duration: 0.3, ease: "power2.out" }, ${(x.start + 0.1).toFixed(2)});` : ''}
  tl.from("#t${x.i}h", { opacity: 0, y: 44, duration: 0.42, ease: "power3.out" }, ${(x.start + 0.16).toFixed(2)});
  tl.to("#t${x.i}", { opacity: 0, duration: 0.2, ease: "power1.in" }, ${(x.start + x.dur - 0.21).toFixed(2)});`).join('')}
  ${legendas.map(x => `
  tl.from("#${x.id}p", { opacity: 0, scale: 0.7, x: ${x.lado === 'esq' ? -60 : 60}, duration: 0.34, ease: "back.out(1.7)" }, ${x.start.toFixed(2)});
  tl.to("#${x.id}p", { opacity: 0, y: -18, duration: 0.22, ease: "power1.in" }, ${(x.start + x.dur - 0.24).toFixed(2)});`).join('')}
  ${zooms.map(z => `
  tl.to("#zoom", { scale: ${z.escala}, transformOrigin: "${z.ox}% ${z.oy}%", duration: 0.5, ease: "power2.inOut" }, ${z.start.toFixed(2)});
  tl.to("#zoom", { scale: 1, duration: 0.5, ease: "power2.inOut" }, ${(z.start + z.dur).toFixed(2)});`).join('')}
  // telefone sai, cartão final entra
  tl.to("#tel", { opacity: 0, scale: 0.86, y: -120, duration: 0.4, ease: "power2.in" }, ${(TELEFONE_FIM - 0.4).toFixed(2)});
  tl.from("#fim-olho", { opacity: 0, scale: 0.4, duration: 0.55, ease: "back.out(1.6)" }, ${(TELEFONE_FIM + 0.05).toFixed(2)});
  tl.from("#fim-nome", { opacity: 0, y: 70, duration: 0.5, ease: "power4.out" }, ${(TELEFONE_FIM + 0.25).toFixed(2)});
  tl.from("#fim-fr", { opacity: 0, y: 30, duration: 0.4, ease: "power2.out" }, ${(TELEFONE_FIM + 0.55).toFixed(2)});
  tl.from("#fim-cta", { opacity: 0, scale: 0.8, duration: 0.4, ease: "back.out(1.8)" }, ${(TELEFONE_FIM + 0.85).toFixed(2)});
  tl.from("#fim-arroba", { opacity: 0, y: 20, duration: 0.35, ease: "power2.out" }, ${(TELEFONE_FIM + 1.1).toFixed(2)});
  tl.from("#fim-pdg", { opacity: 0, duration: 0.4 }, ${(TELEFONE_FIM + 1.3).toFixed(2)});
  window.__timelines["main"] = tl;
</script>
</body>
</html>
`;
  fs.writeFileSync(path.join(dir, 'index.html'), html);
  fs.writeFileSync(path.join(dir, 'hyperframes.json'), fs.readFileSync(path.join(AQUI, 'hyperframes.json')));
  fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ id, name: v.nome }, null, 2));
  return { dir, total: TOTAL };
}

if (process.argv[2]) { const r = montar(process.argv[2]); console.log(r.dir, r.total + ' s'); }
