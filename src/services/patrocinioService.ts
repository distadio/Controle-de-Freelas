// Patrocinadores da tela de abertura.
//  - A lista fica em public/patrocinadores.json, publicada junto com o site (guia em docs/PATROCINIO.md).
//  - GLOBAL (areas: "todas") aparece para todo mundo; de NICHO (areas: ["audio", ...]) só para quem
//    tem uma dessas áreas no perfil. A escolha é feita no aparelho: o perfil não sai daqui para isso.
//  - Dois espaços: OFERECIMENTO (um cartão grande por abertura, em revezamento) e APOIO (faixa de marcas).
//  - Nada de rede de anúncios: são só imagens e links do próprio site, sem rastreador de terceiros.

import { Perfil } from './perfilService';
import { urlDoSite } from './nativoService';

export type Cota = 'oferecimento' | 'apoio';

// O Brasil em 3 regiões de patrocínio, juntando estados para nenhum ficar sem marca.
// Sem região = Nacional (o Brasil inteiro).
export const REGIOES_PATROCINIO = [
    { id: 'sudeste', nome: 'Sudeste', ufs: ['SP', 'RJ', 'MG', 'ES'] },
    { id: 'sul_centro_oeste', nome: 'Sul e Centro-Oeste', ufs: ['PR', 'SC', 'RS', 'DF', 'GO', 'MT', 'MS'] },
    { id: 'norte_nordeste', nome: 'Norte e Nordeste', ufs: ['AC', 'AP', 'AM', 'PA', 'RO', 'RR', 'TO', 'AL', 'BA', 'CE', 'MA', 'PB', 'PE', 'PI', 'RN', 'SE'] },
] as const;
export type RegiaoPatrocinio = typeof REGIOES_PATROCINIO[number]['id'];
export const regiaoDaUf = (uf: string): RegiaoPatrocinio | null =>
    REGIOES_PATROCINIO.find(r => (r.ufs as readonly string[]).includes(uf.toUpperCase()))?.id ?? null;

export interface Patrocinador {
    id: string;                  // letras minúsculas, números e hífen (aparece no relatório)
    nome: string;
    cota: Cota;
    areas: string[] | 'todas';   // 'todas' = global
    regioes?: RegiaoPatrocinio[]; // opcional: só para quem é destas regiões (sem o campo = Nacional)
    ufs?: string[];              // antigo: só para quem é destes estados (use regioes)
    frase?: string;              // chamada curta do cartão
    botao?: string;              // texto do botão (padrão: "Conhecer")
    link?: string;               // https://...
    logo?: string;               // arquivo em public/patrocinadores/ ou endereço https
    arte?: string;               // imagem de fundo do cartão de oferecimento
    cor?: string;                // #rrggbb: cor da marca, usada quando não há arte
    peso?: number;               // 1 a 10: quantas vezes entra no revezamento (padrão 1)
    inicio?: string;             // YYYY-MM-DD: primeiro dia no ar
    fim?: string;                // YYYY-MM-DD: último dia no ar
    exemplo?: boolean;           // marca de demonstração: não conta exibição nem clique
}

const CACHE = 'controle_freelas_patrocinadores';
const RODADA = 'controle_freelas_patro_rodada';
export const MAX_APOIOS = 4;

const texto = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const data = (v: unknown): string | undefined => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);
const https = (v: unknown): string | undefined => (typeof v === 'string' && /^https:\/\/[^\s"'<>]+$/i.test(v.trim()) ? v.trim() : undefined);
// Imagem: endereço https, ou só o nome de um arquivo da pasta public/patrocinadores/
const imagem = (v: unknown): string | undefined =>
    https(v) || (typeof v === 'string' && /^[a-z0-9][a-z0-9._-]{0,80}\.(png|jpe?g|webp|svg)$/i.test(v.trim()) ? v.trim() : undefined);

// Aceita só o que está bem formado: um item errado no arquivo não derruba a tela de abertura
export const normalizarPatrocinador = (bruto: unknown): Patrocinador | null => {
    if (!bruto || typeof bruto !== 'object') return null;
    const b = bruto as Record<string, unknown>;
    const id = texto(b.id, 40).toLowerCase();
    const nome = texto(b.nome, 60);
    if (!/^[a-z0-9][a-z0-9-]*$/.test(id) || !nome) return null;
    const areas = b.areas === 'todas'
        ? 'todas' as const
        : Array.isArray(b.areas) ? b.areas.filter((a): a is string => typeof a === 'string' && !!a.trim()).map(a => a.trim()) : [];
    if (areas !== 'todas' && areas.length === 0) return null;
    const ufs = Array.isArray(b.ufs) ? b.ufs.filter((u): u is string => typeof u === 'string' && /^[A-Za-z]{2}$/.test(u)).map(u => u.toUpperCase()) : [];
    const ids = REGIOES_PATROCINIO.map(r => r.id) as string[];
    const regioes = Array.isArray(b.regioes)
        ? [...new Set(b.regioes.filter((r): r is RegiaoPatrocinio => typeof r === 'string' && ids.includes(r)))]
        : [];
    const peso = Math.round(Number(b.peso));
    return {
        id,
        nome,
        cota: b.cota === 'oferecimento' ? 'oferecimento' : 'apoio',
        areas,
        // As 3 regiões juntas = Nacional
        ...(regioes.length && regioes.length < REGIOES_PATROCINIO.length ? { regioes } : {}),
        ...(ufs.length ? { ufs } : {}),
        frase: texto(b.frase, 90) || undefined,
        botao: texto(b.botao, 24) || undefined,
        link: https(b.link),
        logo: imagem(b.logo),
        arte: imagem(b.arte),
        cor: typeof b.cor === 'string' && /^#[0-9a-f]{6}$/i.test(b.cor) ? b.cor : undefined,
        peso: Number.isFinite(peso) ? Math.max(1, Math.min(10, peso)) : 1,
        inicio: data(b.inicio),
        fim: data(b.fim),
        exemplo: b.exemplo === true || undefined,
    };
};

export const lerLista = (bruto: unknown): Patrocinador[] => {
    const itens = (bruto as { patrocinadores?: unknown } | null)?.patrocinadores;
    if (!Array.isArray(itens)) return [];
    const vistos = new Set<string>();
    return itens.map(normalizarPatrocinador).filter((p): p is Patrocinador => {
        if (!p || vistos.has(p.id)) return false;
        vistos.add(p.id);
        return true;
    });
};

export const ehGlobal = (p: Patrocinador): boolean => p.areas === 'todas';

export const noAr = (p: Patrocinador, hoje: string): boolean =>
    (!p.inicio || p.inicio <= hoje) && (!p.fim || hoje <= p.fim);

// Global: todo mundo. De nicho: só quem tem a área no perfil. Regional: só quem é da região
// (pelo estado do perfil; quem não informou o estado vê só as campanhas nacionais).
export const apareceParaPerfil = (p: Patrocinador, perfil: Pick<Perfil, 'areas' | 'uf'> | null): boolean => {
    if (p.regioes || p.ufs) {
        const uf = (perfil?.uf || '').toUpperCase();
        const regiao = uf ? regiaoDaUf(uf) : null;
        const pelaRegiao = !!regiao && !!p.regioes?.includes(regiao);
        const peloEstado = !!uf && !!p.ufs?.includes(uf);
        if (!pelaRegiao && !peloEstado) return false;
    }
    if (p.areas === 'todas') return true;
    return !!perfil && p.areas.some(a => perfil.areas.includes(a));
};

export const patrocinadoresDoUsuario = (lista: Patrocinador[], perfil: Pick<Perfil, 'areas' | 'uf'> | null, hoje: string): Patrocinador[] =>
    lista.filter(p => noAr(p, hoje) && apareceParaPerfil(p, perfil));

// Revezamento justo pelo peso (quem tem peso 2 aparece o dobro), sem repetir o mesmo em sequência
// quando dá para evitar. É sempre a mesma fila para a mesma lista: a rodada só anda nela.
export const filaDeRevezamento = (lista: Patrocinador[]): Patrocinador[] => {
    const itens = [...lista].sort((a, b) => a.id.localeCompare(b.id)).map(p => ({ p, peso: p.peso || 1, atual: 0 }));
    const total = itens.reduce((s, i) => s + i.peso, 0);
    const fila: Patrocinador[] = [];
    for (let n = 0; n < total; n++) {
        itens.forEach(i => { i.atual += i.peso; });
        const vez = itens.reduce((m, i) => (i.atual > m.atual ? i : m), itens[0]);
        vez.atual -= total;
        fila.push(vez.p);
    }
    return fila;
};

export const escolherOferecimento = (doUsuario: Patrocinador[], rodada: number): Patrocinador | null => {
    const fila = filaDeRevezamento(doUsuario.filter(p => p.cota === 'oferecimento'));
    return fila.length ? fila[((rodada % fila.length) + fila.length) % fila.length] : null;
};

// Faixa de apoio: os de nicho primeiro (são os mais próximos de quem está vendo); passando do
// limite, a faixa gira a cada abertura para todos aparecerem.
export const escolherApoios = (doUsuario: Patrocinador[], rodada: number, max = MAX_APOIOS): Patrocinador[] => {
    const apoios = doUsuario.filter(p => p.cota === 'apoio')
        .sort((a, b) => Number(ehGlobal(a)) - Number(ehGlobal(b)) || a.id.localeCompare(b.id));
    if (apoios.length <= max) return apoios;
    const inicio = ((rodada % apoios.length) + apoios.length) % apoios.length;
    return Array.from({ length: max }, (_, i) => apoios[(inicio + i) % apoios.length]);
};

// O link sai marcado, para o patrocinador ver no painel dele quantas visitas vieram do app
export const linkDoPatrocinador = (p: Patrocinador, lugar: 'abertura' | 'apoio'): string | null => {
    if (!p.link) return null;
    try {
        const url = new URL(p.link);
        if (!url.searchParams.has('utm_source')) {
            url.searchParams.set('utm_source', 'controle_de_freelas');
            url.searchParams.set('utm_medium', lugar);
            url.searchParams.set('utm_campaign', p.id);
        }
        return url.toString();
    } catch {
        return null;
    }
};

export const imagemDoPatrocinador = (arquivo?: string): string | null =>
    !arquivo ? null : /^https:\/\//i.test(arquivo) ? arquivo : urlDoSite(`patrocinadores/${arquivo}`);

// ---- Aparelho e rede ----

export const patrocinadoresEmCache = (): Patrocinador[] => {
    try {
        return lerLista({ patrocinadores: JSON.parse(localStorage.getItem(CACHE) || '[]') });
    } catch {
        return [];
    }
};

// Busca a lista publicada; sem rede, fica valendo a última que o aparelho guardou
export const carregarPatrocinadores = async (): Promise<Patrocinador[]> => {
    try {
        const r = await fetch(urlDoSite('patrocinadores.json'), { cache: 'no-store' });
        if (!r.ok) throw new Error(String(r.status));
        const lista = lerLista(await r.json());
        try { localStorage.setItem(CACHE, JSON.stringify(lista)); } catch { /* sem espaço: segue sem guardar */ }
        return lista;
    } catch {
        return patrocinadoresEmCache();
    }
};

// Cada abertura do app anda uma casa no revezamento
export const proximaRodada = (): number => {
    try {
        const n = (parseInt(localStorage.getItem(RODADA) || '0', 10) || 0) + 1;
        localStorage.setItem(RODADA, String(n % 100000));
        return n;
    } catch {
        return Math.floor(Math.random() * 1000);
    }
};

// Conta exibição ('v') ou toque ('c') para o relatório do patrocinador. Vai só o id da marca:
// nada sobre quem viu. Se o servidor não responder, a tela segue igual.
export const registrarEvento = (p: Patrocinador, tipo: 'v' | 'c'): void => {
    if (p.exemplo) return;
    try {
        void fetch(`${urlDoSite('api/index.php')}?r=patro/evento`, {
            method: 'POST',
            keepalive: true,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: p.id, tipo }),
        }).catch(() => undefined);
    } catch { /* sem rede */ }
};

// Marcas inventadas, para mostrar a um interessado como a abertura fica cheia (endereço com ?demo-patrocinio).
// O toque nelas abre a página "Anuncie" no passo a passo de onde cada plano aparece.
export const GUIA_PATROCINIO = `${import.meta.env.BASE_URL}anuncie.html#onde-aparece`;
export const EXEMPLOS: Patrocinador[] = [
    { id: 'exemplo-global', nome: 'Sua Marca Aqui', cota: 'oferecimento', areas: 'todas', frase: 'Oferecimento global: aparece para todos os profissionais, de todas as áreas.', botao: 'Conhecer', link: GUIA_PATROCINIO, cor: '#f59e0b', peso: 1, exemplo: true },
    { id: 'exemplo-audio', nome: 'Áudio Pro', cota: 'oferecimento', areas: ['audio'], frase: 'Oferecimento de nicho: só quem trabalha com áudio vê este espaço.', botao: 'Ver ofertas', link: GUIA_PATROCINIO, cor: '#0ea5e9', peso: 1, exemplo: true },
    { id: 'exemplo-apoio-1', nome: 'Locadora Palco', cota: 'apoio', areas: 'todas', link: GUIA_PATROCINIO, exemplo: true },
    { id: 'exemplo-apoio-2', nome: 'Escola Backstage', cota: 'apoio', areas: 'todas', link: GUIA_PATROCINIO, exemplo: true },
    { id: 'exemplo-apoio-3', nome: 'Luz & Cia', cota: 'apoio', areas: ['iluminacao'], link: GUIA_PATROCINIO, exemplo: true },
];
