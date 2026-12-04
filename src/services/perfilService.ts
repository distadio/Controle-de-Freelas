import { Freela } from '../types';
import { nameKey, normalizeName } from './textService';

// Perfil do usuário e áreas de atuação (a "bolha" que vai filtrar o Mural do Freela).
// Ver docs/PRD-MURAL-DO-FREELA.md, seção 3 e Anexo A.

export type TipoPerfil = 'freela' | 'parceiro';

export interface Perfil {
    tipos: TipoPerfil[]; // uma conta pode ter os dois perfis
    nome: string;
    cidade: string;
    areas: string[]; // ids de AREAS
    funcoes: Record<string, string[]>; // por área: funções da lista e as acrescentadas pelo usuário
    conteudos: string[]; // ids de CONTEUDOS
    updated_at: string;
    uf?: string; // sigla do estado; usada no filtro "minha região" e na busca da rede
    // Registro profissional (o DRT, hoje emitido pela SRTE) de artistas, técnicos em espetáculos de
    // diversões e radialistas. Fica no aparelho (sai na fatura como responsável técnico) e, com conta,
    // aparece no perfil, na Rede e para quem anuncia vaga que exige o registro.
    drt?: string;
    drt_uf?: string; // estado da SRTE que emitiu
    drt_categoria?: CategoriaDrt | '';
    // Só valem para quem entrou na conta (ficam no servidor):
    sobre?: string; // apresentação curta, mostrada na Rede de contatos
    whatsapp?: string; // só aparece para os contatos aceitos
    linkedin?: string; // endereço do perfil; aparece no cartão da Rede e para quem recebe o seu interesse
    instagram?: string; // idem
    mostrar_email?: boolean; // idem
    visivel?: boolean; // aparecer na busca da Rede de contatos
}

export type CategoriaDrt = 'tecnico' | 'artista' | 'radialista';

// As três profissões com registro obrigatório (Lei 6.533/78 e Lei 6.615/78)
export const CATEGORIAS_DRT: { id: CategoriaDrt; label: string }[] = [
    { id: 'tecnico', label: 'Técnico em espetáculos' },
    { id: 'artista', label: 'Artista' },
    { id: 'radialista', label: 'Radialista' },
];

export const MAX_DRT = 20;

// Como o servidor guarda: letras, números, ponto, barra e hífen, em maiúsculas
export const limparDrt = (v?: string | null): string =>
    (v || '').replace(/[^A-Za-z0-9./-]/g, '').toUpperCase().slice(0, MAX_DRT);

// O registro para mostrar: "DRT/SRTE 12345/SP". Vazio quando não tem número.
export const textoDrt = (r?: { numero?: string; drt?: string; uf?: string; drt_uf?: string } | null): string => {
    const numero = limparDrt(r?.numero ?? r?.drt);
    if (!numero) return '';
    const uf = r?.uf ?? r?.drt_uf ?? '';
    return `DRT/SRTE ${numero}${uf && !numero.endsWith(`/${uf}`) ? `/${uf}` : ''}`;
};

export const rotuloCategoriaDrt = (id?: string | null): string => CATEGORIAS_DRT.find(c => c.id === id)?.label || '';

export const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR',
    'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'];

export const MAX_SOBRE = 300;

export interface AreaAtuacao {
    id: string;
    nome: string;
    icone: string;
    funcoes: string[];
    categorias: string[]; // categorias dos freelas que sugerem esta área
}

// As 12 áreas são fixas (aprovadas em 29/11/2026). As funções são abertas: o usuário
// acrescenta a dele e, de tempos em tempos, as mais usadas são promovidas para esta lista.
export const AREAS: AreaAtuacao[] = [
    { id: 'audio', nome: 'Áudio', icone: '🔊', categorias: ['som', 'mixagem_masterizacao'],
        funcoes: ['Técnico de PA', 'Técnico de monitor', 'Técnico de RF', 'Operador de som (corporativo)', 'Engenheiro de sistemas', 'Roadie de áudio', 'Técnico de gravação', 'Mixagem e masterização'] },
    { id: 'iluminacao', nome: 'Iluminação', icone: '💡', categorias: ['iluminacao'],
        funcoes: ['Iluminador', 'Operador de luz', 'Programador de console', 'Técnico e montador de luz', 'Eletricista de palco'] },
    { id: 'video_led', nome: 'Vídeo e LED', icone: '📹', categorias: ['video'],
        funcoes: ['Operador de corte', 'Técnico de painel de LED', 'Projeção e mapping', 'Operador de câmera ao vivo', 'VJ', 'Transmissão ao vivo'] },
    { id: 'palco', nome: 'Palco e estrutura', icone: '🏗️', categorias: [],
        funcoes: ['Diretor de palco', 'Roadie e backline', 'Rigger', 'Montador de estruturas', 'Carregador', 'Cenotécnico'] },
    { id: 'producao', nome: 'Produção', icone: '🎬', categorias: ['producao'],
        funcoes: ['Produtor executivo', 'Produtor técnico', 'Produtor de campo', 'Coordenador de evento', 'Tour manager'] },
    { id: 'artistas', nome: 'Artistas e performance', icone: '🎭', categorias: ['performance'],
        funcoes: ['Músico', 'Cantor', 'DJ', 'Ator e performer', 'Apresentador', 'Dançarino'] },
    { id: 'foto_filmagem', nome: 'Foto e filmagem', icone: '📸', categorias: ['fotografia', 'videomaker'],
        funcoes: ['Fotógrafo', 'Videomaker', 'Operador de drone'] },
    { id: 'pos_producao', nome: 'Pós-produção', icone: '✂️', categorias: ['edicao_audiovisual'],
        funcoes: ['Editor de vídeo', 'Colorista e motion', 'Editor de áudio'] },
    { id: 'bar_alimentacao', nome: 'Bar e alimentação', icone: '🍸', categorias: ['garcom'],
        funcoes: ['Garçom', 'Bartender', 'Cozinha e copa', 'Maître'] },
    { id: 'seguranca', nome: 'Segurança e brigada', icone: '🛡️', categorias: ['bombeiro_civil', 'seguranca_patrimonial'],
        funcoes: ['Bombeiro civil', 'Segurança patrimonial', 'Controlador de acesso', 'Socorrista'] },
    { id: 'recepcao', nome: 'Recepção e promoção', icone: '🤝', categorias: [],
        funcoes: ['Recepcionista', 'Promotor', 'Credenciamento', 'Cerimonialista'] },
    { id: 'logistica', nome: 'Logística e apoio', icone: '🚚', categorias: [],
        funcoes: ['Motorista', 'Técnico de gerador', 'Limpeza', 'Montagem e decoração'] },
];

export const CONTEUDOS: { id: string; label: string }[] = [
    { id: 'freelas', label: 'Freelas' },
    { id: 'vagas', label: 'Vagas' },
    { id: 'cursos', label: 'Cursos e treinamentos' },
    { id: 'workshops', label: 'Workshops e eventos' },
    { id: 'novidades', label: 'Novidades de marcas' },
];

export const MAX_FUNCAO = 40;

export const perfilVazio = (): Perfil => ({
    tipos: ['freela'],
    nome: '',
    cidade: '',
    areas: [],
    funcoes: {},
    conteudos: CONTEUDOS.map(c => c.id),
    updated_at: '',
});

export const areaPorId = (id: string): AreaAtuacao | undefined => AREAS.find(a => a.id === id);

// Áreas em que o usuário já trabalhou, pelas categorias dos freelas lançados (da mais frequente para a menos).
// Roda só no aparelho: nada dos freelas sai daqui.
export const sugerirAreas = (freelas: Freela[]): { area: AreaAtuacao; count: number }[] =>
    AREAS
        .map(area => ({ area, count: freelas.filter(f => area.categorias.includes(f.categoria)).length }))
        .filter(x => x.count > 0)
        .sort((a, b) => b.count - a.count);

// Limpa o texto digitado; se for igual a uma função da lista (sem contar maiúsculas e espaços), usa a grafia da lista
export const normalizarFuncao = (area: AreaAtuacao, texto: string): string => {
    const nome = normalizeName(texto).slice(0, MAX_FUNCAO);
    return area.funcoes.find(f => nameKey(f) === nameKey(nome)) || nome;
};

export const ehFuncaoNova = (area: AreaAtuacao, nome: string): boolean =>
    !area.funcoes.some(f => nameKey(f) === nameKey(nome));

// Funções que o usuário acrescentou e não estão na lista oficial. É a base do relatório
// periódico (quando o perfil for para a nuvem) que decide o que é promovido para o código.
export const funcoesNovas = (perfil: Perfil): { area: string; nome: string }[] =>
    perfil.areas.flatMap(id => {
        const area = areaPorId(id);
        if (!area) return [];
        return (perfil.funcoes[id] || []).filter(n => ehFuncaoNova(area, n)).map(nome => ({ area: id, nome }));
    });

// Onde a pessoa está, para mostrar: "São Paulo, SP"
export const lugarDe = (p: { cidade?: string; uf?: string }): string => [p.cidade, p.uf].filter(Boolean).join(', ');

// Deixa o perfil coerente antes de salvar: só áreas válidas e funções das áreas escolhidas
export const normalizarPerfil = (p: Perfil): Perfil => {
    const areas = p.areas.filter(id => !!areaPorId(id));
    const funcoes: Record<string, string[]> = {};
    areas.forEach(id => {
        const vistos = new Set<string>();
        funcoes[id] = (p.funcoes[id] || []).filter(n => {
            const k = nameKey(n);
            if (!k || vistos.has(k)) return false;
            vistos.add(k);
            return true;
        });
    });
    return {
        tipos: p.tipos.length ? p.tipos : ['freela'],
        nome: normalizeName(p.nome),
        cidade: normalizeName(p.cidade),
        areas,
        funcoes,
        conteudos: p.conteudos.filter(c => CONTEUDOS.some(x => x.id === c)),
        updated_at: new Date().toISOString(),
        uf: p.uf && UFS.includes(p.uf) ? p.uf : '',
        sobre: (p.sobre || '').trim().slice(0, MAX_SOBRE),
        whatsapp: (p.whatsapp || '').replace(/\D/g, '').slice(0, 13),
        linkedin: (p.linkedin || '').trim().slice(0, 150),
        instagram: (p.instagram || '').trim().slice(0, 150),
        mostrar_email: !!p.mostrar_email,
        visivel: !!p.visivel,
        ...normalizarDrt(p),
    };
};

// Sem número, o estado e a categoria do registro também saem
export const normalizarDrt = (p: Pick<Perfil, 'drt' | 'drt_uf' | 'drt_categoria'>): Pick<Perfil, 'drt' | 'drt_uf' | 'drt_categoria'> => {
    const drt = limparDrt(p.drt);
    return {
        drt,
        drt_uf: drt && p.drt_uf && UFS.includes(p.drt_uf) ? p.drt_uf : '',
        drt_categoria: drt && CATEGORIAS_DRT.some(c => c.id === p.drt_categoria) ? p.drt_categoria : '',
    };
};
