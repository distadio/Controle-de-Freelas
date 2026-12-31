import type { Perfil } from './perfilService';
import { textoDrt } from './perfilService';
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
// Alguém foi bloqueado ou desbloqueado: as telas abertas (Mural, comentários, Rede, Meus posts) se atualizam
export const EVENTO_BLOQUEIO_MUDOU = 'controle-freelas:bloqueio-mudou';

export interface UsuarioConta {
    id: number;
    nome: string;
    foto: string;
    papel: 'usuario' | 'verificado' | 'admin' | 'bloqueado';
    admin: boolean;
    google?: boolean; // por onde a conta entra
    apple?: boolean;
    email_oculto?: boolean; // escolheu "Ocultar meu e-mail" na Apple
}

export interface AvisosConta {
    pedidos_contato: number;
    interessados: number;
    meus_posts: number;
    trabalhos?: number; // convites a responder, cobranças a pagar e pagamentos a confirmar
    pendentes?: number; // só admin
    denuncias?: number; // só admin
    pedidos_patrocinio?: number; // só admin: pedidos de proposta ainda não respondidos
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
    valor_proposto?: string | null; // quanto a pessoa pede pela vaga (opcional)
    linkedin?: string | null; // perfil profissional de quem se interessou
    instagram?: string | null;
    drt?: RegistroDrt | null; // registro profissional de quem se interessou
    quando: number; // segundos
}

// Registro profissional (DRT/SRTE) como o servidor manda
export interface RegistroDrt { numero: string; uf: string; categoria: string }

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
    drt?: RegistroDrt | null;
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
    autor_id?: number | null; // só vem para quem tem conta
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
    exige_drt?: boolean; // vaga ou freela que pede registro profissional
}

export interface ResumoAdmin {
    usuarios: number; perfis: number; na_rede: number; parceiros: number; posts_no_ar: number;
    pendentes: number; denuncias: number; interesses: number; contatos: number; ativos_7d: number;
    pedidos_novos: number;
}

export interface DenunciaAdmin {
    post_id: string; titulo: string; texto: string; tipo: string; autor: string; status: string;
    denuncias: { quem: string; motivo: string; quando: number }[];
}

export interface PessoaBloqueada { id: number; nome: string; foto: string; quando: number }

export interface PessoaDenunciada {
    id: number; nome: string; email: string; admin: boolean;
    fora_da_busca: boolean; // três denúncias abertas: não aparece na busca da Rede até a administração olhar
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

export const estadoServidor = () => api<{ ativo: boolean; dev: boolean; versao: number; apple?: boolean }>('estado', { semToken: true });

type RespostaEntrar = { token: string; usuario: UsuarioConta; perfil: Perfil | null; novo: boolean };

const concluirEntrada = (r: RespostaEntrar) => { guardarToken(r.token); return r; };

// soExistente: só entra se a conta já existir (não cria conta para quem apenas conectou o backup)
export const entrarComGoogle = async (accessToken: string, soExistente = false) =>
    concluirEntrada(await api<RespostaEntrar>('entrar', { corpo: { access_token: accessToken, ...(soExistente ? { so_existente: true } : {}) }, semToken: true }));

// iPhone: o servidor confere com a Apple o comprovante do login
export const entrarComApple = async (r: { token: string; codigo?: string; nonce?: string; nome?: string }) =>
    concluirEntrada(await api<RespostaEntrar>('entrar', { corpo: { apple_token: r.token, codigo: r.codigo, nonce: r.nonce, nome: r.nome }, semToken: true }));

// Só existe no servidor de desenvolvimento (na hospedagem o servidor recusa)
export const entrarTeste = async (email: string, nome: string) =>
    concluirEntrada(await api<RespostaEntrar>('entrar', { corpo: { dev_email: email, dev_nome: nome }, semToken: true }));

export const sairDaConta = async () => {
    try { await api('sair', { corpo: {} }); } catch { /* sem rede: a sessão some do aparelho de qualquer jeito */ }
    esquecerToken();
};

export const buscarEu = () => api<{ usuario: UsuarioConta; perfil: Perfil | null; avisos: AvisosConta }>('eu');
export const salvarPerfilNoServidor = async (perfil: Perfil) => (await api<{ perfil: Perfil }>('perfil', { corpo: { perfil } })).perfil;
// faltaApple = a conta foi excluída, mas a ligação com a Apple precisa ser desfeita pela pessoa, em Ajustes
export const excluirConta = async (): Promise<{ faltaApple: boolean }> => {
    const r = await api<{ apple_revogada?: boolean }>('conta/excluir', { corpo: {} });
    esquecerToken();
    return { faltaApple: r.apple_revogada === false };
};

// ---- posts

export const postsDoServidor = () => api<{ posts: PostMural[]; meus_interesses: string[] }>('posts');
export const criarPost = (post: NovoPost) => api<{ id: string; status: StatusPost }>('posts/criar', { corpo: { post } });
export const editarPost = (id: string, post: NovoPost) => api<{ id: string; status: StatusPost }>('posts/editar', { corpo: { id, post } });
// Conta a abertura dos posts (só o total; não diz quem viu). Falhar aqui não atrapalha ninguém.
export const avisarPostsVistos = (ids: string[]) => { api('posts/vistos', { corpo: { ids } }).catch(() => { /* sem rede */ }); };
export const removerPost = (id: string) => api('posts/remover', { corpo: { id } });
export const meusPosts = async () => (await api<{ posts: PostDoDono[] }>('meus-posts')).posts;
export const interessadosDoPost = (id: string) => api<{ post: { id: string; titulo: string; vaga_id: number | null; preenchida: boolean }; interessados: Interessado[] }>('interessados', { consulta: { id } });
export const registrarInteresse = (postId: string, mensagem: string, whatsapp: string, comEmail: boolean, valorProposto = '') =>
    api('interesse', { corpo: { post_id: postId, mensagem, whatsapp, com_email: comEmail, valor_proposto: valorProposto } });
export const marcarPostPreenchido = (id: string, preenchida: boolean) => api('posts/preenchida', { corpo: { id, preenchida } });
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

// ---- painel do contratante: eventos, escala da equipe e ocorrências

export type StatusVaga = 'aberta' | 'convidado' | 'confirmado' | 'recusado' | 'cancelado';

export interface Vaga {
    id: number;
    area: string; // disciplina (id de AREAS)
    funcao: string;
    cache: number;
    chamada: string | null; // horário de chegada
    hora_fim: string | null;
    obs: string;
    status: StatusVaga;
    pago: boolean;
    cobrado: boolean; // a pessoa já enviou a cobrança pelo app
    pessoa: { id: number | null; nome: string; foto: string; contato: string | null } | null; // id null = pessoa de fora do app
    job_id: string | null;
    post_id: string | null; // vaga publicada no Mural
    post_status: string | null;
    interessados: number;
}

export interface ResumoEvento {
    vagas: number; confirmados: number; convidados: number; abertas: number;
    comprometido: number; pago: number; a_pagar: number; orcamento: number; cobrancas: number;
}

export interface EventoContratante {
    id: string;
    nome: string;
    cliente: string;
    local: string;
    data: string;
    data_fim: string | null;
    orcamento: number;
    notas: string;
    arquivado: boolean;
    resumo: ResumoEvento;
}

export type TipoOcorrencia = 'atraso' | 'falta' | 'hora_extra' | 'elogio' | 'outro';
export interface Ocorrencia { id: number; pessoa_id: number | null; pessoa_nome: string; tipo: TipoOcorrencia; texto: string; quando: number }

export const TIPOS_OCORRENCIA: Record<TipoOcorrencia, { rotulo: string; icone: string; selo: string }> = {
    atraso: { rotulo: 'Atraso', icone: '⏰', selo: 'bg-amber-100 text-amber-800' },
    falta: { rotulo: 'Falta', icone: '🚫', selo: 'bg-red-100 text-red-800' },
    hora_extra: { rotulo: 'Hora extra', icone: '➕', selo: 'bg-sky-100 text-sky-800' },
    elogio: { rotulo: 'Elogio', icone: '👏', selo: 'bg-green-100 text-green-800' },
    outro: { rotulo: 'Outro', icone: '📝', selo: 'bg-gray-200 text-gray-700' },
};

export const STATUS_VAGA: Record<StatusVaga, { rotulo: string; selo: string; borda: string }> = {
    aberta: { rotulo: 'Vaga aberta', selo: 'bg-gray-200 text-gray-700', borda: 'border-l-gray-400' },
    convidado: { rotulo: 'Convidado', selo: 'bg-amber-100 text-amber-800', borda: 'border-l-yellow-400' },
    confirmado: { rotulo: 'Confirmado', selo: 'bg-green-100 text-green-800', borda: 'border-l-green-500' },
    recusado: { rotulo: 'Recusou', selo: 'bg-red-100 text-red-800', borda: 'border-l-red-500' },
    cancelado: { rotulo: 'Cancelado', selo: 'bg-red-100 text-red-800', borda: 'border-l-red-500' },
};

export interface NovoEvento { nome: string; cliente?: string; local?: string; data: string; data_fim?: string | null; orcamento?: number; notas?: string; arquivado?: boolean }
export interface NovaVaga { area: string; funcao: string; cache: number; chamada?: string | null; hora_fim?: string | null; obs?: string; quantidade?: number }
export type PessoaDaVaga = { membro_id: number } | { nome_externo: string; contato_externo?: string; confirmado?: boolean };

export const buscarEventos = async () => (await api<{ eventos: EventoContratante[] }>('eventos')).eventos;
export const buscarEvento = (id: string) => api<{ evento: EventoContratante; escala: Vaga[]; ocorrencias: Ocorrencia[] }>('evento', { consulta: { id } });
export const salvarEvento = (evento: NovoEvento, id?: string) => api<{ id: string }>('evento/salvar', { corpo: { id, evento } });
export const removerEvento = (id: string) => api('evento/remover', { corpo: { id } });
export const criarVagas = (eventoId: string, vaga: NovaVaga) => api<{ ids: number[] }>('escala/salvar', { corpo: { evento_id: eventoId, vaga } });
export const editarVaga = (id: number, vaga: NovaVaga) => api<{ id: number; travada?: boolean }>('escala/salvar', { corpo: { id, vaga } });
export const escalarPessoa = (id: number, pessoa: PessoaDaVaga) => api('escala/atribuir', { corpo: { id, ...pessoa } });
export const liberarVaga = (id: number, motivo = '') => api('escala/liberar', { corpo: { id, motivo } });
export const situacaoDaVaga = (id: number, mudanca: { status?: 'convidado' | 'confirmado' | 'recusado'; pago?: boolean }) => api('escala/situacao', { corpo: { id, ...mudanca } });
export const removerVaga = (id: number) => api('escala/remover', { corpo: { id } });
export const publicarVaga = (id: number, texto: string, regiao: string) => api<{ post_id: string; status: StatusPost }>('escala/publicar', { corpo: { id, texto, regiao } });
export const registrarOcorrencia = (eventoId: string, o: { pessoa_id?: number | null; pessoa_nome?: string; tipo: TipoOcorrencia; texto: string }) =>
    api('ocorrencia/salvar', { corpo: { evento_id: eventoId, ...o } });
export const removerOcorrencia = (id: number) => api('ocorrencia/remover', { corpo: { id } });

// ---- perfil público

export interface PerfilPublico {
    perfil: Membro;
    eu: boolean;
    desde: string; // ano em que entrou
    trabalhos_como_freela: number;
    trabalhos_como_contratante: number;
    posts_no_ar: number;
    avaliacoes: AvaliacaoRecebida[];
    pode_convidar: boolean; // é meu contato ou demonstrou interesse num post meu
    meu_historico?: { trabalhos: number; ocorrencias: Partial<Record<TipoOcorrencia, number>> }; // só eu vejo
}
export const buscarPerfilPublico = (usuarioId: number) => api<PerfilPublico>('perfil-publico', { consulta: { id: String(usuarioId) } });

// Ordem do dia de um evento, em texto, para mandar à equipe
export const ordemDoDia = (evento: EventoContratante, escala: Vaga[], nomeArea: (id: string) => string): string => {
    const dataBR = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
    const dias = evento.data_fim && evento.data_fim > evento.data ? `${dataBR(evento.data)} a ${dataBR(evento.data_fim)}` : dataBR(evento.data);
    const linhas = [`*${evento.nome}*`, dias + (evento.local ? ` • ${evento.local}` : ''), ''];
    const escalados = escala.filter(v => v.pessoa && (v.status === 'confirmado' || v.status === 'convidado'))
        .sort((a, b) => (a.chamada || '99:99').localeCompare(b.chamada || '99:99') || a.area.localeCompare(b.area));
    if (escalados.length === 0) linhas.push('Equipe ainda não definida.');
    escalados.forEach(v => linhas.push(`${v.chamada || '--:--'}  ${v.pessoa!.nome} • ${v.funcao} (${nomeArea(v.area)})${v.status === 'convidado' ? ' (a confirmar)' : ''}`));
    const abertas = escala.filter(v => !v.pessoa || v.status === 'recusado' || v.status === 'cancelado').length;
    if (abertas > 0) linhas.push('', `${abertas} vaga${abertas > 1 ? 's' : ''} em aberto.`);
    if (evento.notas.trim()) linhas.push('', evento.notas.trim());
    return linhas.join('\n');
};

// Custos da equipe em CSV (abre no Excel e no Planilhas)
export const custosCsv = (evento: EventoContratante, escala: Vaga[], nomeArea: (id: string) => string): string => {
    const num = (v: number) => v.toFixed(2).replace('.', ',');
    const cel = (v: string) => `"${v.replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"`;
    return ['Disciplina;Função;Pessoa;Chamada;Situação;Cachê (R$);Pago',
        ...escala.map(v => [nomeArea(v.area), v.funcao, v.pessoa?.nome || '(vaga aberta)', v.chamada || '', STATUS_VAGA[v.status].rotulo].map(cel).join(';') + `;${num(v.cache)};${v.pago ? 'Sim' : 'Não'}`),
        '',
        `${cel('Orçamento')};;;;;${num(evento.resumo.orcamento)}`,
        `${cel('Comprometido (confirmados)')};;;;;${num(evento.resumo.comprometido)}`,
        `${cel('Pago')};;;;;${num(evento.resumo.pago)}`,
        `${cel('A pagar')};;;;;${num(evento.resumo.a_pagar)}`,
    ].join('\r\n');
};

// ---- rede de contatos

export const buscarMembros = (filtros: { q?: string; area?: string; tipo?: string; uf?: string; drt?: string }) =>
    api<{ membros: Membro[]; total: number }>('membros', { consulta: filtros });
export const buscarContatos = () => api<Contatos>('contatos');
export const pedirContato = (para: number, mensagem: string) => api<{ status: 'pendente' | 'aceito' }>('contato/pedir', { corpo: { para, mensagem } });
export const responderContato = (id: number, aceitar: boolean) => api('contato/responder', { corpo: { id, aceitar } });
export const removerContato = (id: number) => api('contato/remover', { corpo: { id } });

// ---- bloquear e denunciar pessoas

export const buscarBloqueados = async () => (await api<{ bloqueados: PessoaBloqueada[] }>('bloqueados')).bloqueados;
export const bloquearPessoa = async (id: number) => {
    const r = await api<{ trabalhos_abertos: number }>('pessoa/bloquear', { corpo: { id } });
    window.dispatchEvent(new Event(EVENTO_BLOQUEIO_MUDOU));
    return r;
};
export const desbloquearPessoa = async (id: number) => {
    await api('pessoa/desbloquear', { corpo: { id } });
    window.dispatchEvent(new Event(EVENTO_BLOQUEIO_MUDOU));
};
export const denunciarPessoa = (id: number, motivo: string) => api('pessoa/denunciar', { corpo: { id, motivo } });

// ---- administração

export const adminPessoasDenunciadas = async () => (await api<{ pessoas: PessoaDenunciada[] }>('admin/pessoas-denunciadas')).pessoas;
export const adminResolverPessoa = (id: number) => api('admin/pessoa-resolver', { corpo: { id } });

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
// Pedido de proposta enviado pela página "Anuncie" (a prévia com a marca)
export type StatusPedido = 'novo' | 'respondido' | 'arquivado';
export interface PedidoPatrocinio {
    id: string; empresa: string; contato: string; whatsapp: string; email: string; site: string;
    interesse: { lotes?: string[]; publico?: 'todos' | 'area' | 'uf'; areas?: string[]; regioes?: string[]; ufs?: string[]; periodo?: string; inicio?: string };
    frase: string; cor: string; mensagem: string; tem_logo: boolean; tem_arte: boolean;
    status: StatusPedido; criado_em: number; respondido_em: number | null;
}
export const adminPedidos = async (arquivados = false) =>
    (await api<{ pedidos: PedidoPatrocinio[] }>('admin/pedidos', { consulta: arquivados ? { arquivados: '1' } : {} })).pedidos;
export const adminPedidoStatus = (id: string, status: StatusPedido) => api('admin/pedido', { corpo: { id, status } });
export const adminPedidoApagar = (id: string) => api('admin/pedido', { corpo: { id, apagar: true } });
export const adminPedidoImagem = async (id: string, tipo: 'logo' | 'arte') =>
    (await api<{ imagem: string }>('admin/pedido-imagem', { consulta: { id, tipo } })).imagem;

export const LOTES_PEDIDO: Record<string, string> = {
    master: 'Master', tela: 'Tela inteira', cartao: 'Cartão de oferecimento', marca_dagua: "Marca d'água",
    rodape: 'Rodapé de apoio', fatura: 'Fatura', post: 'Post de treinamento', pacote: 'Pacote (cartão + post)',
};
export const PERIODOS_PEDIDO: Record<string, string> = {
    mes: '1 mês', trimestre: 'Trimestre', semestre: 'Semestre', ano: 'Ano', nao_sei: 'Ainda não sabe',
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
    ['Nome;Cidade;WhatsApp;E-mail;LinkedIn;Instagram;DRT/SRTE;Mensagem;Quando',
        ...lista.map(i => [i.nome, i.cidade, i.whatsapp || '', i.email || '', i.linkedin || '', i.instagram || '', textoDrt(i.drt).replace('DRT/SRTE ', ''), i.mensagem.replace(/\s+/g, ' '), quandoFoi(i.quando)].map(celula).join(';')),
    ].join('\r\n');
