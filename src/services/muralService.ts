import { AREAS, Perfil, areaPorId } from './perfilService';
import { whatsappNumero } from './subService';

// Mural do Freela, fase 1 (docs/PRD-MURAL-DO-FREELA.md, seção 9.1): os posts ficam num
// arquivo publicado junto com o site (public/mural.json). O app baixa, guarda uma cópia
// no aparelho e filtra pela área do perfil AQUI: o servidor não sabe a área de ninguém.

export type TipoPost = 'curso' | 'workshop' | 'vaga' | 'freela' | 'novidade' | 'comunicado';

export interface PostMural {
    id: string;
    tipo: TipoPost;
    titulo: string;
    texto: string;
    autor: { nome: string; verificado?: boolean };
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

// Posts do mural do usuário: dentro da validade, da bolha dele, patrocinados primeiro e depois os mais novos
export const postsDoMural = (posts: PostMural[], perfil: Perfil | null, hoje: string): PostMural[] =>
    posts
        .filter(p => p.publicado_em <= hoje && !expirou(p, hoje) && noPerfil(p, perfil))
        .sort((a, b) => Number(!!b.patrocinado) - Number(!!a.patrocinado) || b.publicado_em.localeCompare(a.publicado_em) || a.id.localeCompare(b.id));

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

// ---- Carga do arquivo, com cópia no aparelho para funcionar sem internet ----

const CACHE_KEY = 'controle_freelas_mural_cache';

export interface MuralCarregado {
    posts: PostMural[];
    atualizado_em: string | null;
    origem: 'rede' | 'aparelho' | 'vazio';
}

export const lerMuralDoAparelho = (): MuralCarregado => {
    try {
        const bruto = localStorage.getItem(CACHE_KEY);
        if (bruto) {
            const arq = JSON.parse(bruto) as MuralArquivo;
            return { posts: postsValidos(arq.posts), atualizado_em: arq.atualizado_em || null, origem: 'aparelho' };
        }
    } catch { /* cópia ilegível: ignora */ }
    return { posts: [], atualizado_em: null, origem: 'vazio' };
};

export const carregarMural = async (): Promise<MuralCarregado> => {
    try {
        const resposta = await fetch(`${import.meta.env.BASE_URL}mural.json?t=${Date.now()}`, { cache: 'no-store' });
        if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
        const arq = await resposta.json() as MuralArquivo;
        const posts = postsValidos(arq.posts);
        try { localStorage.setItem(CACHE_KEY, JSON.stringify({ versao: arq.versao, atualizado_em: arq.atualizado_em, posts })); } catch { /* sem espaço: segue sem cópia */ }
        return { posts, atualizado_em: arq.atualizado_em || null, origem: 'rede' };
    } catch (error) {
        console.warn('Mural indisponível na rede, usando a cópia do aparelho:', error);
        return lerMuralDoAparelho();
    }
};

export const AREAS_IDS = AREAS.map(a => a.id);
