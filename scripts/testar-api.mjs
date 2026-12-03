// Testa o servidor (public/api) de ponta a ponta, na própria máquina.
// Uso: npm run test:api   (precisa do PHP instalado; não roda na publicação)
//
// Sobe o servidor embutido do PHP com um banco vazio numa pasta temporária, liga o
// login de teste e percorre: contas, perfil, posts, moderação, interesses, denúncias e rede.

import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync, readdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const porta = 8651;
const base = `http://127.0.0.1:${porta}/api/index.php`;
const dados = mkdtempSync(join(tmpdir(), 'cf-api-'));

// Patrocinadores de teste (em produção a lista é o public/patrocinadores.json)
writeFileSync(join(dados, 'patrocinadores.json'), JSON.stringify({ versao: 1, patrocinadores: [
    { id: 'audio-pro', nome: 'Áudio Pro', cota: 'oferecimento', areas: ['audio'] },
    { id: 'locadora', nome: 'Locadora Palco', cota: 'apoio', areas: 'todas' },
] }));

const php = spawn('php', ['-S', `127.0.0.1:${porta}`, '-t', join(raiz, 'public')], {
    env: { ...process.env, CF_DEV_LOGIN: '1', CF_DADOS: dados, CF_PATROCINADORES: join(dados, 'patrocinadores.json') },
    stdio: ['ignore', 'ignore', 'pipe'],
});
let logPhp = '';
php.stderr.on('data', d => { logPhp += d; });

let falhas = 0;
let total = 0;
const confere = (nome, condicao, detalhe = '') => {
    total++;
    if (condicao) return;
    falhas++;
    console.error(`  ✗ ${nome}${detalhe ? ` → ${detalhe}` : ''}`);
};

const chamar = async (rota, { token, corpo, metodo } = {}) => {
    const [caminho, consulta] = rota.split('?');
    const url = `${base}?r=${caminho}${consulta ? `&${consulta}` : ''}`;
    const resposta = await fetch(url, {
        method: metodo || (corpo ? 'POST' : 'GET'),
        headers: { ...(corpo ? { 'Content-Type': 'application/json' } : {}), ...(token ? { 'X-CF-Sessao': token } : {}) },
        body: corpo ? JSON.stringify(corpo) : undefined,
    });
    let json = null;
    try { json = await resposta.json(); } catch { /* resposta sem JSON */ }
    return { status: resposta.status, ...(json || {}) };
};

// PNG de verdade (w × h, uma cor), para testar o envio do logo
const pngDataUrl = (w, h) => {
    const crc = (buf) => {
        let c = ~0;
        for (const byte of buf) { c ^= byte; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xEDB88320 & -(c & 1)); }
        return (~c) >>> 0;
    };
    const bloco = (tipo, dados) => {
        const t = Buffer.from(tipo, 'ascii');
        const tam = Buffer.alloc(4); tam.writeUInt32BE(dados.length);
        const c = Buffer.alloc(4); c.writeUInt32BE(crc(Buffer.concat([t, dados])));
        return Buffer.concat([tam, t, dados, c]);
    };
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
    const linhas = Buffer.alloc((w * 3 + 1) * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) linhas.set([14, 165, 233], y * (w * 3 + 1) + 1 + x * 3);
    const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloco('IHDR', ihdr), bloco('IDAT', deflateSync(linhas)), bloco('IEND', Buffer.alloc(0))]);
    return `data:image/png;base64,${png.toString('base64')}`;
};

const esperarServidor = async () => {
    for (let i = 0; i < 50; i++) {
        try { const r = await fetch(`${base}?r=estado`); if (r.ok) return; } catch { /* ainda subindo */ }
        await new Promise(r => setTimeout(r, 100));
    }
    throw new Error('O servidor PHP não subiu. O PHP está instalado?');
};

const entrar = async (email, nome) => {
    const r = await chamar('entrar', { corpo: { dev_email: email, dev_nome: nome } });
    if (!r.ok) throw new Error(`login de teste falhou (${email}): ${JSON.stringify(r)}`);
    return r;
};

const perfilDe = (extra = {}) => ({
    tipos: ['freela'], nome: 'Fulano', cidade: 'São Paulo', uf: 'SP', areas: ['audio'],
    funcoes: { audio: ['Técnico de PA'] }, conteudos: ['freelas', 'cursos'], sobre: '', whatsapp: '',
    mostrar_email: false, visivel: false, ...extra,
});

const amanha = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
const postDe = (extra = {}) => ({
    tipo: 'curso', titulo: 'Curso de RF para shows', texto: 'Dois dias de teoria e prática com sistemas sem fio.',
    areas: ['audio'], data: amanha, hora: '09:00', local: 'São Paulo', valor: 'R$ 380',
    contato: { whatsapp: '11999990000' }, ...extra,
});

try {
    await esperarServidor();

    // ---- estado e rotas
    const estado = await chamar('estado');
    confere('estado ativo', estado.ok && estado.ativo === true && estado.dev === true, JSON.stringify(estado));
    confere('rota desconhecida = 404', (await chamar('nao-existe')).status === 404);
    confere('método errado = 405', (await chamar('entrar')).status === 405);
    confere('sem sessão = 401', (await chamar('eu')).status === 401);
    confere('token do Google inválido = 401', (await chamar('entrar', { corpo: { access_token: 'x'.repeat(40) } })).status === 401);
    confere('posts públicos sem login', (await chamar('posts')).ok === true);
    const lib = await fetch(`http://127.0.0.1:${porta}/api/_lib/base.php`);
    confere('biblioteca não responde direto', lib.status === 404, String(lib.status));

    // ---- contas
    const admin = await entrar('admin@dev.local', 'Admin');
    const ana = await entrar('ana@dev.local', 'Ana Freela');
    const bia = await entrar('bia@dev.local', 'Bia Parceira');
    const caio = await entrar('caio@dev.local', 'Caio');
    confere('admin reconhecido', admin.usuario.admin === true);
    confere('usuário comum não é admin', ana.usuario.admin === false && ana.novo === true);
    confere('segundo login é a mesma conta', (await entrar('ana@dev.local', 'Outro nome')).usuario.id === ana.usuario.id);

    // ---- perfil
    let r = await chamar('perfil', { token: ana.token, corpo: { perfil: perfilDe({ nome: 'Ana Souza', visivel: true, whatsapp: '(11) 98888-7777', mostrar_email: true, funcoes: { audio: ['Técnico de PA', 'Afinador de sistema', 'técnico de pa'], bar_alimentacao: ['Garçom'] }, areas: ['audio', 'inexistente'] }) } });
    confere('perfil salvo', r.ok && r.perfil.nome === 'Ana Souza' && r.perfil.visivel === true, JSON.stringify(r));
    confere('área desconhecida some', r.ok && r.perfil.areas.length === 1);
    confere('função repetida some e a de outra área não entra', r.ok && r.perfil.funcoes.audio.length === 2 && !r.perfil.funcoes.bar_alimentacao);
    confere('whatsapp só com números', r.ok && r.perfil.whatsapp === '11988887777');
    r = await chamar('perfil', { token: bia.token, corpo: { perfil: perfilDe({ tipos: ['parceiro'], nome: 'Bia Produções', areas: ['audio', 'iluminacao'], visivel: true, cidade: 'Rio de Janeiro', uf: 'RJ', funcoes: {} }) } });
    confere('perfil de parceiro salvo', r.ok && r.perfil.tipos[0] === 'parceiro');
    r = await chamar('perfil', { token: caio.token, corpo: { perfil: perfilDe({ nome: '', visivel: true }) } });
    confere('sem nome não entra na rede', r.ok && r.perfil.visivel === false);
    r = await chamar('eu', { token: ana.token });
    confere('"eu" devolve perfil e avisos', r.ok && r.perfil.nome === 'Ana Souza' && r.avisos.pedidos_contato === 0);

    // ---- publicar
    r = await chamar('posts/criar', { token: ana.token, corpo: { post: postDe() } });
    confere('freela não publica', r.status === 403 && r.erro === 'so_parceiro', JSON.stringify(r));
    r = await chamar('posts/criar', { token: bia.token, corpo: { post: postDe({ titulo: 'abc' }) } });
    confere('título curto recusado', r.status === 400 && r.erro === 'titulo');
    r = await chamar('posts/criar', { token: bia.token, corpo: { post: postDe({ areas: [] }) } });
    confere('post sem área recusado', r.status === 400 && r.erro === 'areas');
    r = await chamar('posts/criar', { token: bia.token, corpo: { post: postDe({ link: 'http://inseguro.com' }) } });
    confere('link sem https recusado', r.status === 400 && r.erro === 'link');
    r = await chamar('posts/criar', { token: bia.token, corpo: { post: postDe({ instagram: 'https://exemplo.com/p/1' }) } });
    confere('instagram de outro site recusado', r.status === 400 && r.erro === 'instagram');
    r = await chamar('posts/criar', { token: bia.token, corpo: { post: postDe({ data: '2020-01-01' }) } });
    confere('data passada recusada', r.status === 400 && r.erro === 'datas');
    r = await chamar('posts/criar', { token: bia.token, corpo: { post: postDe({ tipo: 'comunicado' }) } });
    confere('comunicado só do admin', r.status === 400 && r.erro === 'tipo');

    r = await chamar('posts/criar', { token: bia.token, corpo: { post: postDe({ areas: 'todas', instagram: 'https://www.instagram.com/p/ABC123/' }) } });
    confere('"todas as áreas" recusado para parceiro comum', r.status === 400 && r.erro === 'areas', JSON.stringify(r));
    r = await chamar('posts/criar', { token: bia.token, corpo: { post: postDe({ instagram: 'https://www.instagram.com/p/ABC123/' }) } });
    confere('post do parceiro fica pendente', r.ok && r.status === 'pendente', JSON.stringify(r));
    const postBia = r.id;
    confere('pendente não aparece no mural', !(await chamar('posts')).posts.some(p => p.id === postBia));
    r = await chamar('meus-posts', { token: bia.token });
    confere('aparece em "meus posts" como pendente', r.ok && r.posts.length === 1 && r.posts[0].status === 'pendente');

    // ---- moderação
    confere('não admin não modera', (await chamar('admin/pendentes', { token: bia.token })).status === 403);
    r = await chamar('admin/pendentes', { token: admin.token });
    confere('admin vê o pendente', r.ok && r.posts.length === 1 && r.posts[0].autor_email === 'bia@dev.local');
    r = await chamar('admin/moderar', { token: admin.token, corpo: { id: postBia, acao: 'aprovar' } });
    confere('admin aprova', r.ok === true, JSON.stringify(r));
    r = await chamar('posts');
    const noMural = r.posts.find(p => p.id === postBia);
    confere('aprovado aparece no mural', !!noMural && noMural.autor.nome === 'Bia Produções' && noMural.contato.whatsapp === '11999990000' && noMural.areas[0] === 'audio');
    confere('post traz data de publicação e validade', !!noMural && /^\d{4}-\d{2}-\d{2}$/.test(noMural.publicado_em) && noMural.expira_em === amanha);

    r = await chamar('posts/criar', { token: admin.token, corpo: { post: postDe({ tipo: 'comunicado', titulo: 'Aviso geral', areas: 'todas', data: null, hora: null }) } });
    confere('admin publica direto, para todas as áreas', r.ok && r.status === 'aprovado', JSON.stringify(r));
    const postAdmin = r.id;

    r = await chamar('posts/criar', { token: bia.token, corpo: { post: postDe({ titulo: 'Post para rejeitar' }) } });
    const postRejeitado = r.id;
    await chamar('admin/moderar', { token: admin.token, corpo: { id: postRejeitado, acao: 'rejeitar', motivo: 'Sem relação com eventos' } });
    r = await chamar('meus-posts', { token: bia.token });
    confere('rejeitado mostra o motivo ao dono', r.posts.find(p => p.id === postRejeitado)?.motivo === 'Sem relação com eventos');

    // ---- interesse
    r = await chamar('interesse', { token: bia.token, corpo: { post_id: postBia, mensagem: 'x' } });
    confere('interesse no próprio post recusado', r.status === 400 && r.erro === 'proprio');
    r = await chamar('interesse', { corpo: { post_id: postBia, mensagem: 'x' } });
    confere('interesse sem login = 401', r.status === 401);
    r = await chamar('interesse', { token: ana.token, corpo: { post_id: postBia, mensagem: 'Olá! Tenho interesse.', whatsapp: '11988887777', com_email: true } });
    confere('interesse registrado', r.ok === true, JSON.stringify(r));
    await chamar('interesse', { token: ana.token, corpo: { post_id: postBia, mensagem: 'Mensagem nova', whatsapp: '11988887777', com_email: false } });
    await chamar('interesse', { token: caio.token, corpo: { post_id: postBia, mensagem: 'Também quero' } });
    r = await chamar('posts', { token: ana.token });
    confere('mural marca os meus interesses', r.meus_interesses.includes(postBia));
    confere('quem não é dono não vê interessados', (await chamar(`interessados?id=${postBia}`, { token: ana.token })).status === 403);
    r = await chamar(`interessados?id=${postBia}`, { token: bia.token });
    const daAna = r.ok && r.interessados.find(i => i.nome === 'Ana Souza');
    confere('dono vê os interessados (sem repetir)', r.ok && r.interessados.length === 2 && !!daAna, JSON.stringify(r));
    confere('interesse atualizado: mensagem nova e e-mail não compartilhado', !!daAna && daAna.mensagem === 'Mensagem nova' && daAna.email === null && daAna.whatsapp === '11988887777');
    r = await chamar('meus-posts', { token: bia.token });
    confere('contador de interessados', r.posts.find(p => p.id === postBia)?.interessados === 2);
    await chamar('interesse/remover', { token: caio.token, corpo: { post_id: postBia } });
    confere('interesse removido', (await chamar(`interessados?id=${postBia}`, { token: bia.token })).interessados.length === 1);

    // ---- denúncias
    const dani = await entrar('dani@dev.local', 'Dani');
    await chamar('denuncia', { token: ana.token, corpo: { post_id: postBia, motivo: 'Golpe' } });
    await chamar('denuncia', { token: ana.token, corpo: { post_id: postBia, motivo: 'Golpe mesmo' } });
    await chamar('denuncia', { token: caio.token, corpo: { post_id: postBia, motivo: 'Parece falso' } });
    confere('duas denúncias: segue no ar', (await chamar('posts')).posts.some(p => p.id === postBia));
    r = await chamar('admin/denuncias', { token: admin.token });
    confere('admin vê as denúncias agrupadas', r.ok && r.denuncias.length === 1 && r.denuncias[0].denuncias.length === 2, JSON.stringify(r));
    await chamar('denuncia', { token: dani.token, corpo: { post_id: postBia, motivo: '' } });
    confere('três denúncias: sai do ar até revisão', !(await chamar('posts')).posts.some(p => p.id === postBia));
    await chamar('admin/moderar', { token: admin.token, corpo: { id: postBia, acao: 'aprovar' } });
    confere('admin devolve ao ar e zera denúncias', (await chamar('posts')).posts.some(p => p.id === postBia) && (await chamar('admin/denuncias', { token: admin.token })).denuncias.length === 0);
    for (const t of [ana.token, caio.token, dani.token]) await chamar('denuncia', { token: t, corpo: { post_id: postAdmin, motivo: 'x' } });
    confere('post da administração não sai por denúncia', (await chamar('posts')).posts.some(p => p.id === postAdmin));

    // ---- rede de contatos
    confere('rede exige login', (await chamar('membros')).status === 401);
    r = await chamar('membros', { token: ana.token });
    confere('lista só quem está visível, sem eu mesma', r.ok && r.membros.length === 1 && r.membros[0].nome === 'Bia Produções', JSON.stringify(r));
    confere('cartão não expõe contato', r.ok && !('whatsapp' in r.membros[0]) && !('email' in r.membros[0]));
    confere('busca por função, sem acento', (await chamar('membros?q=tecnico%20pa', { token: bia.token })).membros.length === 1);
    confere('busca que não acha', (await chamar('membros?q=xyzxyz', { token: bia.token })).membros.length === 0);
    confere('filtro por área', (await chamar('membros?area=iluminacao', { token: ana.token })).membros.length === 1 && (await chamar('membros?area=logistica', { token: ana.token })).membros.length === 0);
    confere('filtro por estado', (await chamar('membros?uf=RJ', { token: ana.token })).membros.length === 1 && (await chamar('membros?uf=SP', { token: ana.token })).membros.length === 0);
    confere('filtro por tipo', (await chamar('membros?tipo=parceiro', { token: ana.token })).membros.length === 1 && (await chamar('membros?tipo=freela', { token: ana.token })).membros.length === 0);

    r = await chamar('contato/pedir', { token: ana.token, corpo: { para: ana.usuario.id } });
    confere('pedido para si mesma recusado', r.status === 400);
    r = await chamar('contato/pedir', { token: ana.token, corpo: { para: caio.usuario.id } });
    confere('pedido para quem não está na rede recusado', r.status === 404);
    r = await chamar('contato/pedir', { token: ana.token, corpo: { para: bia.usuario.id, mensagem: 'Oi, Bia! Trabalho com PA.' } });
    confere('pedido de contato enviado', r.ok && r.status === 'pendente', JSON.stringify(r));
    r = await chamar('contatos', { token: bia.token });
    confere('quem recebe vê o pedido, sem o contato', r.ok && r.recebidos.length === 1 && r.recebidos[0].membro.nome === 'Ana Souza' && !('whatsapp' in r.recebidos[0]));
    confere('aviso de pedido pendente', (await chamar('eu', { token: bia.token })).avisos.pedidos_contato === 1);
    confere('relação aparece na busca', (await chamar('membros', { token: bia.token })).membros[0].relacao === 'pedido_recebido');
    r = await chamar('contato/responder', { token: ana.token, corpo: { id: r.recebidos[0].contato_id, aceitar: true } });
    confere('quem pediu não pode aceitar por conta própria', r.status === 404);
    const pedido = (await chamar('contatos', { token: bia.token })).recebidos[0].contato_id;
    r = await chamar('contato/responder', { token: bia.token, corpo: { id: pedido, aceitar: true } });
    confere('pedido aceito', r.ok === true);
    r = await chamar('contatos', { token: bia.token });
    confere('depois de aceito, vê WhatsApp e e-mail (quando liberado)', r.aceitos.length === 1 && r.aceitos[0].whatsapp === '11988887777' && r.aceitos[0].email === 'ana@dev.local', JSON.stringify(r.aceitos));
    r = await chamar('contatos', { token: ana.token });
    confere('o outro lado só vê o que a pessoa liberou', r.aceitos.length === 1 && r.aceitos[0].whatsapp === null && r.aceitos[0].email === null);
    await chamar('contato/remover', { token: ana.token, corpo: { id: pedido } });
    confere('contato desfeito', (await chamar('contatos', { token: bia.token })).aceitos.length === 0);

    // Pedidos cruzados viram contato na hora
    await chamar('contato/pedir', { token: bia.token, corpo: { para: ana.usuario.id } });
    r = await chamar('contato/pedir', { token: ana.token, corpo: { para: bia.usuario.id } });
    confere('pedidos cruzados viram contato', r.ok && r.status === 'aceito');

    // ---- Pedidos de patrocínio pela página Anuncie ----
    const pedidoDe = (extra = {}) => ({
        empresa: 'Áudio Pro', contato: 'Marina', whatsapp: '(11) 91234-5678', email: 'marina@audio.pro', site: 'https://audio.pro',
        frase: 'Sistemas sem fio para técnicos.', cor: '#0EA5E9', mensagem: 'Queremos exclusividade em Áudio.', aceite: true,
        interesse: { lotes: ['cartao', 'post', 'inventado'], publico: 'uf', areas: ['audio', 'nao-existe'], ufs: ['SP', 'XX'], periodo: 'trimestre', inicio: '2027-01-10' },
        ...extra,
    });
    r = await chamar('patro/pedido', { corpo: pedidoDe({ empresa: ' ' }) });
    confere('pedido sem marca é recusado', r.status === 400 && r.erro === 'empresa', JSON.stringify(r));
    r = await chamar('patro/pedido', { corpo: pedidoDe({ whatsapp: '123', email: 'nao-e-email' }) });
    confere('pedido sem contato é recusado', r.status === 400 && r.erro === 'contato', JSON.stringify(r));
    r = await chamar('patro/pedido', { corpo: pedidoDe({ aceite: false }) });
    confere('pedido sem a autorização é recusado', r.status === 400 && r.erro === 'aceite', JSON.stringify(r));
    r = await chamar('patro/pedido', { corpo: pedidoDe({ logo: `data:image/png;base64,${Buffer.from('<?php echo 1; ?>').toString('base64')}` }) });
    confere('arquivo que não é imagem é recusado', r.status === 400 && r.erro === 'imagem', JSON.stringify(r));
    r = await chamar('patro/pedido', { corpo: pedidoDe({ logo: 'data:image/svg+xml;base64,PHN2Zy8+' }) });
    confere('SVG é recusado', r.status === 400 && r.erro === 'imagem', JSON.stringify(r));
    r = await chamar('patro/pedido', { corpo: pedidoDe({ site_web: 'http://spam' }) });
    confere('robô no campo escondido recebe ok e não grava', r.ok === true && r.id === 'ok', JSON.stringify(r));
    r = await chamar('patro/pedido', { corpo: pedidoDe({ logo: pngDataUrl(40, 20) }) });
    confere('pedido com logo é guardado sem pedir conta', r.ok === true && /^[a-f0-9]{16}$/.test(r.id || ''), JSON.stringify(r));
    const pedidoId = r.id;
    confere('logo fica fora do site, na pasta dos dados', readdirSync(join(dados, 'pedidos')).some(f => f === `${pedidoId}-logo.png`));
    confere('pedidos são só da administração', (await chamar('admin/pedidos')).status === 401 && (await chamar('admin/pedidos', { token: ana.token })).status === 403);
    confere('imagem do pedido é só da administração', (await chamar(`admin/pedido-imagem?id=${pedidoId}&tipo=logo`, { token: ana.token })).status === 403);
    r = await chamar('admin/pedidos', { token: admin.token });
    {
        const p = (r.pedidos || [])[0] || {};
        confere('admin vê o pedido limpo', r.ok && r.pedidos.length === 1 && p.empresa === 'Áudio Pro' && p.whatsapp === '11912345678' && p.cor === '#0ea5e9'
            && p.tem_logo === true && p.tem_arte === false && p.status === 'novo'
            && JSON.stringify(p.interesse.lotes) === '["cartao","post"]' && JSON.stringify(p.interesse.areas) === '["audio"]'
            && JSON.stringify(p.interesse.ufs) === '["SP"]' && p.interesse.periodo === 'trimestre' && p.interesse.inicio === '2027-01-10', JSON.stringify(p));
    }
    r = await chamar(`admin/pedido-imagem?id=${pedidoId}&tipo=logo`, { token: admin.token });
    confere('admin baixa o logo', r.ok && r.imagem === pngDataUrl(40, 20), (r.imagem || '').slice(0, 40));
    confere('arte que não veio = 404', (await chamar(`admin/pedido-imagem?id=${pedidoId}&tipo=arte`, { token: admin.token })).status === 404);
    r = await chamar('eu', { token: admin.token });
    confere('sino do admin conta o pedido novo', r.avisos && r.avisos.pedidos_patrocinio === 1, JSON.stringify(r.avisos));
    confere('resumo conta o pedido novo', (await chamar('admin/resumo', { token: admin.token })).pedidos_novos === 1);
    r = await chamar('admin/pedido', { token: admin.token, corpo: { id: pedidoId, status: 'respondido' } });
    confere('marcar como respondido', r.ok && (await chamar('eu', { token: admin.token })).avisos.pedidos_patrocinio === 0);
    await chamar('admin/pedido', { token: admin.token, corpo: { id: pedidoId, status: 'arquivado' } });
    confere('arquivado sai da lista principal', (await chamar('admin/pedidos', { token: admin.token })).pedidos.length === 0
        && (await chamar('admin/pedidos?arquivados=1', { token: admin.token })).pedidos.length === 1);
    r = await chamar('admin/pedido', { token: admin.token, corpo: { id: pedidoId, apagar: true } });
    confere('apagar leva o pedido e o logo', r.ok && (await chamar('admin/pedidos?arquivados=1', { token: admin.token })).pedidos.length === 0
        && !readdirSync(join(dados, 'pedidos')).some(f => f.startsWith(pedidoId)));
    confere('pedido inexistente = 404', (await chamar('admin/pedido', { token: admin.token, corpo: { id: 'a'.repeat(16), status: 'novo' } })).status === 404);
    let ultimoPedido = 200;
    for (let i = 0; i < 6; i++) ultimoPedido = (await chamar('patro/pedido', { corpo: pedidoDe({ empresa: `Marca ${i}` }) })).status;
    confere('limite diário de pedidos por visitante', ultimoPedido === 429, String(ultimoPedido));

    // ---- administração
    // ---- Patrocinadores: contagem de exibições e toques ----
    for (let i = 0; i < 3; i++) await chamar('patro/evento', { corpo: { id: 'audio-pro', tipo: 'v' } });
    r = await chamar('patro/evento', { corpo: { id: 'AUDIO-PRO', tipo: 'c' } });
    confere('conta exibição e toque sem pedir conta', r.ok === true, JSON.stringify(r));
    r = await chamar('patro/evento', { corpo: { id: 'marca-inventada', tipo: 'v' } });
    confere('não conta marca que não está publicada', r.ok === false && r.erro === 'patrocinador', JSON.stringify(r));
    r = await chamar('admin/patrocinio');
    confere('relatório de patrocínio exige admin', r.ok === false && r.erro === 'sem_sessao', JSON.stringify(r));
    r = await chamar('admin/patrocinio', { token: ana.token });
    confere('relatório de patrocínio recusa quem não é admin', r.ok === false, JSON.stringify(r));
    r = await chamar('admin/patrocinio', { token: admin.token });
    {
        const audio = (r.patrocinadores || []).find(x => x.id === 'audio-pro');
        const loc = (r.patrocinadores || []).find(x => x.id === 'locadora');
        confere('relatório soma exibições e toques', r.ok && audio && audio.nome === 'Áudio Pro' && audio.hoje[0] === 3 && audio.hoje[1] === 1 && audio.d7[0] === 3 && audio.d30[1] === 1 && audio.total[0] === 3, JSON.stringify(r));
        confere('marca sem exibição aparece zerada', loc && loc.total[0] === 0 && loc.no_ar === true && loc.desde === null, JSON.stringify(loc));
    }

    r = await chamar('admin/resumo', { token: admin.token });
    confere('resumo do admin', r.ok && r.usuarios === 5 && r.na_rede === 2 && r.parceiros === 1 && r.posts_no_ar === 2, JSON.stringify(r));
    r = await chamar('admin/funcoes', { token: admin.token });
    confere('relatório de funções', r.ok && r.funcoes.some(f => f.area === 'audio' && f.nome === 'Afinador de sistema' && f.n === 1), JSON.stringify(r));
    r = await chamar('admin/usuarios?q=bia', { token: admin.token });
    confere('busca de contas', r.ok && r.usuarios.length === 1 && r.usuarios[0].posts === 2);
    r = await chamar('admin/usuario', { token: admin.token, corpo: { id: bia.usuario.id, papel: 'verificado' } });
    confere('admin verifica o parceiro', r.ok === true);
    r = await chamar('posts/criar', { token: bia.token, corpo: { post: postDe({ titulo: 'Agora sem fila', areas: 'todas' }) } });
    confere('verificado publica direto', r.ok && r.status === 'aprovado', JSON.stringify(r));
    confere('selo de verificado no post', (await chamar('posts')).posts.find(p => p.id === postBia)?.autor.verificado === true);
    confere('admin não rebaixa a si mesmo', (await chamar('admin/usuario', { token: admin.token, corpo: { id: admin.usuario.id, papel: 'bloqueado' } })).status === 400);

    await chamar('admin/usuario', { token: admin.token, corpo: { id: bia.usuario.id, papel: 'bloqueado' } });
    confere('bloqueado perde a sessão', (await chamar('eu', { token: bia.token })).status === 401);
    confere('posts do bloqueado somem', !(await chamar('posts')).posts.some(p => p.autor.nome === 'Bia Produções'));
    confere('bloqueado some da rede', (await chamar('membros', { token: ana.token })).membros.length === 0);
    confere('bloqueado não entra de novo', (await chamar('entrar', { corpo: { dev_email: 'bia@dev.local' } })).status === 403);

    // ---- remover post, sair e excluir conta
    r = await chamar('posts/remover', { token: ana.token, corpo: { id: postAdmin } });
    confere('não remove post dos outros', r.status === 403);
    r = await chamar('posts/remover', { token: admin.token, corpo: { id: postAdmin } });
    confere('dono remove o post', r.ok && !(await chamar('posts')).posts.some(p => p.id === postAdmin));

    await chamar('sair', { token: caio.token, corpo: {} });
    confere('sair encerra a sessão', (await chamar('eu', { token: caio.token })).status === 401);
    r = await chamar('conta/excluir', { token: ana.token, corpo: {} });
    confere('conta excluída', r.ok && (await chamar('eu', { token: ana.token })).status === 401);
    r = await chamar('admin/resumo', { token: admin.token });
    confere('excluir apaga perfil e vínculos', r.usuarios === 4 && r.na_rede === 1 && r.contatos === 0, JSON.stringify(r));

    // ---- limite de uso
    let ultimo = 200;
    for (let i = 0; i < 8; i++) ultimo = (await chamar('posts/criar', { token: dani.token, corpo: { post: postDe() } })).status;
    confere('quem não é parceiro segue barrado', ultimo === 403);
    await chamar('perfil', { token: dani.token, corpo: { perfil: perfilDe({ tipos: ['parceiro'], nome: 'Dani' }) } });
    for (let i = 0; i < 8; i++) ultimo = (await chamar('posts/criar', { token: dani.token, corpo: { post: postDe({ titulo: `Post repetido ${i}` }) } })).status;
    confere('limite diário de posts', ultimo === 429, String(ultimo));
} catch (erro) {
    falhas++;
    console.error('Erro durante os testes:', erro);
} finally {
    php.kill();
    try { rmSync(dados, { recursive: true, force: true }); } catch { /* pasta temporária */ }
}

if (falhas) {
    if (logPhp.includes('Fatal') || logPhp.includes('Warning')) console.error(logPhp.split('\n').filter(l => /Fatal|Warning|Deprecated/.test(l)).slice(0, 10).join('\n'));
    console.error(`\n${falhas} de ${total} verificações falharam.`);
    process.exit(1);
}
const avisos = logPhp.split('\n').filter(l => /Fatal|Warning|Deprecated|Notice/.test(l));
if (avisos.length) {
    console.error(avisos.slice(0, 10).join('\n'));
    console.error('\nO servidor escreveu avisos do PHP.');
    process.exit(1);
}
console.log(`Servidor: ${total} verificações passaram.`);
