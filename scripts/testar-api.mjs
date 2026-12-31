// Testa o servidor (public/api) de ponta a ponta, na própria máquina.
// Uso: npm run test:api   (precisa do PHP instalado; não roda na publicação)
//
// Sobe o servidor embutido do PHP com um banco vazio numa pasta temporária, liga o
// login de teste e percorre: contas, perfil, posts, moderação, interesses, denúncias, rede e bloqueio.

import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { createHash, generateKeyPairSync, randomBytes, sign, verify } from 'node:crypto';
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

// Uma Apple de mentira, com chaves próprias: publica as chaves, troca o código e desfaz a ligação
const apple = { chaves: generateKeyPairSync('rsa', { modulusLength: 2048 }), app: generateKeyPairSync('ec', { namedCurve: 'P-256' }), pedidos: [], leituras: 0, dono: '', revogar: 200 };
const b64 = (v) => Buffer.from(typeof v === 'string' || Buffer.isBuffer(v) ? v : JSON.stringify(v)).toString('base64url');
const senhaDoAppConfere = (jwt) => {
    const [c, d, a] = String(jwt).split('.');
    const dados = JSON.parse(Buffer.from(d, 'base64url'));
    return JSON.parse(Buffer.from(c, 'base64url')).kid === 'TESTE12345' && dados.iss === 'EQUIPE1234' && dados.sub === 'br.com.pulodogatoead.controlefreelas'
        && dados.aud === 'https://appleid.apple.com' && verify('sha256', Buffer.from(`${c}.${d}`), { key: apple.app.publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(a, 'base64url'));
};
const servidorApple = createServer((pedido, resposta) => {
    let corpo = '';
    pedido.on('data', p => { corpo += p; });
    pedido.on('end', () => {
        const responder = (status, dados) => { resposta.writeHead(status, { 'Content-Type': 'application/json' }); resposta.end(JSON.stringify(dados)); };
        if (pedido.url === '/auth/keys') {
            apple.leituras++;
            return responder(200, { keys: [{ ...apple.chaves.publicKey.export({ format: 'jwk' }), kid: 'CHAVE1', alg: 'RS256', use: 'sig' }] });
        }
        const campos = Object.fromEntries(new URLSearchParams(corpo));
        const confere = senhaDoAppConfere(campos.client_secret);
        apple.pedidos.push({ rota: pedido.url, ...campos, senha: confere });
        if (!confere) return responder(400, { error: 'invalid_client' });
        if (pedido.url === '/auth/token') return responder(200, { refresh_token: `renova-${campos.code}`, id_token: `${b64({})}.${b64({ sub: apple.dono })}.x` });
        return responder(apple.revogar, {});
    });
});
await new Promise(pronto => servidorApple.listen(8652, '127.0.0.1', pronto));

// Comprovante como o que a Apple entrega ao app
const comprovante = (dados = {}, { chave = apple.chaves.privateKey, kid = 'CHAVE1', nonce = randomBytes(32).toString('hex') } = {}) => {
    const agora = Math.floor(Date.now() / 1000);
    const texto = `${b64({ alg: 'RS256', kid })}.${b64({
        iss: 'https://appleid.apple.com', aud: 'br.com.pulodogatoead.controlefreelas', iat: agora, exp: agora + 86400,
        nonce: createHash('sha256').update(nonce).digest('hex'), email_verified: true, ...dados,
    })}`;
    return { apple_token: `${texto}.${b64(sign('sha256', Buffer.from(texto), chave))}`, nonce };
};

const php = spawn('php', ['-S', `127.0.0.1:${porta}`, '-t', join(raiz, 'public')], {
    env: { ...process.env, CF_DEV_LOGIN: '1', CF_DADOS: dados, CF_PATROCINADORES: join(dados, 'patrocinadores.json'), CF_APPLE_TESTE: 'http://127.0.0.1:8652' },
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

    // Editar: o dono corrige; parceiro comum volta para revisão e os interessados ficam
    r = await chamar('posts/editar', { token: ana.token, corpo: { id: postBia, post: postDe({ titulo: 'Invasão' }) } });
    confere('quem não é dono não edita', r.status === 403, String(r.status));
    r = await chamar('posts/editar', { token: bia.token, corpo: { id: postBia, post: postDe({ titulo: 'ab' }) } });
    confere('edição passa pelas mesmas regras', r.status === 400, String(r.status));
    r = await chamar('posts/editar', { token: bia.token, corpo: { id: postBia, post: postDe({ titulo: 'Título corrigido', instagram: 'https://www.instagram.com/p/ABC123/' }) } });
    confere('parceiro edita e o post volta para revisão', r.ok && r.status === 'pendente', JSON.stringify(r));
    confere('editado some do mural até aprovar', !(await chamar('posts')).posts.some(p => p.id === postBia));
    await chamar('admin/moderar', { token: admin.token, corpo: { id: postBia, acao: 'aprovar' } });
    r = (await chamar('posts')).posts.find(p => p.id === postBia);
    confere('aprovado de novo com o texto novo', r?.titulo === 'Título corrigido' && !!r?.editado_em, JSON.stringify(r));
    await chamar('posts/vistos', { corpo: { ids: [postBia, 'lixo', postBia] } });
    await chamar('posts/vistos', { token: bia.token, corpo: { ids: [postBia] } });
    r = await chamar('meus-posts', { token: bia.token });
    confere('contador de aberturas (sem contar o dono)', r.posts.find(p => p.id === postBia)?.vistas === 1, JSON.stringify(r.posts.map(p => p.vistas)));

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
        interesse: { lotes: ['cartao', 'post', 'inventado'], publico: 'area', areas: ['audio', 'nao-existe'], regioes: ['norte_nordeste', 'marte'], periodo: 'trimestre', inicio: '2027-01-10' },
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
            && JSON.stringify(p.interesse.regioes) === '["norte_nordeste"]' && p.interesse.ufs === undefined && p.interesse.periodo === 'trimestre' && p.interesse.inicio === '2027-01-10', JSON.stringify(p));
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
    r = await chamar('patro/pedido', { corpo: pedidoDe({ interesse: { publico: 'area', areas: [], regioes: ['sudeste', 'sul_centro_oeste', 'norte_nordeste'] } }) });
    {
        const lista = (await chamar('admin/pedidos', { token: admin.token })).pedidos || [];
        const p = lista.find(x => x.id === r.id) || {};
        confere('as 3 regiões juntas viram Nacional e área vazia vira todas', r.ok && JSON.stringify(p.interesse?.regioes) === '[]' && p.interesse?.publico === 'todos', JSON.stringify(p.interesse));
        await chamar('admin/pedido', { token: admin.token, corpo: { id: r.id, apagar: true } });
    }
    let ultimoPedido = 200;
    for (let i = 0; i < 5; i++) ultimoPedido = (await chamar('patro/pedido', { corpo: pedidoDe({ empresa: `Marca ${i}` }) })).status;
    confere('limite diário de pedidos por visitante', ultimoPedido === 429, String(ultimoPedido));

    // ---- LinkedIn e Instagram no perfil
    const perfilAna = (await chamar('eu', { token: ana.token })).perfil; // mantém o resto do perfil como estava
    r = await chamar('perfil', { token: ana.token, corpo: { perfil: { ...perfilAna, linkedin: 'javascript:alert(1)' } } });
    confere('LinkedIn inválido recusado', r.status === 400 && r.erro === 'linkedin', JSON.stringify(r));
    r = await chamar('perfil', { token: ana.token, corpo: { perfil: { ...perfilAna, linkedin: 'https://evil.com/linkedin.com/in/ana' } } });
    confere('endereço de outro site recusado', r.status === 400, JSON.stringify(r));
    r = await chamar('perfil', { token: ana.token, corpo: { perfil: { ...perfilAna, linkedin: 'linkedin.com/in/ana-souza/', instagram: '@ana.som' } } });
    confere('aceita endereço sem https e @ do Instagram', r.ok && r.perfil.linkedin === 'https://www.linkedin.com/in/ana-souza' && r.perfil.instagram === 'https://www.instagram.com/ana.som', JSON.stringify(r.perfil));
    confere('links aparecem no cartão da Rede', (await chamar('membros', { token: bia.token })).membros.find(m => m.nome === 'Ana Souza')?.linkedin === 'https://www.linkedin.com/in/ana-souza');
    r = await chamar(`interessados?id=${postBia}`, { token: bia.token });
    confere('anunciante vê o LinkedIn de quem se interessou', r.interessados.find(i => i.nome === 'Ana Souza')?.linkedin === 'https://www.linkedin.com/in/ana-souza', JSON.stringify(r.interessados));

    // ---- registro profissional (DRT/SRTE) no perfil e vaga que exige
    r = await chamar('perfil', { token: ana.token, corpo: { perfil: { ...perfilAna, linkedin: 'linkedin.com/in/ana-souza', drt: ' 12.345/sp <b>', drt_uf: 'SP', drt_categoria: 'tecnico' } } });
    confere('DRT guardado limpo', r.ok && r.perfil.drt === '12.345/SPB' && r.perfil.drt_uf === 'SP' && r.perfil.drt_categoria === 'tecnico', JSON.stringify(r.perfil));
    r = await chamar('perfil', { token: ana.token, corpo: { perfil: { ...r.perfil, drt: '12345', drt_uf: 'XX', drt_categoria: 'inventada' } } });
    confere('UF e categoria inválidas ficam vazias', r.ok && r.perfil.drt === '12345' && r.perfil.drt_uf === '' && r.perfil.drt_categoria === '', JSON.stringify(r.perfil));
    await chamar('perfil', { token: ana.token, corpo: { perfil: { ...r.perfil, drt_uf: 'SP', drt_categoria: 'tecnico' } } });
    {
        const m = await chamar('membros?drt=1', { token: bia.token });
        confere('busca da Rede só com DRT', m.membros.length >= 1 && m.membros.every(x => !!x.drt) && m.membros.find(x => x.nome === 'Ana Souza')?.drt?.numero === '12345', JSON.stringify(m.membros));
        confere('cartão da Rede traz o DRT', (await chamar('membros', { token: bia.token })).membros.find(x => x.nome === 'Ana Souza')?.drt?.uf === 'SP');
    }
    r = await chamar('posts/criar', { token: bia.token, corpo: { post: postDe({ tipo: 'vaga', titulo: 'Técnico de PA com DRT', exige_drt: true }) } });
    const postDrt = r.id;
    await chamar('admin/moderar', { token: admin.token, corpo: { id: postDrt, acao: 'aprovar' } });
    confere('vaga que exige DRT aparece marcada', (await chamar('posts')).posts.find(p => p.id === postDrt)?.exige_drt === true);
    r = await chamar('posts/criar', { token: bia.token, corpo: { post: postDe({ titulo: 'Curso sem DRT', exige_drt: true }) } });
    await chamar('admin/moderar', { token: admin.token, corpo: { id: r.id, acao: 'aprovar' } });
    confere('curso não exige DRT', (await chamar('posts')).posts.find(p => p.id === r.id)?.exige_drt === false);
    await chamar('posts/remover', { token: bia.token, corpo: { id: r.id } });
    r = await chamar('interesse', { token: caio.token, corpo: { post_id: postDrt, mensagem: 'Quero' } });
    confere('sem DRT não se candidata à vaga que exige', r.status === 400 && r.erro === 'sem_drt', JSON.stringify(r));
    r = await chamar('interesse', { token: ana.token, corpo: { post_id: postDrt, mensagem: 'Tenho DRT' } });
    confere('com DRT se candidata', r.ok, JSON.stringify(r));
    r = await chamar(`interessados?id=${postDrt}`, { token: bia.token });
    confere('anunciante vê o DRT de quem se interessou', r.interessados.find(i => i.nome === 'Ana Souza')?.drt?.numero === '12345', JSON.stringify(r.interessados));
    await chamar('posts/remover', { token: bia.token, corpo: { id: postDrt } }); // as contagens do resumo, mais abaixo, não contam estes

    // ---- comentários nos posts
    confere('comentários abertos para leitura', (await chamar(`comentarios?id=${postBia}`)).comentarios?.length === 0);
    confere('comentar exige conta', (await chamar('comentario', { corpo: { post_id: postBia, texto: 'Oi' } })).status === 401);
    confere('comentário vazio recusado', (await chamar('comentario', { token: ana.token, corpo: { post_id: postBia, texto: ' ' } })).status === 400);
    r = await chamar('comentario', { token: ana.token, corpo: { post_id: postBia, texto: 'Tem certificado?' } });
    confere('comentário publicado', r.ok && r.id > 0, JSON.stringify(r));
    const comentarioAna = r.id;
    r = await chamar('comentario', { token: ana.token, corpo: { post_id: postBia, texto: 'Tem certificado?' } });
    confere('toque duplo não repete o comentário', r.ok && r.repetido === true);
    await chamar('comentario', { token: bia.token, corpo: { post_id: postBia, texto: 'Tem sim, de 16 horas.' } });
    r = await chamar(`comentarios?id=${postBia}`, { token: ana.token });
    confere('lista em ordem, marca o meu e o do autor do post', r.comentarios.length === 2 && r.comentarios[0].meu === true && r.comentarios[0].nome === 'Ana Souza'
        && r.comentarios[1].autor_do_post === true && r.comentarios[1].pode_apagar === false, JSON.stringify(r.comentarios));
    confere('mural mostra a contagem de comentários', (await chamar('posts')).posts.find(p => p.id === postBia)?.comentarios === 2);
    confere('estranho não apaga comentário', (await chamar('comentario/remover', { token: caio.token, corpo: { id: comentarioAna } })).status === 403);
    for (const t of [caio.token, dani.token]) await chamar('comentario/denunciar', { token: t, corpo: { id: comentarioAna } });
    confere('duas denúncias: comentário segue visível', (await chamar(`comentarios?id=${postBia}`)).comentarios.length === 2);
    await chamar('comentario/denunciar', { token: bia.token, corpo: { id: comentarioAna } });
    confere('três denúncias escondem o comentário', (await chamar(`comentarios?id=${postBia}`)).comentarios.length === 1);
    r = await chamar('admin/comentarios', { token: admin.token });
    confere('admin vê o comentário denunciado', r.ok && r.comentarios.length === 1 && r.comentarios[0].oculto === true && r.comentarios[0].denuncias === 3, JSON.stringify(r));
    await chamar('admin/comentario', { token: admin.token, corpo: { id: comentarioAna, acao: 'liberar' } });
    confere('admin libera e o comentário volta', (await chamar(`comentarios?id=${postBia}`)).comentarios.length === 2);
    confere('dono do post apaga comentário', (await chamar('comentario/remover', { token: bia.token, corpo: { id: comentarioAna } })).ok === true
        && (await chamar(`comentarios?id=${postBia}`)).comentarios.length === 1);

    // ---- contratação: Bia (contratante) convida Ana (freela)
    const trabalho = (extra = {}) => ({ titulo: 'Técnico de PA no festival', descricao: 'Montagem às 14h.', data: amanha, hora_inicio: '18:00', hora_fim: '23:00', local: 'Parque', valor: 600, vencimento: amanha, ...extra });
    confere('convite só para contato da Rede', (await chamar('job/convidar', { token: bia.token, corpo: { para: caio.usuario.id, job: trabalho() } })).status === 403);
    confere('convite sem data recusado', (await chamar('job/convidar', { token: bia.token, corpo: { para: ana.usuario.id, job: trabalho({ data: '' }) } })).status === 400);
    r = await chamar('job/convidar', { token: bia.token, corpo: { para: ana.usuario.id, job: trabalho() } });
    confere('convite enviado', r.ok && /^j[a-f0-9]{16}$/.test(r.id), JSON.stringify(r));
    const job = r.id;
    confere('aviso de convite para o freela', (await chamar('eu', { token: ana.token })).avisos.trabalhos === 1);
    r = await chamar('jobs', { token: ana.token });
    confere('freela vê o convite com quem convidou', r.jobs.length === 1 && r.jobs[0].papel === 'freela' && r.jobs[0].outro.nome === 'Bia Produções' && r.jobs[0].valor === 600 && r.jobs[0].status === 'convite', JSON.stringify(r.jobs));
    confere('terceiro não enxerga o trabalho', (await chamar('jobs', { token: caio.token })).jobs.length === 0 && (await chamar('job/responder', { token: caio.token, corpo: { id: job, aceitar: true } })).status === 404);
    confere('contratante não aceita o próprio convite', (await chamar('job/responder', { token: bia.token, corpo: { id: job, aceitar: true } })).status === 400);
    confere('não cobra antes de aceitar', (await chamar('job/cobrar', { token: ana.token, corpo: { id: job } })).status === 400);
    r = await chamar('job/responder', { token: ana.token, corpo: { id: job, aceitar: true } });
    confere('freela aceita', r.ok && r.status === 'aceito');
    confere('avaliação só depois da data', (await chamar('job/avaliar', { token: ana.token, corpo: { id: job, nota: 5 } })).status === 400);
    confere('PIX inválido recusado', (await chamar('job/cobrar', { token: ana.token, corpo: { id: job, pix: 'qualquer coisa' } })).status === 400);
    const pix = '00020126360014br.gov.bcb.pix0114+55119999900005204000053039865406600.005802BR5903Ana6009Sao Paulo62070503***6304ABCD';
    r = await chamar('job/cobrar', { token: ana.token, corpo: { id: job, mensagem: 'Segue a cobrança.', pix } });
    confere('freela entrega a cobrança', r.ok === true, JSON.stringify(r));
    r = await chamar('jobs', { token: bia.token });
    confere('contratante recebe a cobrança com o PIX', r.jobs[0].status === 'cobrado' && r.jobs[0].cobranca_pix === pix && (await chamar('eu', { token: bia.token })).avisos.trabalhos === 1);
    confere('freela não marca "paguei"', (await chamar('job/pagar', { token: ana.token, corpo: { id: job } })).status === 400);
    confere('contratante informa o pagamento', (await chamar('job/pagar', { token: bia.token, corpo: { id: job } })).ok === true);
    r = await chamar('job/receber', { token: ana.token, corpo: { id: job, recebeu: false } });
    confere('freela diz que não entrou: volta a cobrado', r.ok && r.status === 'cobrado');
    await chamar('job/pagar', { token: bia.token, corpo: { id: job } });
    r = await chamar('job/receber', { token: ana.token, corpo: { id: job } });
    confere('freela confirma o recebimento', r.ok && r.status === 'pago');
    confere('pago não pode ser cancelado', (await chamar('job/cancelar', { token: bia.token, corpo: { id: job } })).status === 400);
    // Trabalho que já aconteceu (data de ontem é aceita): os dois se avaliam
    const ontemISO = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    const jobOntem = (await chamar('job/convidar', { token: bia.token, corpo: { para: ana.usuario.id, job: trabalho({ data: ontemISO, vencimento: null }) } })).id;
    await chamar('job/responder', { token: ana.token, corpo: { id: jobOntem, aceitar: true } });
    confere('nota fora de 1 a 5 recusada', (await chamar('job/avaliar', { token: ana.token, corpo: { id: jobOntem, nota: 9 } })).status === 400);
    confere('freela avalia o contratante', (await chamar('job/avaliar', { token: ana.token, corpo: { id: jobOntem, nota: 4, comentario: 'Pagou em dia.' } })).ok === true);
    await chamar('job/avaliar', { token: ana.token, corpo: { id: jobOntem, nota: 5, comentario: 'Pagou em dia.' } });
    await chamar('job/avaliar', { token: bia.token, corpo: { id: jobOntem, nota: 5 } });
    r = await chamar(`avaliacoes?id=${bia.usuario.id}`, { token: caio.token });
    confere('reputação: uma avaliação por trabalho, a última vale', r.ok && r.reputacao.n === 1 && r.reputacao.media === 5 && r.avaliacoes[0].quem === 'Ana Souza' && r.avaliacoes[0].como === 'freela', JSON.stringify(r));
    confere('nota aparece no cartão da Rede', (await chamar('membros', { token: ana.token })).membros[0].reputacao?.media === 5);
    r = (await chamar('jobs', { token: ana.token })).jobs.find(j => j.id === jobOntem);
    confere('cada lado vê a nota que deu e a que recebeu', r.minha_nota === 5 && r.nota_recebida === 5);
    const jobRecusado = (await chamar('job/convidar', { token: bia.token, corpo: { para: ana.usuario.id, job: trabalho() } })).id;
    r = await chamar('job/responder', { token: ana.token, corpo: { id: jobRecusado, aceitar: false, motivo: 'Já tenho show nesse dia' } });
    confere('convite recusado com motivo', r.ok && r.status === 'recusado' && (await chamar('jobs', { token: bia.token })).jobs.find(j => j.id === jobRecusado).motivo === 'Já tenho show nesse dia');
    const jobCancelado = (await chamar('job/convidar', { token: bia.token, corpo: { para: ana.usuario.id, job: trabalho() } })).id;
    await chamar('job/cancelar', { token: bia.token, corpo: { id: jobCancelado, motivo: 'Evento adiado' } });
    confere('cancelamento mostra quem cancelou', (await chamar('jobs', { token: ana.token })).jobs.find(j => j.id === jobCancelado).motivo === 'Cancelado pelo contratante: Evento adiado');

    // ---- painel do contratante: evento, escala, vaga no Mural, ocorrências
    confere('eventos exigem conta', (await chamar('eventos')).status === 401);
    confere('evento sem nome recusado', (await chamar('evento/salvar', { token: bia.token, corpo: { evento: { nome: '', data: amanha } } })).status === 400);
    r = await chamar('evento/salvar', { token: bia.token, corpo: { evento: { nome: 'Festival de Verão', cliente: 'Prefeitura', local: 'Parque Central', data: amanha, orcamento: 5000 } } });
    confere('evento criado', r.ok && /^e[a-f0-9]{16}$/.test(r.id), JSON.stringify(r));
    const evento = r.id;
    confere('outra conta não vê o evento', (await chamar(`evento?id=${evento}`, { token: ana.token })).status === 404 && (await chamar('eventos', { token: ana.token })).eventos.length === 0);
    confere('vaga sem disciplina recusada', (await chamar('escala/salvar', { token: bia.token, corpo: { evento_id: evento, vaga: { area: 'x', funcao: 'PA' } } })).status === 400);
    r = await chamar('escala/salvar', { token: bia.token, corpo: { evento_id: evento, vaga: { area: 'audio', funcao: 'Técnico de PA', cache: 600, chamada: '14:00', quantidade: 2 } } });
    confere('duas vagas criadas de uma vez', r.ok && r.ids.length === 2, JSON.stringify(r));
    const [vagaPA, vagaPA2] = r.ids;
    r = await chamar('escala/salvar', { token: bia.token, corpo: { evento_id: evento, vaga: { area: 'iluminacao', funcao: 'Operador de luz', cache: 500, chamada: '15:00', nome_externo: 'Zeca da Luz', contato_externo: '11977776666' } } });
    confere('vaga criada já com pessoa de fora do app', r.ok && r.ids.length === 1, JSON.stringify(r));
    const vagaLuz = r.ids[0];
    r = await chamar(`evento?id=${evento}`, { token: bia.token });
    confere('evento mostra a escala e o resumo', r.ok && r.escala.length === 3 && r.evento.resumo.vagas === 3 && r.evento.resumo.abertas === 2 && r.evento.resumo.convidados === 1 && r.evento.resumo.confirmados === 0, JSON.stringify(r.evento.resumo));
    confere('pessoa de fora aparece com nome e contato', r.escala.find(v => v.id === vagaLuz).pessoa.nome === 'Zeca da Luz' && r.escala.find(v => v.id === vagaLuz).pessoa.contato === '11977776666');
    await chamar('escala/situacao', { token: bia.token, corpo: { id: vagaLuz, status: 'confirmado' } });
    await chamar('escala/situacao', { token: bia.token, corpo: { id: vagaLuz, pago: true } });
    r = (await chamar(`evento?id=${evento}`, { token: bia.token })).evento.resumo;
    confere('de fora: confirmado e pago anotados à mão', r.confirmados === 1 && r.comprometido === 500 && r.pago === 500 && r.a_pagar === 0, JSON.stringify(r));

    // Pessoa com conta: a vaga vira convite de trabalho
    confere('não escala quem não é contato nem interessado', (await chamar('escala/atribuir', { token: bia.token, corpo: { id: vagaPA, membro_id: caio.usuario.id } })).status === 403);
    r = await chamar('escala/atribuir', { token: bia.token, corpo: { id: vagaPA, membro_id: ana.usuario.id } });
    confere('contato escalado', r.ok === true, JSON.stringify(r));
    r = (await chamar('jobs', { token: ana.token })).jobs.find(j => j.titulo === 'Técnico de PA • Festival de Verão');
    confere('a pessoa recebe o convite com os dados da vaga', !!r && r.status === 'convite' && r.valor === 600 && r.hora_inicio === '14:00' && r.local === 'Parque Central', JSON.stringify(r));
    const jobDaVaga = r.id;
    confere('vaga com convite não aceita outra pessoa', (await chamar('escala/atribuir', { token: bia.token, corpo: { id: vagaPA, nome_externo: 'Outro' } })).status === 400);
    confere('situação da vaga com convite: convidado', (await chamar(`evento?id=${evento}`, { token: bia.token })).escala.find(v => v.id === vagaPA).status === 'convidado');
    await chamar('job/responder', { token: ana.token, corpo: { id: jobDaVaga, aceitar: true } });
    r = await chamar(`evento?id=${evento}`, { token: bia.token });
    confere('aceite aparece na escala e no resumo', r.escala.find(v => v.id === vagaPA).status === 'confirmado' && r.evento.resumo.confirmados === 2 && r.evento.resumo.comprometido === 1100 && r.evento.resumo.a_pagar === 600, JSON.stringify(r.evento.resumo));
    await chamar('job/cobrar', { token: ana.token, corpo: { id: jobDaVaga, mensagem: 'Segue.' } });
    confere('cobrança recebida aparece no evento', (await chamar(`evento?id=${evento}`, { token: bia.token })).evento.resumo.cobrancas === 1);
    await chamar('job/pagar', { token: bia.token, corpo: { id: jobDaVaga } });
    await chamar('job/receber', { token: ana.token, corpo: { id: jobDaVaga } });
    r = (await chamar(`evento?id=${evento}`, { token: bia.token })).evento.resumo;
    confere('pagamento confirmado entra no pago do evento', r.pago === 1100 && r.a_pagar === 0, JSON.stringify(r));

    // Vaga aberta publicada no Mural (pedido estruturado)
    r = await chamar('escala/publicar', { token: bia.token, corpo: { id: vagaPA2, regiao: 'São Paulo, SP' } });
    confere('vaga publicada vai para revisão', r.ok && r.status === 'pendente' && /^s[a-f0-9]{16}$/.test(r.post_id), JSON.stringify(r));
    const postVaga = r.post_id;
    confere('não publica a mesma vaga duas vezes', (await chamar('escala/publicar', { token: bia.token, corpo: { id: vagaPA2 } })).status === 400);
    await chamar('admin/moderar', { token: admin.token, corpo: { id: postVaga, acao: 'aprovar' } });
    r = (await chamar('posts')).posts.find(p => p.id === postVaga);
    confere('post da vaga vem estruturado', !!r && r.vaga === true && r.preenchida === false && r.tipo === 'freela' && r.titulo === 'Técnico de PA para Festival de Verão' && r.valor === 'R$ 600,00' && r.hora === '14:00' && r.local === 'Parque Central' && r.areas[0] === 'audio', JSON.stringify(r));
    await chamar('interesse', { token: caio.token, corpo: { post_id: postVaga, mensagem: 'Tenho PA próprio.', valor_proposto: 'R$ 650' } });
    r = await chamar(`interessados?id=${postVaga}`, { token: bia.token });
    confere('interessado manda o valor que pede', r.post.vaga_id === vagaPA2 && r.interessados[0].valor_proposto === 'R$ 650', JSON.stringify(r));
    confere('interessado pode ser escalado sem ser contato', (await chamar('escala/atribuir', { token: bia.token, corpo: { id: vagaPA2, membro_id: caio.usuario.id } })).ok === true);
    const jobCaio = (await chamar('jobs', { token: caio.token })).jobs[0].id;
    confere('vaga só fica preenchida quando a pessoa aceita', (await chamar('posts')).posts.find(p => p.id === postVaga).preenchida === false);
    await chamar('job/responder', { token: caio.token, corpo: { id: jobCaio, aceitar: true } });
    confere('aceito: post marca vaga preenchida', (await chamar('posts')).posts.find(p => p.id === postVaga).preenchida === true);
    confere('vaga preenchida não aceita novo interesse', (await chamar('interesse', { token: dani.token, corpo: { post_id: postVaga, mensagem: 'Eu!' } })).status === 400);
    await chamar('escala/liberar', { token: bia.token, corpo: { id: vagaPA2, motivo: 'mudança de plano' } });
    r = (await chamar('jobs', { token: caio.token })).jobs[0];
    confere('tirar a pessoa cancela o convite e reabre a vaga', r.status === 'cancelado' && r.motivo === 'Cancelado pelo contratante: mudança de plano' && (await chamar('posts')).posts.find(p => p.id === postVaga).preenchida === false);
    await chamar('posts/preenchida', { token: bia.token, corpo: { id: postVaga, preenchida: true } });
    confere('dono marca a vaga como preenchida à mão', (await chamar('posts')).posts.find(p => p.id === postVaga).preenchida === true
        && (await chamar('posts/preenchida', { token: ana.token, corpo: { id: postVaga, preenchida: false } })).status === 403);

    // Ocorrências: só o contratante vê
    confere('ocorrência sem tipo recusada', (await chamar('ocorrencia/salvar', { token: bia.token, corpo: { evento_id: evento, pessoa_id: ana.usuario.id, tipo: 'x' } })).status === 400);
    await chamar('ocorrencia/salvar', { token: bia.token, corpo: { evento_id: evento, pessoa_id: ana.usuario.id, tipo: 'atraso', texto: 'Chegou 40 min depois da chamada.' } });
    await chamar('ocorrencia/salvar', { token: bia.token, corpo: { evento_id: evento, pessoa_nome: 'Zeca da Luz', tipo: 'elogio', texto: 'Resolveu a pane no dimmer.' } });
    r = await chamar(`evento?id=${evento}`, { token: bia.token });
    confere('ocorrências aparecem no evento do dono', r.ocorrencias.length === 2 && r.ocorrencias.some(o => o.tipo === 'atraso' && o.pessoa_nome === 'Ana Souza'), JSON.stringify(r.ocorrencias));
    confere('quem não é dono não registra ocorrência', (await chamar('ocorrencia/salvar', { token: ana.token, corpo: { evento_id: evento, pessoa_nome: 'X', tipo: 'falta' } })).status === 404);

    // Perfil público
    r = await chamar(`perfil-publico?id=${ana.usuario.id}`, { token: bia.token });
    confere('perfil público: dados, reputação e histórico pelo app', r.ok && r.perfil.nome === 'Ana Souza' && r.perfil.linkedin === 'https://www.linkedin.com/in/ana-souza' && r.trabalhos_como_freela >= 1 && r.avaliacoes.length >= 1 && !('whatsapp' in r.perfil), JSON.stringify(r));
    confere('contratante vê o próprio histórico com a pessoa', r.meu_historico.trabalhos >= 2 && r.meu_historico.ocorrencias.atraso === 1, JSON.stringify(r.meu_historico));
    r = await chamar(`perfil-publico?id=${ana.usuario.id}`, { token: dani.token });
    confere('terceiro vê o perfil, mas não as ocorrências dos outros', r.ok && !('meu_historico' in r));
    confere('perfil fechado e sem relação não abre', (await chamar(`perfil-publico?id=${dani.usuario.id}`, { token: ana.token })).status === 404);
    confere('o próprio perfil sempre abre', (await chamar(`perfil-publico?id=${dani.usuario.id}`, { token: dani.token })).eu === true);

    // Remover vaga e evento
    await chamar('escala/remover', { token: bia.token, corpo: { id: vagaPA2 } });
    confere('remover a vaga tira o post do Mural', !(await chamar('posts')).posts.some(p => p.id === postVaga) && (await chamar(`evento?id=${evento}`, { token: bia.token })).escala.length === 2);
    r = await chamar('evento/salvar', { token: bia.token, corpo: { evento: { nome: 'Evento de teste', data: amanha } } });
    await chamar('escala/salvar', { token: bia.token, corpo: { evento_id: r.id, vaga: { area: 'audio', funcao: 'PA', cache: 100, membro_id: ana.usuario.id } } });
    await chamar('evento/remover', { token: bia.token, corpo: { id: r.id } });
    confere('remover o evento cancela os convites em aberto', (await chamar('jobs', { token: ana.token })).jobs.find(j => j.titulo === 'PA • Evento de teste').status === 'cancelado'
        && (await chamar('eventos', { token: bia.token })).eventos.length === 1);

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
    r = await chamar('entrar', { corpo: { dev_email: 'ninguem@dev.local', so_existente: true } });
    confere('login junto com o backup não cria conta nova', r.status === 404 && r.erro === 'sem_conta', JSON.stringify(r));
    confere('login junto com o backup entra em conta que já existe', (await chamar('entrar', { corpo: { dev_email: 'ana@dev.local', so_existente: true } })).ok === true);
    confere('bloqueado não entra de novo', (await chamar('entrar', { corpo: { dev_email: 'bia@dev.local' } })).status === 403);

    // ---- bloquear e denunciar pessoas (contas próprias, apagadas no fim deste trecho)
    {
        const lia = await entrar('lia@dev.local', 'Lia');
        const rui = await entrar('rui@dev.local', 'Rui');
        const eva = await entrar('eva@dev.local', 'Eva');
        const trab = (extra = {}) => ({ titulo: 'Montagem de palco', data: amanha, valor: 400, ...extra });
        const perfilP = (nome) => ({ perfil: perfilDe({ tipos: ['freela', 'parceiro'], nome, visivel: true, whatsapp: '11911112222' }) });
        await chamar('perfil', { token: lia.token, corpo: perfilP('Lia Palco') });
        await chamar('perfil', { token: rui.token, corpo: perfilP('Rui Rigging') });
        await chamar('perfil', { token: eva.token, corpo: perfilP('Eva Eventos') });
        const conectar = async (a, b) => {
            await chamar('contato/pedir', { token: a.token, corpo: { para: b.usuario.id } });
            const p = (await chamar('contatos', { token: b.token })).recebidos.find(x => x.membro.id === a.usuario.id);
            await chamar('contato/responder', { token: b.token, corpo: { id: p.contato_id, aceitar: true } });
        };
        await conectar(rui, lia);
        const publicar = async (quem, titulo) => {
            const id = (await chamar('posts/criar', { token: quem.token, corpo: { post: postDe({ titulo }) } })).id;
            await chamar('admin/moderar', { token: admin.token, corpo: { id, acao: 'aprovar' } });
            return id;
        };
        const postRui = await publicar(rui, 'Curso do Rui');
        const postLia = await publicar(lia, 'Curso da Lia');
        const postEva = await publicar(eva, 'Curso da Eva');
        await chamar('interesse', { token: rui.token, corpo: { post_id: postLia, mensagem: 'Quero ir', whatsapp: '11911112222' } });
        await chamar('comentario', { token: rui.token, corpo: { post_id: postEva, texto: 'Comentário do Rui' } });
        await chamar('comentario', { token: lia.token, corpo: { post_id: postEva, texto: 'Comentário da Lia' } });
        const conviteDoRui = (await chamar('job/convidar', { token: rui.token, corpo: { para: lia.usuario.id, job: trab() } })).id;
        const conviteDaLia = (await chamar('job/convidar', { token: lia.token, corpo: { para: rui.usuario.id, job: trab() } })).id;
        const jobAceito = (await chamar('job/convidar', { token: rui.token, corpo: { para: lia.usuario.id, job: trab({ titulo: 'Trabalho já combinado' }) } })).id;
        await chamar('job/responder', { token: lia.token, corpo: { id: jobAceito, aceitar: true } });
        const evento = (await chamar('evento/salvar', { token: rui.token, corpo: { evento: { nome: 'Show do Rui', data: amanha } } })).id;
        await chamar('escala/salvar', { token: rui.token, corpo: { evento_id: evento, vaga: { area: 'audio', funcao: 'PA', cache: 300, membro_id: lia.usuario.id } } });
        const vagaDoEvento = async () => (await chamar(`evento?id=${evento}`, { token: rui.token })).escala[0];
        confere('antes do bloqueio: a vaga espera a resposta', (await vagaDoEvento()).status === 'convidado');
        const comentariosAntes = (await chamar(`comentarios?id=${postEva}`, { token: lia.token })).comentarios;
        confere('comentário leva o autor para quem tem conta', comentariosAntes.find(c => c.texto === 'Comentário do Rui')?.autor_id === rui.usuario.id);
        confere('comentário não leva o autor para visitante', (await chamar(`comentarios?id=${postEva}`)).comentarios.every(c => c.autor_id === null));
        confere('antes do bloqueio: Lia vê 1 interessado', (await chamar('eu', { token: lia.token })).avisos.interessados === 1);

        // bloquear
        confere('visitante não bloqueia', (await chamar('pessoa/bloquear', { corpo: { id: rui.usuario.id } })).status === 401);
        confere('não bloqueia a si mesmo', (await chamar('pessoa/bloquear', { token: lia.token, corpo: { id: lia.usuario.id } })).status === 400);
        confere('não bloqueia quem não existe', (await chamar('pessoa/bloquear', { token: lia.token, corpo: { id: 999999 } })).status === 404);
        r = await chamar('pessoa/bloquear', { token: lia.token, corpo: { id: rui.usuario.id } });
        confere('bloquear avisa do trabalho em aberto', r.ok && r.trabalhos_abertos === 1, JSON.stringify(r));
        confere('bloquear de novo não dá erro', (await chamar('pessoa/bloquear', { token: lia.token, corpo: { id: rui.usuario.id } })).ok);
        r = await chamar('bloqueados', { token: lia.token });
        confere('lista de bloqueados', r.ok && r.bloqueados.length === 1 && r.bloqueados[0].nome === 'Rui Rigging' && r.bloqueados[0].id === rui.usuario.id, JSON.stringify(r));
        confere('quem foi bloqueado não fica sabendo', (await chamar('bloqueados', { token: rui.token })).bloqueados.length === 0);

        // nos dois sentidos: um deixa de ver o outro
        for (const [eu, outro, postOutro, nome] of [[lia, rui, postRui, 'quem bloqueou'], [rui, lia, postLia, 'quem foi bloqueado']]) {
            const posts = (await chamar('posts', { token: eu.token })).posts;
            confere(`${nome}: o post do outro some do Mural`, !posts.some(p => p.id === postOutro) && posts.some(p => p.id === postEva));
            confere(`${nome}: a conta de comentários desconta o outro`, posts.find(p => p.id === postEva).comentarios === 1);
            const cs = (await chamar(`comentarios?id=${postEva}`, { token: eu.token })).comentarios;
            confere(`${nome}: o comentário do outro some`, cs.length === 1 && cs[0].meu === true, JSON.stringify(cs));
            confere(`${nome}: comentários do post do outro fechados`, (await chamar(`comentarios?id=${postOutro}`, { token: eu.token })).status === 404);
            confere(`${nome}: não comenta no post do outro`, (await chamar('comentario', { token: eu.token, corpo: { post_id: postOutro, texto: 'Oi, tudo bem?' } })).status === 404);
            confere(`${nome}: não manda interesse ao outro`, (await chamar('interesse', { token: eu.token, corpo: { post_id: postOutro, mensagem: 'oi' } })).status === 404);
            confere(`${nome}: o outro some da busca da Rede`, !(await chamar('membros', { token: eu.token })).membros.some(m => m.id === outro.usuario.id));
            r = await chamar('contatos', { token: eu.token });
            confere(`${nome}: o outro some dos contatos`, r.aceitos.length === 0 && r.recebidos.length === 0 && r.enviados.length === 0, JSON.stringify(r));
            confere(`${nome}: não convida o outro`, (await chamar('job/convidar', { token: eu.token, corpo: { para: outro.usuario.id, job: trab() } })).status === 403);
        }
        r = await chamar(`perfil-publico?id=${rui.usuario.id}`, { token: lia.token });
        confere('perfil de quem bloqueei: diz que bloqueei', r.status === 403 && r.erro === 'voce_bloqueou', JSON.stringify(r));
        confere('depois disso a sessão continua valendo', (await chamar('eu', { token: lia.token })).ok);
        r = await chamar(`perfil-publico?id=${lia.usuario.id}`, { token: rui.token });
        confere('perfil de quem me bloqueou: como se não existisse', r.status === 404 && r.mensagem === 'Perfil não encontrado.', JSON.stringify(r));
        confere('pedir contato a quem bloqueei', (await chamar('contato/pedir', { token: lia.token, corpo: { para: rui.usuario.id } })).erro === 'voce_bloqueou');
        r = await chamar('contato/pedir', { token: rui.token, corpo: { para: lia.usuario.id } });
        confere('pedir contato a quem me bloqueou: sem pista', r.status === 404 && r.mensagem === 'Essa pessoa não está mais na rede.', JSON.stringify(r));
        confere('o interesse do bloqueado some da lista', (await chamar(`interessados?id=${postLia}`, { token: lia.token })).interessados.length === 0);
        confere('e da contagem dos meus posts', (await chamar('meus-posts', { token: lia.token })).posts.find(p => p.id === postLia).interessados === 0);
        confere('e do sino', (await chamar('eu', { token: lia.token })).avisos.interessados === 0);
        confere('visitante continua vendo os dois posts', (await chamar('posts')).posts.filter(p => p.id === postRui || p.id === postLia).length === 2);

        // trabalhos: convite em aberto termina; o combinado continua até o pagamento
        const jobsLia = (await chamar('jobs', { token: lia.token })).jobs;
        const jobsRui = (await chamar('jobs', { token: rui.token })).jobs;
        confere('convite recebido fica recusado, sem motivo', jobsRui.find(j => j.id === conviteDoRui).status === 'recusado' && jobsRui.find(j => j.id === conviteDoRui).motivo === null);
        confere('convite enviado fica cancelado', jobsLia.find(j => j.id === conviteDaLia).status === 'cancelado');
        confere('convite encerrado não aceita resposta', (await chamar('job/responder', { token: rui.token, corpo: { id: conviteDaLia, aceitar: true } })).status === 400);
        confere('a vaga do evento mostra a recusa', (await vagaDoEvento()).status === 'recusado');
        confere('trabalho combinado continua para os dois', jobsLia.find(j => j.id === jobAceito).status === 'aceito' && jobsRui.find(j => j.id === jobAceito).status === 'aceito');
        confere('dá para cobrar o trabalho combinado', (await chamar('job/cobrar', { token: lia.token, corpo: { id: jobAceito, mensagem: 'Segue' } })).ok);
        confere('e pagar', (await chamar('job/pagar', { token: rui.token, corpo: { id: jobAceito } })).ok);
        confere('e confirmar', (await chamar('job/receber', { token: lia.token, corpo: { id: jobAceito, recebeu: true } })).ok);

        // comunicado da administração aparece mesmo para quem bloqueou a conta dela
        const comunicado = (await chamar('posts/criar', { token: admin.token, corpo: { post: postDe({ tipo: 'comunicado', titulo: 'Aviso do app', areas: 'todas' }) } })).id;
        await chamar('pessoa/bloquear', { token: eva.token, corpo: { id: admin.usuario.id } });
        confere('comunicado aparece mesmo com bloqueio', (await chamar('posts', { token: eva.token })).posts.some(p => p.id === comunicado));
        confere('e os comentários dele abrem', (await chamar(`comentarios?id=${comunicado}`, { token: eva.token })).ok);
        await chamar('posts/remover', { token: admin.token, corpo: { id: comunicado } });

        // desbloquear devolve tudo
        confere('quem foi bloqueado não desfaz o bloqueio', (await chamar('pessoa/desbloquear', { token: rui.token, corpo: { id: lia.usuario.id } })).ok
            && (await chamar('bloqueados', { token: lia.token })).bloqueados.length === 1);
        await chamar('pessoa/desbloquear', { token: lia.token, corpo: { id: rui.usuario.id } });
        confere('desbloquear esvazia a lista', (await chamar('bloqueados', { token: lia.token })).bloqueados.length === 0);
        confere('desbloquear devolve o post', (await chamar('posts', { token: lia.token })).posts.some(p => p.id === postRui));
        confere('desbloquear devolve o contato', (await chamar('contatos', { token: lia.token })).aceitos.length === 1);
        confere('desbloquear devolve o interessado', (await chamar(`interessados?id=${postLia}`, { token: lia.token })).interessados.length === 1);
        confere('desbloquear abre o perfil', (await chamar(`perfil-publico?id=${rui.usuario.id}`, { token: lia.token })).ok);

        // denunciar a pessoa
        const avisosAntes = (await chamar('eu', { token: admin.token })).avisos.denuncias;
        const resumoAntes = (await chamar('admin/resumo', { token: admin.token })).denuncias;
        const denunciar = (quem, motivo = 'Mensagens ofensivas') => chamar('pessoa/denunciar', { token: quem.token, corpo: { id: rui.usuario.id, motivo } });
        confere('denúncia sem motivo recusada', (await denunciar(lia, ' ')).status === 400);
        confere('não denuncia a si mesmo', (await denunciar(rui)).status === 400);
        confere('denúncia aceita', (await denunciar(lia)).ok);
        confere('denunciar de novo não duplica', (await denunciar(lia, 'Cobrou por fora')).ok);
        confere('só a administração vê', (await chamar('admin/pessoas-denunciadas', { token: lia.token })).status === 403);
        r = await chamar('admin/pessoas-denunciadas', { token: admin.token });
        confere('administração vê quem e por quê', r.ok && r.pessoas.length === 1 && r.pessoas[0].nome === 'Rui Rigging' && r.pessoas[0].denuncias.length === 1
            && r.pessoas[0].denuncias[0].motivo === 'Cobrou por fora' && r.pessoas[0].denuncias[0].quem === 'Lia Palco' && r.pessoas[0].fora_da_busca === false, JSON.stringify(r));
        confere('entra no sino da administração', (await chamar('eu', { token: admin.token })).avisos.denuncias === avisosAntes + 1);
        confere('e nos números', (await chamar('admin/resumo', { token: admin.token })).denuncias === resumoAntes + 1);
        const naBusca = async () => (await chamar('membros', { token: ana.token })).membros.some(m => m.id === rui.usuario.id);
        await denunciar(eva);
        confere('com duas denúncias continua na busca', await naBusca());
        await denunciar(caio);
        confere('com três denúncias sai da busca', !(await naBusca()));
        confere('a administração sabe que saiu', (await chamar('admin/pessoas-denunciadas', { token: admin.token })).pessoas[0].fora_da_busca === true);
        confere('usuário comum não arquiva', (await chamar('admin/pessoa-resolver', { token: lia.token, corpo: { id: rui.usuario.id } })).status === 403);
        await chamar('admin/pessoa-resolver', { token: admin.token, corpo: { id: rui.usuario.id } });
        confere('arquivar devolve à busca', await naBusca() && (await chamar('admin/pessoas-denunciadas', { token: admin.token })).pessoas.length === 0);
        await denunciar(lia);
        confere('nova denúncia reabre', (await chamar('admin/pessoas-denunciadas', { token: admin.token })).pessoas.length === 1);
        await chamar('admin/usuario', { token: admin.token, corpo: { id: rui.usuario.id, papel: 'bloqueado' } });
        confere('bloquear a conta fecha as denúncias', (await chamar('admin/pessoas-denunciadas', { token: admin.token })).pessoas.length === 0
            && (await chamar('eu', { token: admin.token })).avisos.denuncias === avisosAntes);
        await chamar('admin/usuario', { token: admin.token, corpo: { id: rui.usuario.id, papel: 'usuario' } });

        // excluir a conta leva bloqueios e denúncias junto
        const rui2 = await entrar('rui@dev.local', 'Rui');
        await chamar('pessoa/bloquear', { token: lia.token, corpo: { id: rui2.usuario.id } });
        await chamar('conta/excluir', { token: rui2.token, corpo: {} });
        confere('conta excluída sai da lista de bloqueados', (await chamar('bloqueados', { token: lia.token })).bloqueados.length === 0);
        await chamar('conta/excluir', { token: lia.token, corpo: {} });
        await chamar('conta/excluir', { token: eva.token, corpo: {} });
    }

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

    // ---- entrar com a Apple
    confere('sem a chave da Apple o app não mostra o botão', (await chamar('estado')).apple === false);
    writeFileSync(join(dados, 'apple-equipe.txt'), 'EQUIPE1234\n');
    writeFileSync(join(dados, 'AuthKey_TESTE12345.p8'), apple.app.privateKey.export({ type: 'pkcs8', format: 'pem' }));
    confere('com a chave da Apple, estado avisa o app', (await chamar('estado')).apple === true);
    const entrarApple = (dadosDoToken, extra = {}, opcoes = {}) => chamar('entrar', { corpo: { ...comprovante(dadosDoToken, opcoes), ...extra } });
    const agoraS = Math.floor(Date.now() / 1000);
    const recusado = async (nome, pedido) => { const x = await pedido; confere(`Apple: ${nome} = 401`, x.status === 401 && x.erro === 'apple', JSON.stringify(x)); };
    const idIvo = '000111.aaaabbbbcccc.0001';
    await recusado('assinatura de outra chave', entrarApple({ sub: idIvo }, {}, { chave: generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey }));
    await recusado('chave desconhecida', entrarApple({ sub: idIvo }, {}, { kid: 'OUTRA' }));
    await recusado('comprovante de outro app', entrarApple({ sub: idIvo, aud: 'com.outro.app' }));
    await recusado('comprovante de outro emissor', entrarApple({ sub: idIvo, iss: 'https://exemplo.com' }));
    await recusado('comprovante vencido', entrarApple({ sub: idIvo, exp: agoraS - 10 }));
    await recusado('comprovante antigo', entrarApple({ sub: idIvo, iat: agoraS - 3600 }));
    await recusado('comprovante de outro pedido', entrarApple({ sub: idIvo }, { nonce: 'a'.repeat(64) }));
    await recusado('sem assinatura', chamar('entrar', { corpo: { apple_token: `${b64({ alg: 'none' })}.${b64({ sub: idIvo })}.`, nonce: 'a'.repeat(64) } }));
    confere('as chaves da Apple são lidas uma vez e guardadas', apple.leituras === 1, String(apple.leituras));

    apple.dono = idIvo;
    const ivo = await entrarApple({ sub: idIvo, email: 'abc123@privaterelay.appleid.com', is_private_email: true }, { nome: 'Ivo Apple', codigo: 'codigo-do-ivo' });
    confere('Apple: cria a conta com o e-mail oculto', ivo.ok && ivo.novo && ivo.usuario.nome === 'Ivo Apple' && ivo.usuario.apple && !ivo.usuario.google && ivo.usuario.email_oculto && !ivo.usuario.admin, JSON.stringify(ivo));
    confere('Apple: troca o código com a senha do app', apple.pedidos.length === 1 && apple.pedidos[0].senha && apple.pedidos[0].code === 'codigo-do-ivo', JSON.stringify(apple.pedidos));
    const ivo2 = await entrarApple({ sub: idIvo });
    confere('Apple: a segunda vez entra na mesma conta, sem nome nem e-mail', ivo2.ok && !ivo2.novo && ivo2.usuario.id === ivo.usuario.id && ivo2.usuario.nome === 'Ivo Apple' && ivo2.usuario.email_oculto, JSON.stringify(ivo2));

    // o e-mail de encaminhamento da Apple não vai para os contatos (quem escrevesse para ele não chegaria)
    await chamar('perfil', { token: ivo.token, corpo: { perfil: perfilDe({ nome: 'Ivo Apple', visivel: true, mostrar_email: true, whatsapp: '11988887777' }) } });
    const gil = await entrar('gil@dev.local', 'Gil');
    await chamar('perfil', { token: gil.token, corpo: { perfil: perfilDe({ nome: 'Gil', visivel: true, mostrar_email: true }) } });
    await chamar('contato/pedir', { token: gil.token, corpo: { para: ivo.usuario.id } });
    const pedidoGil = (await chamar('contatos', { token: ivo.token })).recebidos?.[0];
    await chamar('contato/responder', { token: ivo.token, corpo: { id: pedidoGil?.contato_id, aceitar: true } });
    const doGil = (await chamar('contatos', { token: gil.token })).aceitos?.[0];
    const doIvo = (await chamar('contatos', { token: ivo.token })).aceitos?.[0];
    confere('e-mail oculto não aparece para o contato', !!doGil && doGil.email === null && doGil.whatsapp === '11988887777', JSON.stringify(doGil));
    confere('o e-mail de quem não ocultou continua aparecendo', doIvo?.email === 'gil@dev.local', JSON.stringify(doIvo));

    // mesmo e-mail confirmado: é a mesma conta, nos dois sentidos
    const gilApple = await entrarApple({ sub: '000222.gilgilgil.0002', email: 'Gil@dev.local' });
    confere('Apple com o e-mail da conta Google entra nela', gilApple.ok && !gilApple.novo && gilApple.usuario.id === gil.usuario.id && gilApple.usuario.google && gilApple.usuario.apple, JSON.stringify(gilApple));
    const naoConfirmado = await entrarApple({ sub: '000333.naonaonao.0003', email: 'gil@dev.local', email_verified: false });
    confere('e-mail não confirmado não entra na conta de ninguém', naoConfirmado.ok && naoConfirmado.novo && naoConfirmado.usuario.id !== gil.usuario.id, JSON.stringify(naoConfirmado));
    const zoe = await entrarApple({ sub: '000444.zoezoezoe.0004', email: 'zoe@dev.local' }, { nome: 'Zoe' });
    const zoeGoogle = await entrar('zoe@dev.local', 'Zoe G');
    confere('Google com o e-mail da conta Apple entra nela', zoeGoogle.usuario.id === zoe.usuario.id && zoeGoogle.usuario.google && zoeGoogle.usuario.apple && zoeGoogle.usuario.nome === 'Zoe', JSON.stringify(zoeGoogle));
    r = await entrarApple({ sub: '000555.admadmadm.0005', email: 'admin@dev.local' });
    confere('a administração não entra pela Apple', r.status === 403 && r.erro === 'so_google', JSON.stringify(r));

    // excluir desfaz a ligação com a Apple
    r = await chamar('conta/excluir', { token: ivo.token, corpo: {} });
    const revogado = apple.pedidos.at(-1);
    confere('excluir a conta desfaz a ligação com a Apple', r.ok && r.apple_revogada === true && revogado.rota === '/auth/revoke' && revogado.token === 'renova-codigo-do-ivo' && revogado.token_type_hint === 'refresh_token', JSON.stringify([r, revogado]));
    r = await chamar('conta/excluir', { token: zoe.token, corpo: {} });
    confere('sem a chave de renovação, avisa que falta desfazer em Ajustes', r.ok && r.apple_revogada === false, JSON.stringify(r));
    const deNovo = await entrarApple({ sub: idIvo }, { codigo: 'codigo-dois' });
    apple.revogar = 500;
    r = await chamar('conta/excluir', { token: deNovo.token, corpo: {} });
    confere('Apple fora do ar: a conta é excluída assim mesmo', deNovo.novo && r.ok && r.apple_revogada === false && (await chamar('eu', { token: deNovo.token })).status === 401, JSON.stringify(r));
    r = await chamar('conta/excluir', { token: naoConfirmado.token, corpo: {} });
    r = await chamar('conta/excluir', { token: (await entrar('hugo@dev.local', 'Hugo')).token, corpo: {} });
    confere('conta só do Google: nada muda na exclusão', r.ok && r.apple_revogada === undefined, JSON.stringify(r));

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
    servidorApple.close();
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
