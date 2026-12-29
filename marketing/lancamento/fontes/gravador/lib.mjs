// Gravador quadro a quadro em tempo virtual: cada quadro avança 1/FPS s no relógio da página
// e é fotografado em 1080 x 1920. O resultado é liso independentemente da velocidade da máquina.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { storage as seedStorage } from './seed.mjs';

export const FPS = 60;
export const W = 360, H = 760, DSF = 3;
const HOJE = Date.parse('2027-01-15T13:10:00Z') / 1000; // sexta, 10h10 em São Paulo

// Dedo: um círculo translúcido que acompanha os toques (injetado na página, fora do app)
const dedoScript = () => {
  const cria = () => {
    if (document.getElementById('__dedo')) return;
    const d = document.createElement('div');
    d.id = '__dedo';
    d.style.cssText = 'position:fixed;left:0;top:0;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;background:rgba(255,255,255,.38);border:2px solid rgba(255,255,255,.9);box-shadow:0 2px 10px rgba(0,0,0,.35),0 0 0 1px rgba(0,0,0,.18);z-index:2147483647;pointer-events:none;opacity:0;transform:translate(180px,700px) scale(1);will-change:transform,opacity';
    document.documentElement.appendChild(d);
    const r = document.createElement('div');
    r.id = '__onda';
    r.style.cssText = 'position:fixed;left:0;top:0;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;border:2px solid rgba(255,191,5,.95);z-index:2147483646;pointer-events:none;opacity:0;transform:translate(0,0) scale(1)';
    document.documentElement.appendChild(r);
  };
  if (document.documentElement) cria();
  document.addEventListener('DOMContentLoaded', cria);
  window.__dedo = (x, y, s, o) => { cria(); const d = document.getElementById('__dedo'); d.style.transform = `translate(${x}px,${y}px) scale(${s})`; d.style.opacity = o; };
  window.__onda = (x, y, s, o) => { const r = document.getElementById('__onda'); if (r) { r.style.transform = `translate(${x}px,${y}px) scale(${s})`; r.style.opacity = o; } };
};

const ease = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const easeOut = (t) => 1 - Math.pow(1 - t, 3);

export async function gravar(nome, roteiro, { storage = {}, saida = './clips', semApi = false } = {}) {
  fs.mkdirSync(saida, { recursive: true });
  const browser = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }), headless: true, args: ['--hide-scrollbars', '--use-angle=metal', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DSF, isMobile: true, hasTouch: true, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  const dados = { controle_freelas_lembretes: { freela: false, vencimento: false, entrega: false, das: false, sistema: false }, ...seedStorage, ...storage };
  const mural = fs.readFileSync(new URL('./mural-demo.json', import.meta.url), 'utf8');
  await ctx.route(/\/mural\.json/, r => r.fulfill({ contentType: 'application/json', body: mural }));
  await ctx.addInitScript((d) => { if (!localStorage.getItem('__seed')) { for (const [k, v] of Object.entries(d)) localStorage.setItem(k, JSON.stringify(v)); localStorage.setItem('__seed', '1'); } }, dados);
  await ctx.addInitScript(dedoScript);
  // Nada de fora durante a gravação (login do Google etc.)
  await ctx.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, r => r.abort());
  if (semApi && process.env.API === 'vazio') await ctx.route(/\/app\/api\//, r => r.fulfill({ status: 503, contentType: 'application/json', body: '{"erro":"indisponivel"}' }));
  else if (semApi && process.env.API !== 'real') await ctx.route(/\/app\/api\//, r => r.abort());
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setVirtualTimePolicy', { policy: 'pause', initialVirtualTime: HOJE });

  const arq = `${saida}/${nome}.mp4`;
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'slow', '-crf', '14', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', arq], { stdio: ['pipe', 'inherit', 'inherit'] });
  let n = 0, gravando = false;
  const dedo = { x: 180, y: 700, s: 1, o: 0 };

  let presos = 0, direto = process.env.MODO === 'direto'; const travas = { avancar: 0, foto: 0 }; let ultimo = null;
  const avancar = (ms) => new Promise((res) => {
    let feito = false;
    let vigia;
    const fim = () => { if (!feito) { feito = true; clearTimeout(vigia); clearTimeout(teto); cdp.off('Emulation.virtualTimeBudgetExpired', fim); res(); } };
    cdp.on('Emulation.virtualTimeBudgetExpired', fim);
    const teto = setTimeout(() => { if (!feito) { travas.avancar++; fim(); } }, 3000);
    if (direto) { cdp.send('Emulation.setVirtualTimePolicy', { policy: 'advance', budget: ms }).catch(fim); return; }
    // espera os carregamentos; se algum pedido ficar pendurado, segue em frente (e para de esperar depois de 3 vezes seguidas)
    vigia = setTimeout(() => { if (++presos >= 3) direto = true; cdp.send('Emulation.setVirtualTimePolicy', { policy: 'advance', budget: ms }).catch(() => {}); }, 900);
    cdp.send('Emulation.setVirtualTimePolicy', { policy: 'pauseIfNetworkFetchesPending', budget: ms }).then(() => {}, fim);
  });
  const quadro = async () => {
    await avancar(1000 / FPS);
    if (!gravando) return;
    const foto = () => Promise.race([cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 95, optimizeForSpeed: true }).then(r => Buffer.from(r.data, 'base64')), new Promise(r => setTimeout(() => r(null), 4000))]);
    let buf = await foto();
    if (!buf) { travas.foto++; buf = await foto() || ultimo; }
    if (!buf) return;
    ultimo = buf;
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    n++;
  };
  const pintarDedo = () => page.evaluate(([x, y, s, o]) => window.__dedo && window.__dedo(x, y, s, o), [dedo.x, dedo.y, dedo.s, dedo.o]);

  const api = {
    page, cdp,
    marcas: [],
    marca(rotulo) { api.marcas.push({ rotulo, t: +(n / FPS).toFixed(3) }); },
    async iniciar() { gravando = true; },
    async espera(seg) { const q = Math.round(seg * FPS); for (let i = 0; i < q; i++) await quadro(); },
    // tempo sem gravar (carregamentos)
    async pular(seg) { const g = gravando; gravando = false; await avancar(seg * 1000); gravando = g; },
    async moverDedo(x, y, seg = 0.45) {
      const x0 = dedo.x, y0 = dedo.y, o0 = dedo.o, q = Math.max(1, Math.round(seg * FPS));
      for (let i = 1; i <= q; i++) { const t = ease(i / q); dedo.x = x0 + (x - x0) * t; dedo.y = y0 + (y - y0) * t; dedo.o = o0 + (1 - o0) * Math.min(1, i / (q * 0.4)); await pintarDedo(); await quadro(); }
    },
    async sumirDedo(seg = 0.3) { const q = Math.round(seg * FPS), o0 = dedo.o; for (let i = 1; i <= q; i++) { dedo.o = o0 * (1 - i / q); await pintarDedo(); await quadro(); } },
    async centro(alvo) {
      const loc = typeof alvo === 'string' ? page.locator(alvo).first() : alvo;
      const b = await loc.boundingBox();
      if (!b) throw new Error('sem caixa: ' + alvo);
      return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    },
    // Toque: o dedo vai até o alvo, aperta (com onda) e solta
    // Se o alvo está fora da tela, rola o painel que o contém até ele aparecer
    async rolarAte(alvo, { margem = 110 } = {}) {
      const loc = typeof alvo === 'string' ? page.locator(alvo).first() : alvo;
      const dy = await loc.evaluate((el, margem) => {
        const r = el.getBoundingClientRect(), vh = window.innerHeight;
        let p = el.parentElement;
        while (p && !(p.scrollHeight > p.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(p).overflowY))) p = p.parentElement;
        const pr = p ? p.getBoundingClientRect() : { top: 0, bottom: vh };
        const topo = Math.max(70, pr.top + 6), base = Math.min(vh - margem, pr.bottom - 6);
        if (r.top >= topo && r.bottom <= base) return 0;
        document.querySelectorAll('[data-rol]').forEach(e => e.removeAttribute('data-rol'));
        (p || document.scrollingElement).setAttribute('data-rol', '1');
        return Math.round(r.top + r.height / 2 - (topo + base) / 2);
      }, margem);
      if (dy) await api.rolar('[data-rol]', dy, { seg: Math.min(1.1, 0.55 + Math.abs(dy) / 1200) });
    },
    async toque(alvo, { seg = 0.5, dx = 0, dy = 0, depois = 0.35, rolar = true } = {}) {
      if (rolar && !(alvo && alvo.x !== undefined)) await api.rolarAte(alvo);
      let p = (alvo && alvo.x !== undefined) ? alvo : await api.centro(alvo);
      p = { x: p.x + dx, y: p.y + dy };
      await api.moverDedo(p.x, p.y, seg);
      for (let i = 1; i <= 5; i++) { dedo.s = 1 - 0.22 * (i / 5); await pintarDedo(); await quadro(); }
      await page.touchscreen.tap(p.x, p.y);
      for (let i = 1; i <= 14; i++) {
        dedo.s = 0.78 + 0.22 * easeOut(Math.min(1, i / 8));
        await page.evaluate(([x, y, s, o]) => window.__onda(x, y, s, o), [p.x, p.y, 1 + 1.6 * easeOut(i / 14), 0.9 * (1 - i / 14)]);
        await pintarDedo(); await quadro();
      }
      await api.espera(depois);
    },
    // Arrasto de rolagem: o dedo desce/sobe e o conteúdo acompanha, com inércia
    async rolar(seletor, dy, { seg = 0.9, x = 180, y = 430 } = {}) {
      await api.moverDedo(x, y, 0.35);
      const alvo = seletor ? page.locator(seletor).first() : null;
      const ini = await (alvo ? alvo.evaluate(e => e.scrollTop) : page.evaluate(() => document.scrollingElement.scrollTop));
      const q = Math.round(seg * FPS), arr = Math.round(q * 0.45);
      const y0 = dedo.y;
      for (let i = 1; i <= q; i++) {
        const t = easeOut(i / q);
        const top = ini + dy * t;
        if (alvo) await alvo.evaluate((e, v) => { e.scrollTop = v; }, top); else await page.evaluate(v => { document.scrollingElement.scrollTop = v; }, top);
        if (i <= arr) { dedo.y = y0 - Math.sign(dy) * Math.min(Math.abs(dy), 190) * easeOut(i / arr); dedo.o = 1; }
        else { dedo.o = Math.max(0, 1 - (i - arr) / 10); }
        await pintarDedo(); await quadro();
      }
    },
    async digitar(texto, { cps = 16 } = {}) {
      const porLetra = Math.max(1, Math.round(FPS / cps));
      for (const c of texto) { await page.keyboard.type(c); for (let i = 0; i < porLetra; i++) await quadro(); }
    },
  };

  await page.goto(process.env.APP_URL || 'http://localhost:5173/app/', { waitUntil: 'commit' });
  api.carregar = async (seletor = 'button[data-dica^="Entra no app"]') => {
    for (let i = 0; i < 150; i++) {
      await avancar(100);
      if (await page.evaluate(s => !!document.querySelector(s), seletor).catch(() => false)) break;
      await new Promise(r => setTimeout(r, 100));
    }
    await avancar(600);
  };
  await api.carregar();
  await page.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
  try {
    await roteiro(api);
  } catch (e) {
    console.error(`[${nome}] ERRO:`, e.message.split('\n')[0]);
    await page.screenshot({ path: `${saida}/${nome}-erro.png` }).catch(() => {});
    throw e;
  } finally {
    ff.stdin.end();
    await new Promise(r => ff.on('close', r));
    fs.writeFileSync(`${saida}/${nome}.json`, JSON.stringify({ nome, fps: FPS, quadros: n, duracao: +(n / FPS).toFixed(3), marcas: api.marcas }, null, 2));
    await browser.close();
    console.log(`[${nome}] ${n} quadros = ${(n / FPS).toFixed(1)} s` + (travas.avancar || travas.foto ? ` (travas: relógio ${travas.avancar}, foto ${travas.foto})` : ''));
  }
}
