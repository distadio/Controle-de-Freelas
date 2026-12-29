// Gera as artes estáticas (feed 1080x1350, stories 1080x1920, destaques) em PNG.
// Uso: node artes.mjs [filtro]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const AQUI = path.dirname(new URL(import.meta.url).pathname);
const REPO = path.resolve(AQUI, '../../../..');
const SAIDA = path.join(AQUI, 'png');
const u = (p) => 'file://' + p;
const A = {
  bebas: u(path.join(REPO, 'node_modules/@fontsource/bebas-neue/files/bebas-neue-latin-400-normal.woff2')),
  oswald: u(path.join(REPO, 'src/assets/fonts/oswald-latin-600-normal.woff2')),
  icone: u(path.join(REPO, 'public/icons/icon-512.png')),
  pdg: u(path.join(REPO, 'public/marca/pulo-do-gato-vertical-branco.png')),
  tela: (n) => u(path.join(AQUI, 'telas', n + '.png')),
};
const rico = (s) => s.replace(/\*([^*]+)\*/g, '<b class="am">$1</b>');

const css = `
@font-face { font-family: "Bebas Neue"; src: url("${A.bebas}") format("woff2"); }
@font-face { font-family: "Oswald"; font-weight: 600; src: url("${A.oswald}") format("woff2"); }
* { box-sizing: border-box; margin: 0; padding: 0; }
body { background: #333; font-family: system-ui, -apple-system, sans-serif; }
.arte { position: relative; width: 1080px; overflow: hidden; color: #fff7e0; background: linear-gradient(180deg, #050505 0%, #0d0d0d 42%, #1a1303 78%, #2b1d00 100%); margin-bottom: 40px; }
.feed { height: 1350px; } .story { height: 1920px; }
.feixe { position: absolute; top: -60px; width: 520px; height: 2200px; transform-origin: 50% 0; opacity: .46; }
.f1 { left: -160px; transform: rotate(-6deg); background: linear-gradient(180deg, rgba(255,157,0,.55), rgba(255,157,0,0) 78%); clip-path: polygon(44% 0, 56% 0, 100% 100%, 0 100%); }
.f2 { left: 270px; transform: rotate(3deg); background: linear-gradient(180deg, rgba(255,210,74,.40), rgba(255,210,74,0) 80%); clip-path: polygon(45% 0, 55% 0, 96% 100%, 4% 100%); }
.f3 { left: 720px; transform: rotate(7deg); background: linear-gradient(180deg, rgba(255,191,5,.5), rgba(255,191,5,0) 78%); clip-path: polygon(44% 0, 56% 0, 100% 100%, 0 100%); }
.vin { position: absolute; inset: 0; background: radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 36%, rgba(0,0,0,.74) 100%); }
.am { color: #ffbf05; font-weight: inherit; }
.abs { position: absolute; }
.sel { font: 800 30px/1 system-ui, sans-serif; letter-spacing: .3em; text-transform: uppercase; color: #ffbf05; }
.h { font: 400 150px/0.92 "Bebas Neue", sans-serif; letter-spacing: .01em; }
.p { font: 500 44px/1.28 system-ui, sans-serif; color: #f1e7c8; }
.p b { color: #fff; font-weight: 800; } .p b.am { color: #ffbf05; }
.cta { display: inline-block; padding: 26px 52px; border-radius: 32px; background: linear-gradient(135deg, #ffbf05, #ffd24a 55%, #ff9d00); color: #0d0d0d; font: 400 60px/1 "Bebas Neue", sans-serif; letter-spacing: .08em; box-shadow: 0 18px 60px rgba(255,191,5,.38); }
.tel { position: absolute; width: var(--w); height: calc(var(--w) * 2.111); }
.tel .corpo { position: absolute; inset: calc(var(--w) * -0.026); border-radius: calc(var(--w) * 0.148); background: linear-gradient(145deg, #3a3a3a, #101010 38%, #050505); box-shadow: 0 0 0 2px #4b4b4b, 0 50px 110px rgba(0,0,0,.8), 0 0 150px rgba(255,191,5,.18); }
.tel img { position: absolute; inset: 0; width: 100%; height: 100%; border-radius: calc(var(--w) * 0.122); object-fit: cover; object-position: top; }
.tel .ilha { position: absolute; left: 50%; top: calc(var(--w) * 0.03); width: calc(var(--w) * 0.24); height: calc(var(--w) * 0.064); margin-left: calc(var(--w) * -0.12); border-radius: 40px; background: #000; }
.tel .brilho { position: absolute; inset: 0; border-radius: calc(var(--w) * 0.122); background: linear-gradient(125deg, rgba(255,255,255,.10) 0%, rgba(255,255,255,0) 22%); }
.rod { position: absolute; left: 0; right: 0; bottom: 0; height: 132px; display: flex; align-items: center; gap: 22px; padding: 0 60px; background: linear-gradient(180deg, rgba(0,0,0,0), rgba(0,0,0,.93) 50%); }
.rod img { width: 64px; height: 64px; border-radius: 50%; box-shadow: 0 0 26px rgba(255,191,5,.5); }
.rod .n { font: 400 46px/1 "Bebas Neue", sans-serif; letter-spacing: .04em; color: #fff7e0; }
.rod .n i { font: 600 38px "Oswald", sans-serif; font-style: normal; color: #ffbf05; }
.rod .a { margin-left: auto; font: 700 32px/1 system-ui, sans-serif; color: #fff; }
.num { font: 400 300px/0.8 "Bebas Neue", sans-serif; color: rgba(255,191,5,.16); }
.chip { display: inline-block; padding: 18px 30px; margin: 0 14px 18px 0; border-radius: 999px; border: 2px solid rgba(255,191,5,.55); background: rgba(255,191,5,.08); font: 700 36px/1 system-ui, sans-serif; color: #fff7e0; }
.chip.c { background: #ffbf05; color: #0d0d0d; border-color: #ffbf05; }
.olho { border-radius: 50%; box-shadow: 0 0 130px rgba(255,191,5,.55); }
.nome { font: 400 170px/0.9 "Bebas Neue", sans-serif; }
.nome i { font: 600 142px "Oswald", sans-serif; font-style: normal; color: #ffbf05; }
.li { display: flex; align-items: center; gap: 30px; margin-bottom: 40px; font: 600 46px/1.2 system-ui, sans-serif; color: #fff7e0; }
.li .ic { flex: none; width: 100px; height: 100px; border-radius: 28px; background: #0d0d0d; border: 2px solid rgba(255,191,5,.6); display: flex; align-items: center; justify-content: center; font-size: 52px; }
.seta { font: 400 54px/1 "Bebas Neue", sans-serif; letter-spacing: .12em; color: #ffbf05; }
.col { position: absolute; top: 380px; width: 450px; height: 700px; border-radius: 40px; padding: 44px 40px; }
.col h3 { font: 400 78px/1 "Bebas Neue", sans-serif; margin-bottom: 34px; }
.col p { font: 600 38px/1.25 system-ui, sans-serif; margin-bottom: 26px; }
.anel { position: absolute; left: 290px; top: 710px; width: 500px; height: 500px; border-radius: 50%; border: 8px solid #ffbf05; background: radial-gradient(circle at 50% 40%, #241a02, #0a0a0a 70%); box-shadow: 0 0 120px rgba(255,191,5,.35); display: flex; align-items: center; justify-content: center; font-size: 230px; }
`;

const base = `<div class="feixe f1"></div><div class="feixe f2"></div><div class="feixe f3"></div><div class="vin"></div>`;
const rod = `<div class="rod"><img src="${A.icone}"><span class="n">CONTROLE <i>&amp;</i> FREELA</span><span class="a">@pulodogatoead</span></div>`;
const tel = (tela, w, x, y, rot = 0) => `<div class="tel" style="--w:${w}px; left:${x}px; top:${y}px; transform: rotate(${rot}deg)"><div class="corpo"></div><img src="${A.tela(tela)}"><div class="ilha"></div><div class="brilho"></div></div>`;

// slide de recurso do carrossel: número, título, texto e telefone
const recurso = (id, n, titulo, texto, tela) => [id, 'feed', `${base}
  <div class="abs num" style="right:40px; top:40px">${n}</div>
  <div class="abs sel" style="left:70px; top:92px">Controle &amp; Freela</div>
  <div class="abs h" style="left:70px; top:150px; width:900px; font-size:132px">${rico(titulo)}</div>
  <div class="abs p" style="left:70px; top:430px; width:440px; font-size:42px">${rico(texto)}</div>
  ${tel(tela, 440, 570, 440, 3)}
  ${rod}`];

// story de recurso: título em cima, telefone no meio
const storyRecurso = (id, sel, titulo, tela, texto) => [id, 'story', `${base}
  <div class="abs sel" style="left:0; right:0; top:270px; text-align:center">${sel}</div>
  <div class="abs h" style="left:60px; right:60px; top:326px; text-align:center; font-size:128px">${rico(titulo)}</div>
  ${tel(tela, 540, 270, 620)}
  <div class="abs" style="left:0; right:0; top:1470px; height:450px; background: linear-gradient(180deg, rgba(0,0,0,0), rgba(0,0,0,.94) 46%)"></div>
  <div class="abs p" style="left:90px; right:90px; top:1560px; text-align:center; font-size:40px">${rico(texto)}</div>`];

const destaque = (id, emoji, rotulo) => [id, 'story', `${base}
  <div class="anel">${emoji}</div>
  <div class="abs h" style="left:0; right:0; top:1290px; text-align:center; font-size:110px">${rotulo}</div>`];

const ARTES = [
  // ───── Feed ─────
  ['feed-01-lancamento', 'feed', `${base}
    <div class="abs sel" style="left:70px; top:96px">Lançamento</div>
    <div class="abs h" style="left:70px; top:152px; width:940px; font-size:168px">Chegou o app de quem *vive de freela*</div>
    <div class="abs p" style="left:70px; top:640px; width:430px">Agenda, cachês, cobrança com PIX e MEI. <b>Num lugar só.</b></div>
    <div class="abs cta" style="left:70px; top:930px; font-size:50px; padding:24px 40px">Grátis • Link na bio</div>
    ${tel('principal', 400, 620, 660, 4)}
    ${rod}`],
  ['feed-02-frase', 'feed', `${base}
    <div class="abs sel" style="left:0; right:0; top:250px; text-align:center">Regra número 1</div>
    <div class="abs h" style="left:60px; right:60px; top:330px; text-align:center; font-size:250px">Freela bom é freela *pago.*</div>
    <div class="abs p" style="left:140px; right:140px; top:1000px; text-align:center">O Controle &amp; Freela mostra quem pagou, quem deve e quem está <b>atrasado.</b></div>
    ${rod}`],
  ['feed-03-para-quem', 'feed', `${base}
    <div class="abs sel" style="left:70px; top:96px">Pra quem é</div>
    <div class="abs h" style="left:70px; top:152px; width:940px; font-size:140px">Feito pra quem faz o *show acontecer*</div>
    <div class="abs" style="left:70px; top:600px; width:960px">
      ${['🔊 Técnico de som', '💡 Iluminador', '📹 Vídeo e LED', '🎬 Produtor', '🏗️ Roadie e palco', '🎭 Músico e DJ', '📸 Fotógrafo', '🎥 Videomaker', '✂️ Editor', '🛡️ Brigada e segurança', '🍸 Bar e garçom', '🤝 Recepção'].map((c, i) => `<span class="chip${i % 5 === 0 ? ' c' : ''}">${c}</span>`).join('')}
    </div>
    <div class="abs p" style="left:70px; top:1070px; width:940px">Se você vive de cachê, diária ou job, <b class="am">esse app é seu.</b></div>
    ${rod}`],
  ['feed-04-antes-e-depois', 'feed', `${base}
    <div class="abs sel" style="left:0; right:0; top:96px; text-align:center">Antes e depois</div>
    <div class="abs h" style="left:60px; right:60px; top:150px; text-align:center; font-size:130px">Onde mora o *seu cachê?*</div>
    <div class="col" style="left:70px; background: rgba(255,255,255,.05); border: 2px solid rgba(255,255,255,.16)">
      <h3 style="color:#ff6b6b">Antes</h3>
      <p>😵 Print de WhatsApp</p><p>📓 Caderno e planilha</p><p>🤷 "Fulano já me pagou?"</p><p>😬 Vergonha de cobrar</p><p>🚨 Susto com o MEI</p>
    </div>
    <div class="col" style="left:560px; background: rgba(255,191,5,.10); border: 2px solid rgba(255,191,5,.7)">
      <h3 class="am">Depois</h3>
      <p>🗓️ Agenda do mês</p><p>💰 A receber na tela</p><p>🧾 Invoice com PIX</p><p>🗂️ Ficha do contratante</p><p>✅ MEI sob controle</p>
    </div>
    ${rod}`],

  // ───── Carrossel (10 lâminas) ─────
  ['carrossel-01-capa', 'feed', `${base}
    <div class="abs sel" style="left:70px; top:96px">Guia rápido</div>
    <div class="abs h" style="left:70px; top:152px; width:900px; font-size:176px">8 coisas que o app faz *por você*</div>
    <div class="abs p" style="left:70px; top:850px; width:440px">Pra quem vive de freela em shows, eventos, teatro e audiovisual.</div>
    <div class="abs seta" style="left:70px; top:1120px">Arraste →</div>
    ${tel('splash', 430, 590, 610, 5)}
    ${rod}`],
  recurso('carrossel-02-agenda', '1', 'Agenda *do mês*', 'Cada freela no calendário, com cor: <b>pago</b>, <b>pendente</b> ou <b class="am">atrasado</b>. Bateu o olho, entendeu.', 'principal'),
  recurso('carrossel-03-caches', '2', 'Cachês *em dia*', 'Total do mês e quanto falta receber, sempre no rodapé. Recebeu? <b>Dá baixa num toque.</b>', 'pago'),
  recurso('carrossel-04-cobranca', '3', 'Cobrança *com PIX*', 'Invoice em PDF com seus dados, sua marca e <b>PIX copia e cola</b>. Profissional e sem climão.', 'invoice-topo'),
  recurso('carrossel-05-contratantes', '4', 'Ficha do *contratante*', 'Quanto cada um já pagou, quanto deve e <b>como costuma pagar</b>. Nada de fiado esquecido.', 'ficha'),
  recurso('carrossel-06-caixa', '5', 'Meu *caixa*', 'Custos fixos, gastos e saldo. O app diz <b>quanto você precisa fazer</b> pra fechar o mês.', 'caixa'),
  recurso('carrossel-07-mei', '6', 'MEI *sob controle*', 'Limite do mês e do ano sempre à vista, com <b>aviso antes de estourar</b> e lembrete do DAS.', 'mei'),
  recurso('carrossel-08-mural', '7', 'Mural *do Freela*', 'Vagas, freelas, cursos e workshops <b>filtrados pela sua área</b> de atuação.', 'mural'),
  ['carrossel-09-seus-dados', 'feed', `${base}
    <div class="abs num" style="right:40px; top:40px">8</div>
    <div class="abs sel" style="left:70px; top:92px">Controle &amp; Freela</div>
    <div class="abs h" style="left:70px; top:150px; width:900px; font-size:132px">Seus dados *são seus*</div>
    <div class="abs" style="left:70px; top:470px; width:940px">
      <div class="li"><span class="ic">📱</span><span>Agenda, cachês e caixa ficam <b class="am">no seu aparelho</b></span></div>
      <div class="li"><span class="ic">📡</span><span>Funciona <b class="am">sem internet</b>, até no backstage</span></div>
      <div class="li"><span class="ic">☁️</span><span>Backup opcional no <b class="am">seu</b> Google Drive</span></div>
      <div class="li"><span class="ic">🔔</span><span>Lembretes de freela, vencimento, entrega e DAS</span></div>
      <div class="li"><span class="ic">🌙</span><span>Modo escuro pra usar à noite</span></div>
    </div>
    ${rod}`],
  ['carrossel-10-cta', 'feed', `${base}
    <img class="abs olho" src="${A.icone}" style="left:410px; top:150px; width:260px; height:260px">
    <div class="abs nome" style="left:0; right:0; top:460px; text-align:center">CONTROLE <i>&amp;</i><br>FREELA</div>
    <div class="abs p" style="left:120px; right:120px; top:810px; text-align:center">O controle das suas finanças e os freelas da sua área, <b class="am">num lugar só.</b></div>
    <div class="abs" style="left:0; right:0; top:980px; text-align:center"><span class="cta">Grátis • Link na bio</span></div>
    <div class="abs p" style="left:120px; right:120px; top:1130px; text-align:center; font-size:36px; color:#cbbf99">Salve este post e mande pra quem vive de freela 👊</div>
    ${rod}`],

  // ───── Stories e Status ─────
  ['story-01-vem-ai', 'story', `${base}
    <img class="abs olho" src="${A.icone}" style="left:390px; top:330px; width:300px; height:300px">
    <div class="abs sel" style="left:0; right:0; top:700px; text-align:center">Pulo do Gato EAD apresenta</div>
    <div class="abs h" style="left:60px; right:60px; top:770px; text-align:center; font-size:330px">Vem *aí*</div>
    <div class="abs p" style="left:120px; right:120px; top:1090px; text-align:center; font-size:52px">O app de quem <b class="am">vive de freela.</b></div>`],
  ['story-02-e-amanha', 'story', `${base}
    <div class="abs sel" style="left:0; right:0; top:300px; text-align:center">Contagem regressiva</div>
    <div class="abs h" style="left:60px; right:60px; top:370px; text-align:center; font-size:300px">É *amanhã*</div>
    ${tel('splash', 470, 305, 760)}
    <div class="abs" style="left:0; right:0; top:1400px; height:520px; background: linear-gradient(180deg, rgba(0,0,0,0), rgba(0,0,0,.95) 42%)"></div>
    <div class="abs p" style="left:100px; right:100px; top:1530px; text-align:center">Ative o lembrete e seja um dos primeiros a usar.</div>`],
  ['story-03-chegou', 'story', `${base}
    <div class="abs sel" style="left:0; right:0; top:270px; text-align:center">Lançamento</div>
    <div class="abs h" style="left:60px; right:60px; top:330px; text-align:center; font-size:330px">*Chegou*</div>
    ${tel('principal', 500, 290, 660)}
    <div class="abs" style="left:0; right:0; top:1380px; height:540px; background: linear-gradient(180deg, rgba(0,0,0,0), rgba(0,0,0,.95) 40%)"></div>
    <div class="abs nome" style="left:0; right:0; top:1470px; text-align:center; font-size:96px">CONTROLE <i style="font-size:80px">&amp;</i> FREELA</div>
    <div class="abs p" style="left:100px; right:100px; top:1580px; text-align:center; font-size:40px">Grátis. Toque no link aqui embaixo 👇</div>`],
  ['story-04-enquete', 'story', `${base}
    <div class="abs sel" style="left:0; right:0; top:300px; text-align:center">Conta pra gente</div>
    <div class="abs h" style="left:70px; right:70px; top:370px; text-align:center; font-size:170px">Como você controla seus *cachês* hoje?</div>
    <div class="abs p" style="left:120px; right:120px; top:1500px; text-align:center; font-size:40px; color:#cbbf99">Amanhã a gente mostra um jeito melhor 👀</div>`],
  ['story-05-caixinha', 'story', `${base}
    <div class="abs sel" style="left:0; right:0; top:300px; text-align:center">Desabafa aqui</div>
    <div class="abs h" style="left:70px; right:70px; top:370px; text-align:center; font-size:170px">Qual a maior dor na hora de *receber?*</div>
    <div class="abs p" style="left:120px; right:120px; top:1500px; text-align:center; font-size:40px; color:#cbbf99">As melhores respostas viram post 😅</div>`],
  storyRecurso('story-06-agenda', 'Agenda', 'Seu mês inteiro *numa tela*', 'principal', 'Pago, pendente ou atrasado: <b>bateu o olho, entendeu.</b>'),
  storyRecurso('story-07-cobranca', 'Cobrança', 'Invoice em PDF *com PIX*', 'invoice-topo', 'Com seus dados e sua marca. <b>Sem climão.</b>'),
  storyRecurso('story-08-caixa', 'Meu caixa', 'Quanto falta pra *fechar o mês*', 'caixa', 'Custos fixos, gastos e saldo <b>na mesma tela.</b>'),
  storyRecurso('story-09-mural', 'Mural do Freela', 'Vagas e cursos *da sua área*', 'mural', 'Só aparece o que <b>interessa a você.</b>'),
  storyRecurso('story-10-modo-escuro', 'Modo escuro', 'Pra usar *no backstage*', 'escuro', 'Um toque na lua e <b>pronto.</b>'),

  // ───── Capas de destaque ─────
  destaque('destaque-01-o-app', '👁️', 'O app'),
  destaque('destaque-02-agenda', '🗓️', 'Agenda'),
  destaque('destaque-03-caches', '💰', 'Cachês'),
  destaque('destaque-04-cobranca', '🧾', 'Cobrança'),
  destaque('destaque-05-mural', '📣', 'Mural'),
  destaque('destaque-06-mei', '📊', 'MEI'),
  destaque('destaque-07-duvidas', '💬', 'Dúvidas'),
];

const filtro = process.argv[2] || '';
fs.mkdirSync(SAIDA, { recursive: true });
const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>${css}</style></head><body>
${ARTES.map(([id, tipo, corpo]) => `<section class="arte ${tipo}" id="${id}">${rico(corpo)}</section>`).join('\n')}
</body></html>`;
fs.writeFileSync(path.join(AQUI, 'artes.html'), html);

const browser = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }), headless: true });
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
await page.goto(u(path.join(AQUI, 'artes.html')));
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(400);
for (const [id] of ARTES) {
  if (filtro && !id.includes(filtro)) continue;
  await page.locator('#' + id).screenshot({ path: path.join(SAIDA, id + '.png') });
}
await browser.close();
console.log(ARTES.filter(([id]) => !filtro || id.includes(filtro)).length, 'artes em', SAIDA);
