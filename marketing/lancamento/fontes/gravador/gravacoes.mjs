// Gravações da operação real do app (dados de exemplo). Uso: node gravacoes.mjs <nome>
import { gravar } from './lib.mjs';

const ENTRAR = 'button[data-dica^="Entra no app"]';
const texto = (a, t, o = {}) => a.page.getByText(t, { exact: true, ...o }).first();
const entrar = async (a) => { await a.toque(ENTRAR); await a.pular(1.6); await a.sumirDedo(0.01); };
const menu = async (a, item) => { await a.toque('#fab-button', { depois: 0.45 }); await a.toque(texto(a, item), { depois: 0.9 }); };
// rola o painel que está sob o ponto (x, y)
const rolarAqui = async (a, dy, o = {}) => {
  const { x = 180, y = 430 } = o;
  await a.page.evaluate(([x, y]) => {
    document.getElementById('__dedo').style.display = 'none';
    let p = document.elementFromPoint(x, y);
    document.getElementById('__dedo').style.display = '';
    while (p && !(p.scrollHeight > p.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(p).overflowY))) p = p.parentElement;
    document.querySelectorAll('[data-rol]').forEach(e => e.removeAttribute('data-rol'));
    (p || document.scrollingElement).setAttribute('data-rol', '1');
  }, [x, y]);
  await a.rolar('[data-rol]', dy, o);
};
const log = async (a, rot) => console.log(rot, '=>', await a.page.evaluate(() => [...document.querySelectorAll('button, select, h3, h4, input')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.top >= 0 && r.top < 760; }).map(b => (b.tagName[0] + ':' + (b.innerText || b.getAttribute('aria-label') || b.getAttribute('placeholder') || b.id || '').trim().replace(/\s+/g, ' ').slice(0, 30))).filter(t => t.length > 3).slice(0, 60).join(' | ')));

const R = {
  // 1. Abertura do app e visão do mês
  async abertura(a) {
    await a.iniciar();
    await a.espera(2.4); a.marca('toque-entrar');
    await a.toque(ENTRAR, { depois: 1.3 }); a.marca('principal');
    await rolarAqui(a, 380, { seg: 1.2 });
    await a.espera(0.7);
    await rolarAqui(a, 420, { seg: 1.2 });
    await a.espera(0.7);
    await rolarAqui(a, -800, { seg: 1.3 });
    await a.espera(1.0);
  },
  // 2. Lançar um freela novo
  async 'novo-freela'(a) {
    await entrar(a);
    await a.iniciar();
    await a.espera(0.8);
    await a.toque('#fab-button', { depois: 0.5 }); a.marca('menu');
    await a.toque(texto(a, 'Inserir Novo Freela'), { depois: 0.9 }); a.marca('form');
    await a.toque('#descricao', { depois: 0.15 });
    await a.digitar('Show Banda Horizonte', { cps: 18 });
    await a.espera(0.25);
    await a.toque('#valor', { depois: 0.15 });
    await a.digitar('900', { cps: 8 });
    await a.espera(0.3);
    await a.toque('#dataEvento', { depois: 0.1 });
    await a.page.fill('#dataEvento', '2027-01-23');
    await a.espera(0.5);
    await a.toque('#contratante', { depois: 0.15 });
    await a.digitar('Casa Vértice', { cps: 18 });
    await a.espera(0.4);
    await a.page.evaluate(() => document.activeElement && document.activeElement.blur());
    a.marca('salvar');
    await a.toque(texto(a, 'Salvar Freela'), { depois: 0.5 });
    await log(a, 'apos salvar');
    await a.sumirDedo();
    await a.espera(2.2);
  },
  // 3. Dar baixa num cachê atrasado
  async 'dar-baixa'(a) {
    await entrar(a);
    await a.iniciar();
    await a.espera(0.8);
    await a.toque(texto(a, 'Show Banda Aurora - monitor', { exact: false }), { depois: 1.2 }); a.marca('detalhes');
    await a.espera(0.6);
    await a.toque(texto(a, 'Marcar como Pago'), { depois: 0.9 }); a.marca('confirmar');
    await log(a, 'apos marcar');
    const c = a.page.getByRole('button', { name: 'Confirmar' }).first();
    if (await c.count()) await a.toque(c, { depois: 0.8 });
    await log(a, 'apos confirmar');
    const f = a.page.getByRole('button', { name: 'Fechar' }).first();
    if (await f.count() && await f.isVisible()) await a.toque(f, { depois: 0.6 });
    a.marca('pago');
    await a.sumirDedo();
    await rolarAqui(a, -600, { seg: 0.8 });
    await a.espera(2.0);
  },
  // 4. Invoice com PIX
  async invoice(a) {
    await entrar(a);
    await a.iniciar();
    await a.espera(0.6);
    await menu(a, 'Invoices'); a.marca('invoices');
    await a.toque(a.page.getByText('Nova invoice').first(), { depois: 1.0 }); a.marca('nova');
    const sel = a.page.locator('select').filter({ hasText: 'Casa Vértice' }).first();
    await a.toque(sel, { depois: 0.1 });
    const valor = await sel.evaluate(s => [...s.options].find(o => o.text.includes('Casa Vértice')).value);
    await sel.selectOption(valor);
    await a.espera(1.0);
    await log(a, 'servicos');
    await a.toque(texto(a, 'Continuar'), { depois: 1.0 }); a.marca('cobranca');
    await a.toque(texto(a, '7 dias'), { depois: 0.8 });
    await rolarAqui(a, 300, { seg: 1.0 });
    await a.espera(0.7);
    await a.toque(texto(a, 'Conferir'), { depois: 1.3 }); a.marca('conferir');
    await log(a, 'conferir');
    await a.sumirDedo();
    await a.espera(0.8);
    await rolarAqui(a, 420, { seg: 1.2 });
    await a.espera(1.0);
    await log(a, 'conferir-b');
    await rolarAqui(a, 420, { seg: 1.2 });
    await a.espera(1.4);
  },
  // 5. Meu caixa
  async caixa(a) {
    await entrar(a);
    await a.iniciar();
    await a.espera(0.6);
    await menu(a, 'Meu caixa'); a.marca('caixa');
    await a.sumirDedo();
    await a.espera(1.3);
    await rolarAqui(a, 330, { seg: 1.2 }); await a.espera(1.1);
    await rolarAqui(a, 400, { seg: 1.2 }); await a.espera(1.0);
    await rolarAqui(a, 520, { seg: 1.3 }); await a.espera(1.2);
    await rolarAqui(a, 400, { seg: 1.2 }); await a.espera(1.4);
  },
  // 6. Dashboard
  async dashboard(a) {
    await entrar(a);
    await a.iniciar();
    await a.espera(0.6);
    await menu(a, 'Dashboard'); a.marca('dashboard');
    await a.sumirDedo();
    await a.espera(1.4);
    for (const dy of [420, 520, 520, 520, 480]) { await rolarAqui(a, dy, { seg: 1.2 }); await a.espera(1.0); }
    await a.espera(0.6);
  },
  // 7. Mural do Freela
  async mural(a) {
    await entrar(a);
    await a.iniciar();
    await a.espera(0.6);
    await menu(a, 'Mural do Freela'); a.marca('mural');
    await a.sumirDedo();
    await a.espera(1.3);
    await rolarAqui(a, 300, { seg: 1.2 }); await a.espera(1.0);
    await rolarAqui(a, 430, { seg: 1.2 }); await a.espera(1.0);
    await rolarAqui(a, 430, { seg: 1.2 }); await a.espera(0.9);
    await rolarAqui(a, -1160, { seg: 1.1 }); await a.espera(0.4);
    a.marca('filtros');
    await a.toque(a.page.locator('button', { hasText: 'Vagas' }).first(), { depois: 1.5 }); a.marca('vagas');
    await a.toque(a.page.locator('button', { hasText: 'Freelas' }).first(), { depois: 1.5 }); a.marca('freelas');
    await a.sumirDedo();
    await rolarAqui(a, 260, { seg: 1.1 });
    await a.espera(1.4);
  },
  // 8. Contratantes
  async contratantes(a) {
    await entrar(a);
    await a.iniciar();
    await a.espera(0.6);
    await menu(a, 'Contratantes'); a.marca('contratantes');
    await a.espera(1.0);
    await a.toque(texto(a, 'Quem deve por mês'), { depois: 1.6 }); a.marca('por-mes');
    await log(a, 'por mes');
    await a.toque(texto(a, 'Por contratante'), { depois: 0.8 });
    await a.toque(texto(a, 'Casa Vértice'), { depois: 1.3 }); a.marca('ficha');
    await log(a, 'ficha');
    await a.sumirDedo();
    await rolarAqui(a, 380, { seg: 1.2 }); await a.espera(1.5);
  },
  // 9. Minha semana
  async semana(a) {
    await entrar(a);
    await a.iniciar();
    await a.espera(0.6);
    await menu(a, 'Minha semana'); a.marca('semana');
    await a.sumirDedo();
    await a.espera(1.4);
    await rolarAqui(a, 380, { seg: 1.3 }); await a.espera(1.2);
    await rolarAqui(a, 380, { seg: 1.3 }); await a.espera(1.5);
  },
  // 10. Aviso do MEI ao abrir o mês
  async mei(a) {
    await a.iniciar();
    await a.espera(0.8);
    await a.toque(ENTRAR, { depois: 0.4 }); a.marca('aviso');
    await a.sumirDedo();
    await a.espera(3.0);
    await a.toque(texto(a, 'Entendi'), { depois: 0.8 });
    await a.toque('button[data-dica*="MEI" i]', { depois: 1.4 }).catch(e => console.log('sem botao mei', e.message.split('\n')[0]));
    await log(a, 'mei config');
    await a.sumirDedo();
    await a.espera(1.5);
  },
  // 11. Modo escuro
  async escuro(a) {
    await entrar(a);
    await a.iniciar();
    await a.espera(0.9);
    await a.toque(a.page.locator('button', { hasText: '🌙' }).first(), { depois: 1.2 }); a.marca('escuro');
    await a.sumirDedo();
    await rolarAqui(a, 420, { seg: 1.3 }); await a.espera(0.9);
    await rolarAqui(a, -420, { seg: 1.2 }); await a.espera(1.2);
  },
};

const nome = process.argv[2];
if (!R[nome]) { console.log('roteiros:', Object.keys(R).join(', ')); process.exit(1); }
setTimeout(() => { console.log(`[${nome}] TEMPO ESGOTADO`); process.exit(1); }, Number(process.env.TETO || 150000));
const storage = nome === 'mei' ? { controle_freelas_mei_avisos: {} } : {};
try { await gravar(nome, R[nome], { storage, saida: './clips', semApi: nome === 'mural' }); } catch { process.exitCode = 1; }
process.exit();
