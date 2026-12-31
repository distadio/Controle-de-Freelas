import React, { useEffect, useMemo, useState } from 'react';
import { Compromisso } from '../../types';
import BaseModal from './BaseModal';
import { useLocalStorage } from '../../hooks/useLocalStorage';
import { Perfil, areaPorId, lugarDe } from '../../services/perfilService';
import { hojeLocal } from '../../services/statusService';
import { useConta } from '../../contexts/ContaContext';
import { registrarInteresse, denunciarPost, mensagemDoErro } from '../../services/contaService';
import ComentariosDoPost from '../ComentariosDoPost';
import { PainelBloquear } from '../PainelPessoa';
import {
    PostMural, TipoPost, TIPOS_POST, MuralCarregado,
    postsDoMural, quandoPost, areasDoPost, mensagemInteresse, canalInteresse, instagramEmbed,
} from '../../services/muralService';
import { compartilharTexto } from '../../services/nativoService';

interface MuralModalProps {
    isOpen: boolean;
    onClose: () => void;
    mural: MuralCarregado;
    carregando: boolean;
    onRecarregar: () => void;
    perfil: Perfil | null;
    onAbrirPerfil: () => void;
    compromissos: Compromisso[];
    onAdicionarAgenda: (post: PostMural) => void;
    onRemoverAgenda: (post: PostMural) => void;
    onVisto: (ids: string[]) => void;
    showToast: (message: string, type?: 'success' | 'error', duration?: number) => void;
    // Conta: publicar, meus posts, rede e administração (só aparecem com o servidor no ar)
    onPublicar: () => void;
    onMeusPosts: () => void;
    onRede: () => void;
    onAdmin: () => void;
    onEntrar: () => void; // leva ao login (no Meu perfil)
    avisos: { interessados: number; pedidos: number; admin: number };
}

const MOTIVOS_DENUNCIA = ['Golpe ou propaganda enganosa', 'Não é do setor de eventos', 'Área errada', 'Ofensivo', 'Repetido'];

const Selo: React.FC<{ n: number }> = ({ n }) => (n > 0
    ? <span data-dica="Quantidade de novidades esperando por você aqui." className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">{n > 9 ? '9+' : n}</span>
    : null);

type Filtro = 'todos' | 'salvos' | 'drt' | TipoPost;

const chip = (ativo: boolean) =>
    `flex-shrink-0 px-3 py-1.5 rounded-full border-2 text-xs font-semibold transition-colors ${ativo ? 'bg-purple-600 border-purple-600 text-white' : 'bg-white border-gray-300 text-gray-700'}`;

const MuralModal: React.FC<MuralModalProps> = ({
    isOpen, onClose, mural, carregando, onRecarregar, perfil, onAbrirPerfil,
    compromissos, onAdicionarAgenda, onRemoverAgenda, onVisto, showToast,
    onPublicar, onMeusPosts, onRede, onAdmin, onEntrar, avisos,
}) => {
    const hoje = hojeLocal();
    const conta = useConta();
    const [filtro, setFiltro] = useState<Filtro>('todos');
    const [salvos, setSalvos] = useLocalStorage<string[]>('controle_freelas_mural_salvos', []);
    const [interesses, setInteresses] = useLocalStorage<string[]>('controle_freelas_mural_interesses', []);
    const [soRegiao, setSoRegiao] = useLocalStorage<boolean>('controle_freelas_mural_so_regiao', false);
    const [ocultos, setOcultos] = useLocalStorage<number[]>('controle_freelas_mural_autores_ocultos', []);

    const temRegiao = !!(perfil?.uf || perfil?.cidade);
    const posts = useMemo(
        () => postsDoMural(mural.posts, perfil, hoje, { soMinhaRegiao: soRegiao && temRegiao, autoresOcultos: ocultos }),
        [mural.posts, perfil, hoje, soRegiao, temRegiao, ocultos],
    );

    // Abrir o mural zera o contador do sino
    useEffect(() => {
        if (isOpen && posts.length > 0) onVisto(posts.map(p => p.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, posts]);

    const tiposPresentes = useMemo(
        () => (Object.keys(TIPOS_POST) as TipoPost[]).filter(t => t !== 'comunicado' && posts.some(p => p.tipo === t)),
        [posts],
    );

    const visiveis = posts.filter(p =>
        filtro === 'todos' ? true : filtro === 'salvos' ? salvos.includes(p.id) : filtro === 'drt' ? !!p.exige_drt : p.tipo === filtro);
    const comDrt = posts.filter(p => p.exige_drt).length;

    const alternarSalvo = (id: string) =>
        setSalvos(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));

    const areasPerfil = perfil ? perfil.areas.map(a => areaPorId(a)?.nome).filter(Boolean).join(' · ') : '';

    return (
        <BaseModal isOpen={isOpen} onClose={onClose} title="Mural do Freela" titleIcon="📣" headerGradient="from-purple-600 to-indigo-600" maxWidth="sm:max-w-xl" applyPhoneAspectRatio={false}>
            <div className="p-4 space-y-3 bg-gray-50 min-h-full">
                {perfil ? (
                    <button type="button" onClick={onAbrirPerfil} data-dica="Abre o seu perfil para mudar as áreas de trabalho que filtram o Mural." className="w-full text-left bg-white rounded-xl shadow-sm p-3 flex items-center gap-3">
                        <span className="text-xl">🎯</span>
                        <span className="flex-1 min-w-0">
                            <span className="block text-xs text-gray-500">Mostrando só a sua área</span>
                            <span className="block text-sm font-semibold text-gray-900 truncate">{areasPerfil || 'Nenhuma área escolhida'}</span>
                        </span>
                        <span className="text-xs font-semibold text-purple-600 flex-shrink-0">Alterar</span>
                    </button>
                ) : (
                    <div className="bg-purple-50 border-2 border-purple-200 rounded-xl p-3 flex items-center gap-3">
                        <p className="flex-1 text-xs text-gray-700">
                            Você está vendo posts de todas as áreas. Preencha o perfil para ver só o que é da sua.
                        </p>
                        <button type="button" onClick={onAbrirPerfil} data-dica="Abre o formulário do perfil para o Mural mostrar só posts da sua área." className="flex-shrink-0 bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold px-3 py-2 rounded-lg">
                            Criar perfil
                        </button>
                    </div>
                )}

                {conta.disponivel && (
                    <div className={`grid gap-2 ${conta.usuario?.admin ? 'grid-cols-4' : 'grid-cols-3'}`}>
                        <button type="button" onClick={onPublicar} data-dica="Abre o formulário para você publicar um curso, vaga ou freela. O post passa por revisão." className="relative bg-purple-600 hover:bg-purple-700 text-white rounded-xl py-2.5 px-1 text-xs font-bold leading-tight">
                            <span className="block text-lg leading-none mb-1">✍️</span>Publicar
                        </button>
                        <button type="button" onClick={onMeusPosts} data-dica="Mostra os posts que você publicou e quem tem interesse neles." className="relative bg-white shadow-sm text-gray-800 rounded-xl py-2.5 px-1 text-xs font-bold leading-tight">
                            <span className="block text-lg leading-none mb-1">📋</span>Meus posts
                            <Selo n={avisos.interessados} />
                        </button>
                        <button type="button" onClick={onRede} data-dica="Abre a Rede de contatos para buscar pessoas, pedir contato e ver seus contatos." className="relative bg-white shadow-sm text-gray-800 rounded-xl py-2.5 px-1 text-xs font-bold leading-tight">
                            <span className="block text-lg leading-none mb-1">🤝</span>Rede
                            <Selo n={avisos.pedidos} />
                        </button>
                        {conta.usuario?.admin && (
                            <button type="button" onClick={onAdmin} data-dica="Abre o painel do administrador para revisar posts, denúncias e contas." className="relative bg-white shadow-sm text-gray-800 rounded-xl py-2.5 px-1 text-xs font-bold leading-tight">
                                <span className="block text-lg leading-none mb-1">🛡️</span>Admin
                                <Selo n={avisos.admin} />
                            </button>
                        )}
                    </div>
                )}

                <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
                    <button type="button" onClick={() => setFiltro('todos')} data-dica="Mostra todos os posts da sua área, sem filtro de tipo." className={chip(filtro === 'todos')}>Tudo ({posts.length})</button>
                    {temRegiao && (
                        <button type="button" onClick={() => setSoRegiao(v => !v)} aria-pressed={soRegiao} className={chip(soRegiao)} data-dica={soRegiao ? `Mostrando só posts de ${lugarDe(perfil!)}, de todo o Brasil ou online. Toque para ver todos.` : `Mostra só posts de ${lugarDe(perfil!)}, de todo o Brasil ou online.`}>
                            📍 Minha região
                        </button>
                    )}
                    {tiposPresentes.map(t => (
                        <button key={t} type="button" onClick={() => setFiltro(t)} data-dica={`Mostra só os posts do tipo ${TIPOS_POST[t].rotulo.toLowerCase()}.`} className={chip(filtro === t)}>
                            {TIPOS_POST[t].icone} {TIPOS_POST[t].rotulo}s
                        </button>
                    ))}
                    {comDrt > 0 && (
                        <button type="button" onClick={() => setFiltro('drt')} data-dica="Mostra só as vagas e freelas que exigem registro profissional (DRT/SRTE)." className={chip(filtro === 'drt')}>🪪 Exigem DRT ({comDrt})</button>
                    )}
                    <button type="button" onClick={() => setFiltro('salvos')} data-dica="Mostra só os posts que você guardou para ver depois." className={chip(filtro === 'salvos')}>🔖 Salvos ({salvos.filter(id => posts.some(p => p.id === id)).length})</button>
                </div>

                {visiveis.length === 0 ? (
                    <div className="bg-white rounded-xl shadow-sm p-6 text-center space-y-2">
                        <p className="text-4xl">{carregando ? '⏳' : '📭'}</p>
                        <p className="text-sm font-bold text-gray-900">
                            {carregando ? 'Carregando o mural...'
                                : filtro === 'salvos' ? 'Nenhum post salvo'
                                : mural.origem === 'vazio' ? 'Não foi possível carregar o mural'
                                : 'Nada novo na sua área por enquanto'}
                        </p>
                        <p className="text-xs text-gray-600">
                            {carregando ? 'Só um instante.'
                                : filtro === 'salvos' ? 'Toque em 🔖 num post para guardar aqui.'
                                : mural.origem === 'vazio' ? 'Verifique a internet e tente de novo.'
                                : 'Quando sair um curso, vaga ou freela da sua área, ele aparece aqui.'}
                        </p>
                        {!carregando && filtro !== 'salvos' && (
                            <button type="button" onClick={onRecarregar} data-dica="Busca de novo os posts mais recentes do Mural." className="bg-gray-100 hover:bg-gray-200 text-gray-800 text-sm font-semibold px-4 py-2 rounded-lg">
                                Atualizar
                            </button>
                        )}
                    </div>
                ) : (
                    <div className="space-y-3">
                        {visiveis.map(p => (
                            <CartaoPost
                                key={p.id}
                                post={p}
                                perfil={perfil}
                                salvo={salvos.includes(p.id)}
                                interessado={interesses.includes(p.id) || mural.meusInteresses.includes(p.id)}
                                usuarioId={conta.usuario?.id || null}
                                emailOculto={!!conta.usuario?.email_oculto}
                                onEntrar={onEntrar}
                                onAbrirPerfil={onAbrirPerfil}
                                onMeusPosts={onMeusPosts}
                                onOcultarAutor={() => {
                                    if (!p.autor.id) return;
                                    setOcultos(prev => (prev.includes(p.autor.id!) ? prev : [...prev, p.autor.id!]));
                                    showToast(`Você não verá mais posts de ${p.autor.nome}.`);
                                }}
                                naAgenda={compromissos.some(c => c.post_id === p.id)}
                                onSalvar={() => alternarSalvo(p.id)}
                                onInteresse={() => setInteresses(prev => (prev.includes(p.id) ? prev : [...prev, p.id]))}
                                onAgenda={() => (compromissos.some(c => c.post_id === p.id) ? onRemoverAgenda(p) : onAdicionarAgenda(p))}
                                showToast={showToast}
                            />
                        ))}
                    </div>
                )}

                <p className="text-[11px] text-gray-500 text-center pt-1">
                    {mural.origem === 'aparelho' && 'Sem internet: mostrando a última versão baixada. '}
                    {mural.atualizado_em && `Mural atualizado em ${mural.atualizado_em.slice(8, 10)}/${mural.atualizado_em.slice(5, 7)}/${mural.atualizado_em.slice(0, 4)}. `}
                    <button type="button" onClick={onRecarregar} data-dica="Busca de novo os posts mais recentes do Mural." className="underline font-semibold">Atualizar</button>
                    {ocultos.length > 0 && (
                        <>
                            {' • '}
                            <button type="button" onClick={() => setOcultos([])} data-dica="Volta a mostrar os posts dos autores que você tinha escondido." className="underline font-semibold">
                                Voltar a ver {ocultos.length === 1 ? 'o autor oculto' : `os ${ocultos.length} autores ocultos`}
                            </button>
                        </>
                    )}
                </p>
            </div>
        </BaseModal>
    );
};

const CartaoPost: React.FC<{
    post: PostMural;
    perfil: Perfil | null;
    salvo: boolean;
    interessado: boolean;
    naAgenda: boolean;
    onSalvar: () => void;
    onInteresse: () => void;
    onAgenda: () => void;
    showToast: (message: string, type?: 'success' | 'error', duration?: number) => void;
    usuarioId: number | null; // conta conectada (null = visitante)
    onEntrar: () => void;
    onAbrirPerfil: () => void;
    onMeusPosts: () => void;
    onOcultarAutor: () => void;
    emailOculto: boolean; // a conta entrou pela Apple com o e-mail oculto: não há e-mail para mostrar
}> = ({ post, perfil, salvo, interessado, naAgenda, onSalvar, onInteresse, onAgenda, showToast, usuarioId, onEntrar, onAbrirPerfil, onMeusPosts, onOcultarAutor, emailOculto }) => {
    const [aberto, setAberto] = useState(false);
    const [verComentarios, setVerComentarios] = useState(false);
    const [totalComentarios, setTotalComentarios] = useState(post.comentarios || 0);
    const [confirmando, setConfirmando] = useState(false);
    const [mensagem, setMensagem] = useState('');
    const [comWhats, setComWhats] = useState(true);
    const [comEmail, setComEmail] = useState(false);
    const [valorPedido, setValorPedido] = useState('');
    const [verInstagram, setVerInstagram] = useState(false);
    const [denunciando, setDenunciando] = useState(false);
    const [bloqueando, setBloqueando] = useState(false);
    const [motivo, setMotivo] = useState('');

    const tipo = TIPOS_POST[post.tipo];
    const quando = quandoPost(post);
    const longo = post.texto.length > 180;
    const canal = canalInteresse(post, mensagem || mensagemInteresse(post, perfil));
    // Posts publicados pelo app: o interesse também entra na lista do anunciante
    const noServidor = post.origem === 'servidor';
    const meuPost = noServidor && !!usuarioId && post.autor.id === usuarioId;
    const registra = noServidor && !!usuarioId && !meuPost;
    const embed = instagramEmbed(post.instagram);

    const abrirInteresse = () => {
        if (!canal && !usuarioId) {
            showToast('Entre na sua conta para avisar o anunciante.', 'error');
            onEntrar();
            return;
        }
        if (post.exige_drt && !perfil?.drt) {
            showToast('Esta vaga exige registro profissional (DRT/SRTE). Cadastre o seu número em Meu perfil.', 'error');
            onAbrirPerfil();
            return;
        }
        setMensagem(mensagemInteresse(post, perfil));
        setConfirmando(true);
    };

    const enviarInteresse = () => {
        const destino = canalInteresse(post, mensagem);
        if (!destino && !registra) return;
        // Abre o WhatsApp/e-mail primeiro, ainda dentro do toque (senão o navegador bloqueia a janela)
        if (destino) window.open(destino.url, '_blank', 'noopener');
        if (registra) {
            registrarInteresse(post.id, mensagem.trim(), comWhats ? (perfil?.whatsapp || '') : '', comEmail, valorPedido.trim())
                .then(() => { if (!destino) showToast('Interesse enviado! O anunciante recebe seu nome e sua mensagem.'); })
                .catch((e) => showToast(mensagemDoErro(e, 'Não foi possível registrar seu interesse.'), 'error'));
        }
        onInteresse();
        setConfirmando(false);
    };

    const abrirDenuncia = () => {
        if (!usuarioId) {
            showToast('Entre na sua conta para denunciar um post.', 'error');
            onEntrar();
            return;
        }
        setMotivo('');
        setDenunciando(true);
    };

    const enviarDenuncia = async () => {
        try {
            await denunciarPost(post.id, motivo.trim());
            showToast('Denúncia enviada. A administração vai olhar.');
            setDenunciando(false);
        } catch (e) {
            showToast(mensagemDoErro(e), 'error');
        }
    };

    const compartilhar = async () => {
        const linhas = [`${tipo.icone} *${post.titulo}*`, post.autor.nome];
        if (quando) linhas.push(`📅 ${quando}`);
        if (post.local) linhas.push(`📍 ${post.local}`);
        if (post.valor) linhas.push(`💰 ${post.valor}`);
        linhas.push('', post.texto);
        if (post.link || post.instagram) linhas.push('', (post.link || post.instagram)!);
        linhas.push('', '_Visto no Mural do Freela — Controle & Freela_');
        const texto = linhas.join('\n');
        if (await compartilharTexto(post.titulo, texto)) return;
        if (navigator.share) {
            try { await navigator.share({ title: post.titulo, text: texto }); } catch { /* cancelado */ }
            return;
        }
        try {
            await navigator.clipboard.writeText(texto);
            showToast('Post copiado!');
        } catch {
            showToast('Não foi possível copiar.', 'error');
        }
    };

    return (
        <article className={`bg-white rounded-xl shadow-sm overflow-hidden border ${post.patrocinado ? 'border-amber-300' : 'border-gray-100'}`}>
            {post.imagem && <img src={post.imagem} alt="" className="w-full max-h-56 object-cover" loading="lazy" />}
            <div className="p-3 space-y-2">
                <div className="flex items-center gap-2 flex-wrap">
                    <span data-dica={`Tipo do post: ${tipo.rotulo.toLowerCase()}.`} className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${tipo.selo}`}>{tipo.icone} {tipo.rotulo}</span>
                    {post.patrocinado && <span data-dica="Post de um patrocinador do app, destacado no Mural." className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">Patrocinado</span>}
                    {post.exige_drt && <span data-dica="Só quem tem registro profissional (DRT/SRTE) de artista, técnico em espetáculos ou radialista pode se candidatar." className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">🪪 Exige DRT</span>}
                    {post.preenchida && <span data-dica="Quem publicou já encontrou alguém para esta vaga. Não dá mais para se candidatar." className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-gray-800 text-white">✓ Vaga preenchida</span>}
                    {post.exemplo && <span data-dica="Post de exemplo para mostrar como o Mural funciona. Não é uma oportunidade real." className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-gray-100 text-gray-700">Exemplo</span>}
                    <span data-dica={post.autor.verificado ? 'Quem publicou. O ✓ indica que o administrador confirmou este parceiro.' : 'Quem publicou este post.'} className="text-[11px] text-gray-500 truncate">
                        {post.autor.nome}{post.autor.verificado ? ' ✓' : ''}
                    </span>
                </div>

                <h3 className="text-base font-bold text-gray-900 leading-snug">{post.titulo}</h3>

                {(quando || post.local || post.valor) && (
                    <ul className="text-xs text-gray-700 space-y-0.5">
                        {quando && <li>📅 {quando}</li>}
                        {post.local && <li>📍 {post.local}</li>}
                        {post.valor && <li>💰 {post.valor}</li>}
                    </ul>
                )}

                <p className={`text-sm text-gray-700 whitespace-pre-line ${!aberto && longo ? 'line-clamp-3' : ''}`}>{post.texto}</p>
                {longo && (
                    <button type="button" onClick={() => setAberto(v => !v)} data-dica={aberto ? 'Esconde o resto do texto do post.' : 'Mostra o texto completo do post.'} className="text-xs font-semibold text-purple-600">
                        {aberto ? 'Ver menos' : 'Ver mais'}
                    </button>
                )}

                <p data-dica="Áreas de trabalho e região a que este post se destina." className="text-[11px] text-gray-500">{areasDoPost(post)}{post.regiao ? ` • ${post.regiao}` : ''}</p>

                {(post.link || post.instagram) && (
                    <div className="flex gap-2 flex-wrap">
                        {post.link && (
                            <a href={post.link} target="_blank" rel="noopener noreferrer" data-dica="Abre o link do post em outra página." className="text-xs font-semibold text-blue-600 underline">
                                {post.link_rotulo || 'Saiba mais'}
                            </a>
                        )}
                        {post.instagram && embed && (
                            <button type="button" onClick={() => setVerInstagram(v => !v)} aria-expanded={verInstagram} data-dica={verInstagram ? 'Esconde o post do Instagram aqui dentro.' : 'Mostra o post do Instagram aqui mesmo, sem sair do app.'} className="text-xs font-semibold text-blue-600 underline">
                                {verInstagram ? 'Fechar o post do Instagram' : '▶ Ver o post do Instagram aqui'}
                            </button>
                        )}
                        {post.instagram && (
                            <a href={post.instagram} target="_blank" rel="noopener noreferrer" data-dica="Abre o post no Instagram em outra página." className="text-xs font-semibold text-blue-600 underline">
                                {embed ? 'Abrir no Instagram' : 'Ver no Instagram'}
                            </a>
                        )}
                    </div>
                )}

                {verInstagram && embed && (
                    <iframe
                        src={embed}
                        title={`Post do Instagram: ${post.titulo}`}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        sandbox="allow-scripts allow-same-origin allow-popups"
                        className="w-full h-[480px] rounded-lg border border-gray-200 bg-white"
                    />
                )}

                {confirmando ? (
                    <div className="bg-green-50 border-2 border-green-300 rounded-lg p-3 space-y-2">
                        <p className="text-xs text-green-900 font-semibold">
                            {canal?.tipo === 'link' && !registra
                                ? `Você vai abrir o link de ${post.autor.nome}.`
                                : `Esta mensagem vai para ${post.autor.nome}. Você pode editar antes de enviar:`}
                        </p>
                        {(canal?.tipo !== 'link' || registra) && (
                            <textarea
                                value={mensagem}
                                onChange={(e) => setMensagem(e.target.value)}
                                rows={4}
                                maxLength={500}
                                aria-label="Mensagem de interesse"
                                data-dica="Texto que será enviado a quem publicou. Você pode editar antes de enviar."
                                className="w-full p-2 border border-green-300 rounded-lg text-sm"
                            />
                        )}
                        {registra && (post.tipo === 'freela' || post.tipo === 'vaga') && (
                            <div data-dica="Opcional: quanto você pede por este trabalho. Só quem publicou vê, na lista de interessados.">
                                <label htmlFor={`valor-${post.id}`} className="block text-[11px] font-semibold text-green-900 mb-0.5">Quanto você pede? <span className="font-normal">(opcional)</span></label>
                                <input id={`valor-${post.id}`} value={valorPedido} onChange={(e) => setValorPedido(e.target.value)} maxLength={30} inputMode="text" className="w-full p-2 border border-green-300 rounded-lg text-sm" placeholder={post.valor ? `O anúncio diz: ${post.valor}` : 'Ex.: R$ 600 a diária'} />
                            </div>
                        )}
                        {registra && (
                            <div className="space-y-1.5">
                                <p className="text-[11px] text-green-900">Seu nome e a mensagem entram na lista de interessados do anunciante. Quer deixar um contato?</p>
                                {perfil?.whatsapp && (
                                    <label data-dica="Marcado, o anunciante vê o WhatsApp do seu perfil para falar com você." className="flex items-center gap-2 text-xs text-gray-800 cursor-pointer">
                                        <input type="checkbox" checked={comWhats} onChange={(e) => setComWhats(e.target.checked)} className="h-4 w-4 rounded text-green-600" />
                                        Incluir meu WhatsApp
                                    </label>
                                )}
                                {!emailOculto && <label data-dica="Marcado, o anunciante vê o e-mail da sua conta para responder você." className="flex items-center gap-2 text-xs text-gray-800 cursor-pointer">
                                    <input type="checkbox" checked={comEmail} onChange={(e) => setComEmail(e.target.checked)} className="h-4 w-4 rounded text-green-600" />
                                    Incluir o e-mail da minha conta
                                </label>}
                            </div>
                        )}
                        <div className="grid grid-cols-2 gap-2">
                            <button type="button" onClick={enviarInteresse} data-dica="Envia o seu interesse a quem publicou, pelo canal indicado no botão." className="bg-green-600 hover:bg-green-700 text-white py-2 rounded-lg text-sm font-semibold">
                                {canal?.rotulo || 'Enviar interesse'}
                            </button>
                            <button type="button" onClick={() => setConfirmando(false)} data-dica="Fecha esta janelinha sem enviar nada." className="bg-gray-100 text-gray-700 py-2 rounded-lg text-sm font-semibold">Voltar</button>
                        </div>
                    </div>
                ) : (
                    <div className="flex items-center gap-2 pt-1">
                        {meuPost && (
                            <button type="button" onClick={onMeusPosts} data-dica="Este post é seu. Abre a lista de quem demonstrou interesse." className="flex-[1.5] py-2 px-1 rounded-lg text-[13px] leading-tight font-semibold whitespace-nowrap bg-purple-100 text-purple-800">
                                Seu post • interessados
                            </button>
                        )}
                        {!meuPost && (canal || noServidor) && (
                            <button
                                type="button"
                                disabled={!!post.preenchida && !interessado}
                                onClick={abrirInteresse}
                                data-dica={interessado ? 'Você já avisou. Toque para enviar outra mensagem a quem publicou.' : 'Avisa quem publicou que você quer participar e abre a conversa.'}
                                className={`flex-[1.5] py-2 px-1 rounded-lg text-[13px] leading-tight font-semibold whitespace-nowrap transition-colors ${interessado ? 'bg-green-100 text-green-800' : post.preenchida ? 'bg-gray-200 text-gray-500' : 'bg-green-600 hover:bg-green-700 text-white'}`}
                            >
                                {interessado ? '✓ Enviado' : post.preenchida ? 'Vaga preenchida' : 'Tenho interesse'}
                            </button>
                        )}
                        {post.data && (
                            <button
                                type="button"
                                onClick={onAgenda}
                                data-dica={naAgenda ? 'Tira a data deste post da sua agenda de compromissos.' : 'Põe a data deste post na sua agenda de compromissos.'}
                                aria-pressed={naAgenda}
                                className={`flex-1 py-2 px-1 rounded-lg text-[13px] leading-tight font-semibold whitespace-nowrap transition-colors ${naAgenda ? 'bg-indigo-100 text-indigo-800' : 'bg-indigo-600 hover:bg-indigo-700 text-white'}`}
                            >
                                {naAgenda ? '✓ Na agenda' : '📅 Agenda'}
                            </button>
                        )}
                        <button type="button" onClick={onSalvar} data-dica={salvo ? 'Tira este post dos seus salvos.' : 'Guarda este post para ver depois, na aba Salvos.'} aria-pressed={salvo} aria-label={salvo ? 'Tirar dos salvos' : 'Salvar post'} className={`w-10 h-10 flex-shrink-0 rounded-lg text-lg ${salvo ? 'bg-purple-100' : 'bg-gray-100 hover:bg-gray-200'}`}>
                            {salvo ? '🔖' : '📑'}
                        </button>
                        <button type="button" onClick={compartilhar} data-dica="Envia este post por outro aplicativo ou copia o texto para você colar." aria-label="Compartilhar post" className="w-10 h-10 flex-shrink-0 rounded-lg text-lg bg-gray-100 hover:bg-gray-200">
                            📤
                        </button>
                    </div>
                )}

                {noServidor && (
                    <>
                        <button type="button" onClick={() => setVerComentarios(!verComentarios)} aria-expanded={verComentarios} data-dica={verComentarios ? 'Fecha os comentários deste post.' : 'Abre os comentários: dúvidas e respostas de quem viu este post.'} className="w-full text-left text-sm font-semibold text-purple-700">
                            💬 {totalComentarios > 0 ? `${totalComentarios} comentário${totalComentarios > 1 ? 's' : ''}` : 'Comentar'} {verComentarios ? '▴' : '▾'}
                        </button>
                        {verComentarios && <ComentariosDoPost postId={post.id} usuarioId={usuarioId} onEntrar={onEntrar} onMudouTotal={setTotalComentarios} showToast={showToast} />}
                    </>
                )}

                {noServidor && !meuPost && (bloqueando && post.autor.id ? (
                    <PainelBloquear pessoa={{ id: post.autor.id, nome: post.autor.nome }} onFechar={() => setBloqueando(false)} showToast={showToast} />
                ) : denunciando ? (
                    <div className="bg-red-50 border-2 border-red-200 rounded-lg p-3 space-y-2">
                        <p className="text-xs font-semibold text-red-900">O que há de errado com este post?</p>
                        <div className="flex flex-wrap gap-1.5">
                            {MOTIVOS_DENUNCIA.map(m => (
                                <button key={m} type="button" onClick={() => setMotivo(m)} data-dica={`Escolhe este motivo para a denúncia: ${m.toLowerCase()}.`} aria-pressed={motivo === m} className={chip(motivo === m)}>{m}</button>
                            ))}
                        </div>
                        <input value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={300} aria-label="Motivo da denúncia" data-dica="Escreva com suas palavras o que há de errado, se nenhum motivo acima servir." placeholder="Ou escreva o motivo" className="w-full p-2 border border-red-300 rounded-lg text-sm" />
                        <div className="grid grid-cols-2 gap-2">
                            <button type="button" onClick={enviarDenuncia} data-dica="Envia a denúncia para o administrador analisar este post." disabled={!motivo.trim()} className="bg-red-600 hover:bg-red-700 text-white py-2 rounded-lg text-sm font-semibold disabled:opacity-50">Denunciar</button>
                            <button type="button" onClick={() => setDenunciando(false)} data-dica="Fecha a denúncia sem enviar." className="bg-white border border-gray-300 text-gray-700 py-2 rounded-lg text-sm font-semibold">Voltar</button>
                        </div>
                    </div>
                ) : (
                    <p className="text-[11px] text-gray-400 text-right">
                        <button type="button" onClick={abrirDenuncia} data-dica="Avisa o administrador de que este post tem algum problema." className="underline">Denunciar</button>
                        {' • '}
                        <button type="button" onClick={onOcultarAutor} data-dica="Esconde de você todos os posts de quem publicou este." className="underline">Não ver mais este autor</button>
                        {usuarioId && post.autor.id && post.tipo !== 'comunicado' && (
                            <>
                                {' • '}
                                <button type="button" onClick={() => setBloqueando(true)} data-dica="Abre a confirmação para bloquear quem publicou: vocês deixam de se ver no Mural, nos comentários e na Rede." className="underline">Bloquear</button>
                            </>
                        )}
                    </p>
                ))}
            </div>
        </article>
    );
};

export default MuralModal;
