import type { Perfil } from './perfilService';
import type { PostMural } from './muralService';
import { urlDoSite } from './nativoService';

// Conversa com o servidor das contas (public/api): login, perfil, posts do Mural,
// interessados, moderação e Rede de contatos. Fases 2 e 3 do PRD.
//
// O que vai para o servidor: o perfil e o que a pessoa publica. Freelas, valores,
// clientes e invoices NUNCA passam por aqui: continuam só no aparelho (e no Drive dela).

const API = urlDoSite('api/index.php');
const TOKEN_KEY = 'controle_freelas_conta_token';
export const EVENTO_SESSAO_ENCERRADA = 'controle-freelas:sessao-encerrada';

export interface UsuarioConta {
    id: number;
    nome: string;
    foto: string;
    papel: 'usuario' | 'verificado' | 'admin' | 'bloqueado';
    admin: boolean;
}

export interface AvisosConta {
    pedidos_contato: number;
    interessados: number;
    meus_posts: number;
    trabalhos?: number; // convites a responder, cobranças a pagar e pagamentos a confirmar
    pendentes?: number; // só admin
    denuncias?: number; // só admin
}

export type StatusPost = 'pendente' | 'aprovado' | 'rejeitado';

export interface PostDoDono extends PostMural {
    status: StatusPost;
    motivo: string | null;
    criado_em: number;
    interessados: number;
    vistas?: number; // quantas vezes o post foi aberto no Mural (só o total)
}

export interface PostPendente extends PostDoDono {
    autor_email: string;
    autor_conta: string;
}

export interface Interessado {
    usuario_id: number;
    nome: string;
    cidade: string;
    mensagem: string;
    whatsapp: string | null;
    email: string | null;
    linkedin?: string | null; // perfil profissional de quem se interessou
    instagram?: string | null;
    quando: number; // segundos
}

export interface Membro {
    id: number;
    nome: string;
    foto: string;
    cidade: string;
    uf: string;
    tipos: string[];
    areas: string[];
    funcoes: Record<string, string[]>;
    sobre: string;
    verificado: boolean;
    linkedin?: string | null;
    instagram?: string | null;
    reputacao?: Reputacao | null; // média das avaliações recebidas em trabalhos pelo app
    relacao?: 'nenhum' | 'pedido_enviado' | 'pedido_recebido' | 'contato';
}

export interface Reputacao { media: number; n: number }

// ---- comentários e contratação

export interface Comentario {
    id: number;
    nome: string;
    texto: string;
    quando: number; // segundos
    autor_do_post: boolean;
    verificado: boolean;
    meu: boolean;
    pode_apagar: boolean;
}

export interface ComentarioDenunciado {
    id: number; texto: string; oculto: boolean; quando: number; post: string; autor: string; autor_email: string; denuncias: number;
}

export type StatusTrabalho = 'convite' | 'aceito' | 'recusado' | 'cancelado' | 'cobrado' | 'pago_informado' | 'pago';

// Trabalho combinado pelo app: quem contrata convida, o freela aceita, cobra e confirma o recebimento
export interface Trabalho {
    id: string;
    papel: 'contratante' | 'freela'; // o meu papel neste trabalho
    outro: { id: number; nome: string; foto: string };
    titulo: string;
    descricao: string;
    data: string;
    data_fim: string | null;
    hora_inicio: string | null;
    hora_fim: string | null;
    local: string | null;
    valor: number;
    vencimento: string | null;
    status: StatusTrabalho;
    motivo: string | null;
    cobranca_msg: string | null;
    cobranca_pix: string | null;
    cobrado_em: number | null;
    pago_informado_em: number | null;
    recebido_em: number | null;
    criado_em: number;
    minha_nota: number | null;
    nota_recebida: number | null;
}

export interface NovoTrabalho {
    titulo: string;
    descricao?: string;
    data: string;
    data_fim?: string | null;
    hora_inicio?: string | null;
    hora_fim?: string | null;
    local?: string;
    valor: number;
    vencimento?: string | null;
}

export interface AvaliacaoRecebida { nota: number; comentario: string; quando: number; quem: string; como: 'contratante' | 'freela' }

export interface ItemContato {
    contato_id: number;
    membro: Membro;
    mensagem: string;
    quando: number;
    whatsapp?: string | null;
    email?: string | null;
}

export interface Contatos {
    recebidos: ItemContato[];
    enviados: ItemContato[];
    aceitos: ItemContato[];
}

export interface NovoPost {
    tipo: PostMural['tipo'];
    titulo: string;
    texto: string;
    autor_nome?: string;
    areas: string[] | 'todas';
    regiao?: string;
    data?: string | null;
    data_fim?: string | null;
    hora?: string | null;
    local?: string;
    valor?: string;
    link?: string;
    link_rotulo?: string;
    instagram?: string;
    contato?: { whatsapp?: string; email?: string };
}

export interface ResumoAdmin {
    usuarios: number; perfis: number; na_rede: number; parceiros: number; posts_no_ar: number;
    pendentes: number; denuncias: number; interesses: number; contatos: number; ativos_7d: number;
}

export interface DenunciaAdmin {
    post_id: string; titulo: string; texto: string; tipo: string; autor: string; status: string;
    denuncias: { quem: string; motivo: string; quando: number }[];
}

export interface ContaAdmin {
    id: number; nome: string; email: string; papel: UsuarioConta['papel']; tipos: string[]; cidade: string;
    posts: number; criado_em: number; visto_em: number;
}

export class ErroApi extends Error {
    codigo: string;
    status: number;
    constructor(codigo: string, mensagem: string, status = 0) {
        super(mensagem);
        this.codigo = codigo;
        this.status = status;
    }
}

export const mensagemDoErro = (e: unknown, padrao = 'Não deu certo. Tente de novo.'): string =>
    (e instanceof ErroApi ? e.message : padrao);

// ---- sessão guardada no aparelho

export const tokenConta = (): string | null => {
    try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
};
const guardarToken = (t: string) => { try { localStorage.setItem(TOKEN_KEY, t); } catch { /* sem espaço: a sessão vale só até fechar */ } };
export const esquecerToken = () => { try { localStorage.removeItem(TOKEN_KEY); } catch { /* nada a fazer */ } };

// ---- pedido genérico

type Opcoes = { corpo?: unknown; consulta?: Record<string, string | undefined>; semToken?: boolean };

export async function api<T = Record<string, unknown>>(rota: string, { corpo, consulta, semToken }: Opcoes = {}): Promise<T> {
    const params = new URLSearchParams({ r: rota });
    Object.entries(consulta || {}).forEach(([k, v]) => { if (v) params.set(k, v); });
    const token = semToken ? null : tokenConta();
    let resposta: Response;
    try {
        resposta = await fetch(`${API}?${params.toString()}`, {
            method: corpo !== undefined ? 'POST' : 'GET',
            headers: {
                ...(corpo !== undefined ? { 'Content-Type': 'application/json' } : {}),
                ...(token ? { 'X-CF-Sessao': token } : {}),
            },
            body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
            cache: 'no-store',
        });
    } catch {
        throw new ErroApi('rede', 'Sem conexão com o servidor. Verifique a internet e tente de novo.');
    }
    let dados: any = null;
    try { dados = await resposta.json(); } catch { /* resposta sem JSON (servidor fora do ar) */ }
    if (!dados || dados.ok !== true) {
        const codigo = dados?.erro || 'servidor';
        // Sessão que o servidor não reconhece mais (expirou, conta bloqueada ou excluída)
        if (token && (codigo === 'sem_sessao' || codigo === 'bloqueado')) {
            esquecerToken();
            window.dispatchEvent(new CustomEvent(EVENTO_SESSAO_ENCERRADA, { detail: codigo }));
        }
        throw new ErroApi(codigo, dados?.mensagem || 'O servidor não respondeu como esperado. Tente de novo mais tarde.', resposta.status);
    }
    return dados as T;
}

// ---- conta

export const estadoServidor = () => api<{ ativo: boolean; dev: boolean; versao: number }>('estado', { semToken: true });

type RespostaEntrar = { token: string; usuario: UsuarioConta; perfil: Perfil | null; novo: boolean };

const concluirEntrada = (r: RespostaEntrar) => { guardarToken(r.token); return r; };

export const entrarComGoogle = async (accessToken: string) =>
    concluirEntrada(await api<RespostaEntrar>('entrar', { corpo: { access_token: accessToken }, semToken: true }));

// Só existe no servidor de desenvolvimento (na hospedagem o servidor recusa)
export const entrarTeste = async (email: string, nome: string) =>
    concluirEntrada(await api<RespostaEntrar>('entrar', { corpo: { dev_email: email, dev_nome: nome }, semToken: true }));

export const sairDaConta = async () => {
    try { await api('sair', { corpo: {} }); } catch { /* sem rede: a sessão some do aparelho de qualquer jeito */ }
    esquecerToken();
};

export const buscarEu = () => api<{ usuario: UsuarioConta; perfil: Perfil | null; avisos: AvisosConta }>('eu');
export const salvarPerfilNoServidor = async (perfil: Perfil) => (await api<{ perfil: Perfil }>('perfil', { corpo: { perfil } })).perfil;
export const excluirConta = async () => { await api('conta/excluir', { corpo: {} }); esquecerToken(); };

// ---- posts

export const postsDoServidor = () => api<{ posts: PostMural[]; meus_interesses: string[] }>('posts');
export const criarPost = (post: NovoPost) => api<{ id: string; status: StatusPost }>('posts/criar', { corpo: { post } });
export const editarPost = (id: string, post: NovoPost) => api<{ id: string; status: StatusPost }>('posts/editar', { corpo: { id, post } });
// Conta a abertura dos posts (só o total; não diz quem viu). Falhar aqui não atrapalha ninguém.
export const avisarPostsVistos = (ids: string[]) => { api('posts/vistos', { corpo: { ids } }).catch(() => { /* sem rede */ }); };
export const removerPost = (id: string) => api('posts/remover', { corpo: { id } });
export const meusPosts = async () => (await api<{ posts: PostDoDono[] }>('meus-posts')).posts;
export const interessadosDoPost = async (id: string) => (await api<{ interessados: Interessado[] }>('interessados', { consulta: { id } })).interessados;
export const registrarInteresse = (postId: string, mensagem: string, whatsapp: string, comEmail: boolean) =>
    api('interesse', { corpo: { post_id: postId, mensagem, whatsapp, com_email: comEmail } });
export const denunciarPost = (postId: string, motivo: string) => api('denuncia', { corpo: { post_id: postId, motivo } });

// ---- comentários

export const comentariosDoPost = async (postId: string) => (await api<{ comentarios: Comentario[] }>('comentarios', { consulta: { id: postId } })).comentarios;
export const comentar = (postId: string, texto: string) => api<{ id?: number; repetido?: boolean }>('comentario', { corpo: { post_id: postId, texto } });
export const apagarComentario = (id: number) => api('comentario/remover', { corpo: { id } });
export const denunciarComentario = (id: number) => api('comentario/denunciar', { corpo: { id } });
export const adminComentarios = async () => (await api<{ comentarios: ComentarioDenunciado[] }>('admin/comentarios')).comentarios;
export const adminComentario = (id: number, acao: 'liberar' | 'apagar') => api('admin/comentario', { corpo: { id, acao } });

// ---- contratação

export const buscarTrabalhos = async () => (await api<{ jobs: Trabalho[] }>('jobs')).jobs;
export const convidarParaTrabalho = (para: number, job: NovoTrabalho) => api<{ id: string }>('job/convidar', { corpo: { para, job } });
export const responderConvite = (id: string, aceitar: boolean, motivo?: string) => api<{ status: StatusTrabalho }>('job/responder', { corpo: { id, aceitar, motivo } });
export const cancelarTrabalho = (id: string, motivo?: string) => api('job/cancelar', { corpo: { id, motivo } });
export const cobrarTrabalho = (id: string, mensagem: string, pix: string) => api('job/cobrar', { corpo: { id, mensagem, pix } });
export const informarPagamento = (id: string) => api('job/pagar', { corpo: { id } });
export const confirmarRecebimento = (id: string, recebeu: boolean) => api<{ status: StatusTrabalho }>('job/receber', { corpo: { id, recebeu } });
export const avaliarTrabalho = (id: string, nota: number, comentario: string) => api('job/avaliar', { corpo: { id, nota, comentario } });
export const avaliacoesDe = (usuarioId: number) => api<{ reputacao: Reputacao | null; avaliacoes: AvaliacaoRecebida[] }>('avaliacoes', { consulta: { id: String(usuarioId) } });

export const STATUS_TRABALHO: Record<StatusTrabalho, { rotulo: string; selo: string }> = {
    convite: { rotulo: 'Aguardando resposta', selo: 'bg-amber-100 text-amber-800' },
    aceito: { rotulo: 'Aceito', selo: 'bg-green-100 text-green-800' },
    recusado: { rotulo: 'Recusado', selo: 'bg-gray-200 text-gray-700' },
    cancelado: { rotulo: 'Cancelado', selo: 'bg-gray-200 text-gray-700' },
    cobrado: { rotulo: 'Cobrança enviada', selo: 'bg-sky-100 text-sky-800' },
    pago_informado: { rotulo: 'Pagamento informado', selo: 'bg-indigo-100 text-indigo-800' },
    pago: { rotulo: 'Pago', selo: 'bg-emerald-100 text-emerald-800' },
};

// Estrelas de uma nota, ex.: "★★★★☆"
export const estrelas = (nota: number): string => '★'.repeat(Math.round(nota)) + '☆'.repeat(Math.max(0, 5 - Math.round(nota)));

// ---- rede de contatos

export const buscarMembros = (filtros: { q?: string; area?: string; tipo?: string; uf?: string }) =>
    api<{ membros: Membro[]; total: number }>('membros', { consulta: filtros });
export const buscarContatos = () => api<Contatos>('contatos');
export const pedirContato = (para: number, mensagem: string) => api<{ status: 'pendente' | 'aceito' }>('contato/pedir', { corpo: { para, mensagem } });
export const responderContato = (id: number, aceitar: boolean) => api('contato/responder', { corpo: { id, aceitar } });
export const removerContato = (id: number) => api('contato/remover', { corpo: { id } });

// ---- administração

export const adminResumo = () => api<ResumoAdmin>('admin/resumo');

// Relatório de um patrocinador da tela de abertura: [exibições, toques] em cada período
export interface PatrocinioAdmin {
    id: string; nome: string; no_ar: boolean; desde: string | null;
    hoje: [number, number]; d7: [number, number]; d30: [number, number]; total: [number, number];
}
export const adminPatrocinio = async () => (await api<{ patrocinadores: PatrocinioAdmin[] }>('admin/patrocinio')).patrocinadores;

// Texto pronto para mandar ao patrocinador
export const relatorioDePatrocinio = (p: PatrocinioAdmin): string => {
    const taxa = p.total[0] > 0 ? ` (${((p.total[1] / p.total[0]) * 100).toFixed(1).replace('.', ',')}% tocaram)` : '';
    return `${p.nome} no app Controle & Freela\n`
        + `Últimos 7 dias: ${p.d7[0]} exibições, ${p.d7[1]} toques\n`
        + `Últimos 30 dias: ${p.d30[0]} exibições, ${p.d30[1]} toques\n`
        + `Desde o início${p.desde ? ` (${p.desde.split('-').reverse().join('/')})` : ''}: ${p.total[0]} exibições, ${p.total[1]} toques${taxa}`;
};
export const adminPendentes = async () => (await api<{ posts: PostPendente[] }>('admin/pendentes')).posts;
export const adminModerar = (id: string, acao: 'aprovar' | 'rejeitar', motivo?: string) => api('admin/moderar', { corpo: { id, acao, motivo } });
export const adminDenuncias = async () => (await api<{ denuncias: DenunciaAdmin[] }>('admin/denuncias')).denuncias;
export const adminResolverDenuncia = (postId: string) => api('admin/denuncia-resolver', { corpo: { post_id: postId } });
export const adminFuncoes = async () => (await api<{ funcoes: { area: string; nome: string; n: number }[] }>('admin/funcoes')).funcoes;
export const adminContas = async (q: string) => (await api<{ usuarios: ContaAdmin[] }>('admin/usuarios', { consulta: { q } })).usuarios;
export const adminMudarPapel = (id: number, papel: 'usuario' | 'verificado' | 'bloqueado') => api('admin/usuario', { corpo: { id, papel } });

// ---- textos de apoio

export const quandoFoi = (segundos: number): string => {
    const d = new Date(segundos * 1000);
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} às ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

const celula = (v: string) => `"${v.replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"`;

// Lista de interessados em CSV (abre no Excel e no Planilhas)
export const interessadosCsv = (lista: Interessado[]): string =>
    ['Nome;Cidade;WhatsApp;E-mail;LinkedIn;Instagram;Mensagem;Quando',
        ...lista.map(i => [i.nome, i.cidade, i.whatsapp || '', i.email || '', i.linkedin || '', i.instagram || '', i.mensagem.replace(/\s+/g, ' '), quandoFoi(i.quando)].map(celula).join(';')),
    ].join('\r\n');
