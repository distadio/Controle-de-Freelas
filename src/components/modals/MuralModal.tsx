import React, { useEffect, useMemo, useState } from 'react';
import { Compromisso } from '../../types';
import BaseModal from './BaseModal';
import { useLocalStorage } from '../../hooks/useLocalStorage';
import { Perfil, areaPorId } from '../../services/perfilService';
import { hojeLocal } from '../../services/statusService';
import {
    PostMural, TipoPost, TIPOS_POST, MuralCarregado,
    postsDoMural, quandoPost, areasDoPost, mensagemInteresse, canalInteresse,
} from '../../services/muralService';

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
    showToast: (message: string, type?: 'success' | 'error') => void;
}

type Filtro = 'todos' | 'salvos' | TipoPost;

const chip = (ativo: boolean) =>
    `flex-shrink-0 px-3 py-1.5 rounded-full border-2 text-xs font-semibold transition-colors ${ativo ? 'bg-purple-600 border-purple-600 text-white' : 'bg-white border-gray-300 text-gray-700'}`;

const MuralModal: React.FC<MuralModalProps> = ({
    isOpen, onClose, mural, carregando, onRecarregar, perfil, onAbrirPerfil,
    compromissos, onAdicionarAgenda, onRemoverAgenda, onVisto, showToast,
}) => {
    const hoje = hojeLocal();
    const [filtro, setFiltro] = useState<Filtro>('todos');
    const [salvos, setSalvos] = useLocalStorage<string[]>('controle_freelas_mural_salvos', []);
    const [interesses, setInteresses] = useLocalStorage<string[]>('controle_freelas_mural_interesses', []);

    const posts = useMemo(() => postsDoMural(mural.posts, perfil, hoje), [mural.posts, perfil, hoje]);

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
        filtro === 'todos' ? true : filtro === 'salvos' ? salvos.includes(p.id) : p.tipo === filtro);

    const alternarSalvo = (id: string) =>
        setSalvos(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));

    const areasPerfil = perfil ? perfil.areas.map(a => areaPorId(a)?.nome).filter(Boolean).join(' · ') : '';

    return (
        <BaseModal isOpen={isOpen} onClose={onClose} title="Mural do Freela" titleIcon="📣" headerGradient="from-purple-600 to-indigo-600" maxWidth="sm:max-w-xl" applyPhoneAspectRatio={false}>
            <div className="p-4 space-y-3 bg-gray-50 min-h-full">
                {perfil ? (
                    <button type="button" onClick={onAbrirPerfil} className="w-full text-left bg-white rounded-xl shadow-sm p-3 flex items-center gap-3">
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
                        <button type="button" onClick={onAbrirPerfil} className="flex-shrink-0 bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold px-3 py-2 rounded-lg">
                            Criar perfil
                        </button>
                    </div>
                )}

                <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
                    <button type="button" onClick={() => setFiltro('todos')} className={chip(filtro === 'todos')}>Tudo ({posts.length})</button>
                    {tiposPresentes.map(t => (
                        <button key={t} type="button" onClick={() => setFiltro(t)} className={chip(filtro === t)}>
                            {TIPOS_POST[t].icone} {TIPOS_POST[t].rotulo}s
                        </button>
                    ))}
                    <button type="button" onClick={() => setFiltro('salvos')} className={chip(filtro === 'salvos')}>🔖 Salvos ({salvos.filter(id => posts.some(p => p.id === id)).length})</button>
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
                            <button type="button" onClick={onRecarregar} className="bg-gray-100 hover:bg-gray-200 text-gray-800 text-sm font-semibold px-4 py-2 rounded-lg">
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
                                interessado={interesses.includes(p.id)}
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
                    <button type="button" onClick={onRecarregar} className="underline font-semibold">Atualizar</button>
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
    showToast: (message: string, type?: 'success' | 'error') => void;
}> = ({ post, perfil, salvo, interessado, naAgenda, onSalvar, onInteresse, onAgenda, showToast }) => {
    const [aberto, setAberto] = useState(false);
    const [confirmando, setConfirmando] = useState(false);
    const [mensagem, setMensagem] = useState('');

    const tipo = TIPOS_POST[post.tipo];
    const quando = quandoPost(post);
    const longo = post.texto.length > 180;
    const canal = canalInteresse(post, mensagem || mensagemInteresse(post, perfil));

    const abrirInteresse = () => {
        setMensagem(mensagemInteresse(post, perfil));
        setConfirmando(true);
    };

    const enviarInteresse = () => {
        const destino = canalInteresse(post, mensagem);
        if (!destino) return;
        window.open(destino.url, '_blank', 'noopener');
        onInteresse();
        setConfirmando(false);
    };

    const compartilhar = async () => {
        const linhas = [`${tipo.icone} *${post.titulo}*`, post.autor.nome];
        if (quando) linhas.push(`📅 ${quando}`);
        if (post.local) linhas.push(`📍 ${post.local}`);
        if (post.valor) linhas.push(`💰 ${post.valor}`);
        linhas.push('', post.texto);
        if (post.link || post.instagram) linhas.push('', (post.link || post.instagram)!);
        linhas.push('', '_Visto no Mural do Freela — Controle de Freelas_');
        const texto = linhas.join('\n');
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
                    <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${tipo.selo}`}>{tipo.icone} {tipo.rotulo}</span>
                    {post.patrocinado && <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">Patrocinado</span>}
                    {post.exemplo && <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-gray-100 text-gray-700">Exemplo</span>}
                    <span className="text-[11px] text-gray-500 truncate">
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
                    <button type="button" onClick={() => setAberto(v => !v)} className="text-xs font-semibold text-purple-600">
                        {aberto ? 'Ver menos' : 'Ver mais'}
                    </button>
                )}

                <p className="text-[11px] text-gray-500">{areasDoPost(post)}{post.regiao ? ` • ${post.regiao}` : ''}</p>

                {(post.link || post.instagram) && (
                    <div className="flex gap-2 flex-wrap">
                        {post.link && (
                            <a href={post.link} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-blue-600 underline">
                                {post.link_rotulo || 'Saiba mais'}
                            </a>
                        )}
                        {post.instagram && (
                            <a href={post.instagram} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-blue-600 underline">
                                Ver no Instagram
                            </a>
                        )}
                    </div>
                )}

                {confirmando ? (
                    <div className="bg-green-50 border-2 border-green-300 rounded-lg p-3 space-y-2">
                        <p className="text-xs text-green-900 font-semibold">
                            {canal?.tipo === 'link'
                                ? `Você vai abrir o link de ${post.autor.nome}.`
                                : `Esta mensagem vai para ${post.autor.nome}. Você pode editar antes de enviar:`}
                        </p>
                        {canal?.tipo !== 'link' && (
                            <textarea
                                value={mensagem}
                                onChange={(e) => setMensagem(e.target.value)}
                                rows={4}
                                maxLength={500}
                                aria-label="Mensagem de interesse"
                                className="w-full p-2 border border-green-300 rounded-lg text-sm"
                            />
                        )}
                        <div className="grid grid-cols-2 gap-2">
                            <button type="button" onClick={enviarInteresse} className="bg-green-600 hover:bg-green-700 text-white py-2 rounded-lg text-sm font-semibold">
                                {canal?.rotulo || 'Enviar'}
                            </button>
                            <button type="button" onClick={() => setConfirmando(false)} className="bg-gray-100 text-gray-700 py-2 rounded-lg text-sm font-semibold">Voltar</button>
                        </div>
                    </div>
                ) : (
                    <div className="flex items-center gap-2 pt-1">
                        {canal && (
                            <button
                                type="button"
                                onClick={abrirInteresse}
                                className={`flex-[1.5] py-2 px-1 rounded-lg text-[13px] leading-tight font-semibold whitespace-nowrap transition-colors ${interessado ? 'bg-green-100 text-green-800' : 'bg-green-600 hover:bg-green-700 text-white'}`}
                            >
                                {interessado ? '✓ Enviado' : 'Tenho interesse'}
                            </button>
                        )}
                        {post.data && (
                            <button
                                type="button"
                                onClick={onAgenda}
                                aria-pressed={naAgenda}
                                className={`flex-1 py-2 px-1 rounded-lg text-[13px] leading-tight font-semibold whitespace-nowrap transition-colors ${naAgenda ? 'bg-indigo-100 text-indigo-800' : 'bg-indigo-600 hover:bg-indigo-700 text-white'}`}
                            >
                                {naAgenda ? '✓ Na agenda' : '📅 Agenda'}
                            </button>
                        )}
                        <button type="button" onClick={onSalvar} aria-pressed={salvo} aria-label={salvo ? 'Tirar dos salvos' : 'Salvar post'} className={`w-10 h-10 flex-shrink-0 rounded-lg text-lg ${salvo ? 'bg-purple-100' : 'bg-gray-100 hover:bg-gray-200'}`}>
                            {salvo ? '🔖' : '📑'}
                        </button>
                        <button type="button" onClick={compartilhar} aria-label="Compartilhar post" className="w-10 h-10 flex-shrink-0 rounded-lg text-lg bg-gray-100 hover:bg-gray-200">
                            📤
                        </button>
                    </div>
                )}
            </div>
        </article>
    );
};

export default MuralModal;
