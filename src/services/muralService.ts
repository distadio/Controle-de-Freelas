import { AREAS, Perfil, areaPorId, textoDrt } from './perfilService';
import { whatsappNumero } from './subService';
import { postsDoServidor } from './contaService';
import type { Compromisso } from '../types';
import { urlDoSite } from './nativoService';

// Mural do Freela (docs/PRD-MURAL-DO-FREELA.md). Os posts vêm de dois lugares:
//  - public/mural.json: arquivo publicado junto com o site (posts da administração e patrocinados);
//  - o servidor das contas: posts publicados pelos parceiros, depois de aprovados.
// O app junta os dois, guarda uma cópia no aparelho e filtra pela área do perfil AQUI.

export type TipoPost = 'curso' | 'workshop' | 'vaga' | 'freela' | 'novidade' | 'comunicado';

export interface PostMural {
    id: string;
    tipo: TipoPost;
    titulo: string;
    texto: string;
    autor: { nome: string; verificado?: boolean; id?: number };
    areas: string[] | 'todas'; // ids de AREAS, ou 'todas'
    regiao?: string | null; // ex.: "São Paulo, SP"; vazio = todo o Brasil
    data?: string | null; // YYYY-MM-DD (início)
    data_fim?: string | null; // YYYY-MM-DD
    hora?: string | null; // HH:MM
    local?: string | null;
    valor?: string | null; // texto livre: "R$ 380", "Gratuito", "A combinar"
    link?: string | null;
    link_rotulo?: string | null;
    imagem?: string | null; // caminho dentro do site ou URL https
    instagram?: string | null; // link do post no Instagram
    contato?: { whatsapp?: string | null; email?: string | null } | null;
    patrocinado?: boolean;
    exemplo?: boolean; // post de demonstração
    publicado_em: string; // YYYY-MM-DD
    expira_em?: string | null; // YYYY-MM-DD; depois disso some do mural
    editado_em?: string | null; // YYYY-MM-DD da última edição (posts do servidor)
    preenchida?: boolean; // vaga já preenchida: segue no Mural, sem aceitar novos interessados
    exige_drt?: boolean; // vaga ou freela que pede registro profissional (DRT/SRTE)
    vaga?: boolean; // post gerado pela escala de um evento (pedido estruturado)
    comentarios?: number; // quantos comentários o post tem (posts do servidor)
    origem?: 'servidor'; // publicado por um parceiro pelo app (os do arquivo não têm este campo)
}

export interface MuralArquivo {
    versao: number;
    atualizado_em: string;
    posts: PostMural[];
}

export const TIPOS_POST: Record<TipoPost, { rotulo: string; icone: string; conteudo: string | null; selo: string }> = {
    curso: { rotulo: 'Curso', icone: '🎓', conteudo: 'cursos', selo: 'bg-blue-100 text-blue-800' },
    workshop: { rotulo: 'Workshop', icone: '🛠️', conteudo: 'workshops', selo: 'bg-purple-100 text-purple-800' },
    vaga: { rotulo: 'Vaga', icone: '💼', conteudo: 'vagas', selo: 'bg-teal-100 text-teal-800' },
    freela: { rotulo: 'Freela', icone: '🎧', conteudo: 'freelas', selo: 'bg-green-100 text-green-800' },
    novidade: { rotulo: 'Novidade', icone: '✨', conteudo: 'novidades', selo: 'bg-amber-100 text-amber-800' },
    comunicado: { rotulo: 'Comunicado', icone: '📣', conteudo: null, selo: 'bg-gray-100 text-gray-700' },
};

const DATA = /^\d{4}-\d{2}-\d{2}$/;
const HORA = /^\d{2}:\d{2}$/;

// Lista de problemas de um post (vazia = válido). Usada ao carregar e no teste que confere o arquivo publicado.
export const validarPost = (p: any): string[] => {
    const erros: string[] = [];
    if (!p || typeof p !== 'object') return ['post não é um objeto'];
    if (!p.id || typeof p.id !== 'string') erros.push('id ausente');
    if (!TIPOS_POST[p.tipo as TipoPost]) erros.push(`tipo inválido: ${p.tipo}`);
    if (!p.titulo || typeof p.titulo !== 'string') erros.push('título ausente');
    if (typeof p.texto !== 'string') erros.push('texto ausente');
    if (!p.autor || typeof p.autor.nome !== 'string' || !p.autor.nome) erros.push('autor.nome ausente');
    if (p.areas !== 'todas') {
        if (!Array.isArray(p.areas) || p.areas.length === 0) erros.push('areas deve ser "todas" ou uma lista');
        else p.areas.forEach((a: string) => { if (!areaPorId(a)) erros.push(`área desconhecida: ${a}`); });
    }
    if (!DATA.test(p.publicado_em || '')) erros.push('publicado_em deve ser AAAA-MM-DD');
    (['data', 'data_fim', 'expira_em'] as const).forEach(k => { if (p[k] && !DATA.test(p[k])) erros.push(`${k} deve ser AAAA-MM-DD`); });
    if (p.hora && !HORA.test(p.hora)) erros.push('hora deve ser HH:MM');
    if (p.data && p.data_fim && p.data_fim < p.data) erros.push('data_fim antes de data');
    (['link', 'instagram'] as const).forEach(k => { if (p[k] && !/^https:\/\//.test(p[k])) erros.push(`${k} deve começar com https://`); });
    if (p.contato?.whatsapp && !whatsappNumero(p.contato.whatsapp)) erros.push('contato.whatsapp inválido');
    return erros;
};

// Fica só com os posts válidos; ids repetidos: vale o primeiro
export const postsValidos = (lista: unknown): PostMural[] => {
    if (!Array.isArray(lista)) return [];
    const vistos = new Set<string>();
    return lista.filter((p): p is PostMural => {
        if (validarPost(p).length > 0 || vistos.has(p.id)) return false;
        vistos.add(p.id);
        return true;
    });
};

// Último dia em que o post ainda aparece
export const validadeDe = (p: PostMural): string | null => p.expira_em || p.data_fim || p.data || null;

export const expirou = (p: PostMural, hoje: string): boolean => {
    const ate = validadeDe(p);
    return !!ate && ate < hoje;
};

// A "bolha": o post só aparece para quem tem ao menos uma área em comum e pediu aquele tipo
// de conteúdo. Comunicados (do Admin) e posts de "todas" as áreas aparecem para todos.
// Sem perfil não há bolha: mostra tudo, e a tela convida a criar o perfil.
export const noPerfil = (p: PostMural, perfil: Perfil | null): boolean => {
    if (!perfil || p.tipo === 'comunicado') return true;
    const conteudo = TIPOS_POST[p.tipo].conteudo;
    if (conteudo && !perfil.conteudos.includes(conteudo)) return false;
    if (p.areas === 'todas') return true;
    return p.areas.some(a => perfil.areas.includes(a));
};

const semAcento = (t: string): string => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

// Filtro "minha região" (opcional, ligado pelo usuário): fica o post sem região, o que vale
// para o país todo ou é online, e o que cita o estado ou a cidade do perfil.
export const naRegiao = (p: PostMural, perfil: Perfil | null): boolean => {
    if (!perfil || !p.regiao) return true;
    const regiao = semAcento(p.regiao);
    if (/(^|[^a-z])(online|on-line|remoto|brasil|nacional)($|[^a-z])/.test(regiao)) return true;
    const uf = (perfil.uf || '').toLowerCase();
    const cidade = semAcento(perfil.cidade || '');
    if (!uf && !cidade) return true;
    if (uf && new RegExp(`(^|[^a-z])${uf}($|[^a-z])`).test(regiao)) return true;
    return cidade.length >= 3 && regiao.includes(cidade);
};

export interface OpcoesMural {
    soMinhaRegiao?: boolean;
    autoresOcultos?: number[]; // ids de autores que o usuário escolheu não ver
}

// Posts do mural do usuário: dentro da validade, da bolha dele, patrocinados primeiro e depois os mais novos
export const postsDoMural = (posts: PostMural[], perfil: Perfil | null, hoje: string, opcoes: OpcoesMural = {}): PostMural[] =>
    posts
        .filter(p => p.publicado_em <= hoje && !expirou(p, hoje) && noPerfil(p, perfil))
        .filter(p => !opcoes.soMinhaRegiao || naRegiao(p, perfil))
        .filter(p => !(p.autor.id && opcoes.autoresOcultos?.includes(p.autor.id)))
        .sort((a, b) => Number(!!b.patrocinado) - Number(!!a.patrocinado) || b.publicado_em.localeCompare(a.publicado_em) || a.id.localeCompare(b.id));

// Post editado depois que a pessoa pôs na agenda: o compromisso acompanha o post.
// Devolve a lista corrigida e o que mudou de data ou horário, para avisar. Sem mudança, devolve a mesma lista.
export interface MudancaDeData { titulo: string; de: string; para: string }
export const acompanharPosts = (compromissos: Compromisso[], posts: PostMural[]): { compromissos: Compromisso[]; mudancas: MudancaDeData[] } => {
    const porId = new Map(posts.map(p => [p.id, p]));
    const mudancas: MudancaDeData[] = [];
    let mudou = false;
    const lista = compromissos.map(c => {
        const p = c.post_id ? porId.get(c.post_id) : undefined;
        if (!p || !p.data) return c; // post saiu do mural ou ficou sem data: o compromisso fica como está
        const novo: Compromisso = { ...c, titulo: p.titulo, data: p.data, data_fim: p.data_fim || null, hora: p.hora || null, local: p.local || null };
        const iguais = novo.titulo === c.titulo && novo.data === c.data && novo.data_fim === (c.data_fim || null)
            && novo.hora === (c.hora || null) && novo.local === (c.local || null);
        if (iguais) return c;
        mudou = true;
        const antes = quandoPost({ data: c.data, data_fim: c.data_fim, hora: c.hora } as PostMural) || '';
        const depois = quandoPost(p) || '';
        if (antes !== depois) mudancas.push({ titulo: p.titulo, de: antes, para: depois });
        return novo;
    });
    return { compromissos: mudou ? lista : compromissos, mudancas };
};

export const contarNovos = (posts: PostMural[], vistos: string[]): number => {
    const set = new Set(vistos);
    return posts.filter(p => !set.has(p.id)).length;
};

const dataBR = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

export const quandoPost = (p: PostMural): string | null => {
    if (!p.data) return null;
    const dias = p.data_fim && p.data_fim > p.data ? `${dataBR(p.data).slice(0, 5)} a ${dataBR(p.data_fim)}` : dataBR(p.data);
    return p.hora ? `${dias} às ${p.hora}` : dias;
};

export const areasDoPost = (p: PostMural): string =>
    p.areas === 'todas' ? 'Todas as áreas' : p.areas.map(a => areaPorId(a)?.nome || a).join(' · ');

// Mensagem que o usuário manda ao anunciante. Ele vê o texto antes de enviar: é o consentimento.
export const mensagemInteresse = (p: PostMural, perfil: Perfil | null): string => {
    const partes = [`Olá! Vi no Mural do Freela: "${p.titulo}". Tenho interesse.`];
    if (perfil) {
        const areasEmComum = p.areas === 'todas' ? perfil.areas : perfil.areas.filter(a => (p.areas as string[]).includes(a));
        const funcoes = areasEmComum.flatMap(a => perfil.funcoes[a] || []).slice(0, 3);
        const areas = areasEmComum.map(a => areaPorId(a)?.nome).filter(Boolean).slice(0, 2) as string[];
        const oQueFaco = funcoes.length ? funcoes.join(', ') : areas.join(' e ');
        const quem = [perfil.nome && `Meu nome é ${perfil.nome}`, oQueFaco && `atuo como ${oQueFaco}`, perfil.cidade && `em ${perfil.cidade}`]
            .filter(Boolean).join(', ');
        if (quem) partes.push(`${quem.charAt(0).toUpperCase()}${quem.slice(1)}.`);
        if (textoDrt(perfil)) partes.push(`Tenho registro profissional: ${textoDrt(perfil)}.`);
    }
    return partes.join(' ');
};

export type CanalInteresse = { tipo: 'whatsapp' | 'email' | 'link'; url: string; rotulo: string };

export const canalInteresse = (p: PostMural, mensagem: string): CanalInteresse | null => {
    const numero = whatsappNumero(p.contato?.whatsapp);
    if (numero) return { tipo: 'whatsapp', url: `https://wa.me/${numero}?text=${encodeURIComponent(mensagem)}`, rotulo: 'Abrir o WhatsApp' };
    if (p.contato?.email) {
        return { tipo: 'email', url: `mailto:${p.contato.email}?subject=${encodeURIComponent(`Interesse: ${p.titulo}`)}&body=${encodeURIComponent(mensagem)}`, rotulo: 'Abrir o e-mail' };
    }
    if (p.link) return { tipo: 'link', url: p.link, rotulo: p.link_rotulo || 'Abrir o link' };
    return null;
};

// Endereço para mostrar um post do Instagram dentro do app (só posts públicos). null = link de perfil ou outro formato.
export const instagramEmbed = (url?: string | null): string | null => {
    const m = /^https:\/\/(?:www\.)?instagram\.com\/(?:[A-Za-z0-9_.]+\/)?(p|reel|reels|tv)\/([A-Za-z0-9_-]{5,40})/.exec(url || '');
    if (!m) return null;
    return `https://www.instagram.com/${m[1] === 'reels' ? 'reel' : m[1]}/${m[2]}/embed/`;
};

// ---- Carga dos posts, com cópia no aparelho para funcionar sem internet ----

const CACHE_KEY = 'controle_freelas_mural_cache';

export interface MuralCarregado {
    posts: PostMural[];
    atualizado_em: string | null;
    origem: 'rede' | 'aparelho' | 'vazio';
    meusInteresses: string[]; // posts do servidor em que a conta já registrou interesse
}

export const lerMuralDoAparelho = (): MuralCarregado => {
    try {
        const bruto = localStorage.getItem(CACHE_KEY);
        if (bruto) {
            const arq = JSON.parse(bruto) as MuralArquivo;
            return { posts: postsValidos(arq.posts), atualizado_em: arq.atualizado_em || null, origem: 'aparelho', meusInteresses: [] };
        }
    } catch { /* cópia ilegível: ignora */ }
    return { posts: [], atualizado_em: null, origem: 'vazio', meusInteresses: [] };
};

// Posts dos parceiros. Sem servidor (ou sem rede) devolve null e o mural segue só com o arquivo.
const carregarDoServidor = async (): Promise<{ posts: PostMural[]; meusInteresses: string[] } | null> => {
    try {
        const r = await postsDoServidor();
        return { posts: postsValidos(r.posts), meusInteresses: Array.isArray(r.meus_interesses) ? r.meus_interesses : [] };
    } catch {
        return null;
    }
};

export const carregarMural = async (): Promise<MuralCarregado> => {
    const doServidor = carregarDoServidor();
    try {
        const resposta = await fetch(`${urlDoSite('mural.json')}?t=${Date.now()}`, { cache: 'no-store' });
        if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
        const arq = await resposta.json() as MuralArquivo;
        const servidor = await doServidor;
        let posts = postsValidos([...(Array.isArray(arq.posts) ? arq.posts : []), ...(servidor?.posts || [])]);
        if (!servidor) {
            // Servidor fora do ar: mantém os posts de parceiros da última cópia, em vez de sumirem
            const antigos = lerMuralDoAparelho().posts.filter(p => p.origem === 'servidor');
            posts = postsValidos([...posts, ...antigos]);
        }
        const ultimoDoServidor = (servidor?.posts || []).reduce((max, p) => (p.publicado_em > max ? p.publicado_em : max), '');
        const atualizado = [arq.atualizado_em || '', ultimoDoServidor].sort().pop() || null;
        try { localStorage.setItem(CACHE_KEY, JSON.stringify({ versao: arq.versao, atualizado_em: atualizado, posts })); } catch { /* sem espaço: segue sem cópia */ }
        return { posts, atualizado_em: atualizado, origem: 'rede', meusInteresses: servidor?.meusInteresses || [] };
    } catch (error) {
        console.warn('Mural indisponível na rede, usando a cópia do aparelho:', error);
        return lerMuralDoAparelho();
    }
};

export const AREAS_IDS = AREAS.map(a => a.id);
