import React, { useCallback, useEffect, useState } from 'react';
import BaseModal from './BaseModal';
import EntrarNaConta from '../EntrarNaConta';
import { useConta } from '../../contexts/ContaContext';
import { TIPOS_POST, quandoPost, areasDoPost } from '../../services/muralService';
import { whatsappNumero } from '../../services/subService';
import LinksDoPerfil from '../LinksDoPerfil';
import {
    PostDoDono, Interessado, meusPosts, removerPost, interessadosDoPost, interessadosCsv, quandoFoi, mensagemDoErro,
} from '../../services/contaService';

interface MeusPostsModalProps {
    isOpen: boolean;
    onClose: () => void;
    onPublicar: () => void;
    onEditar: (post: PostDoDono) => void;
    onMudou: () => void; // um post saiu do ar: o mural precisa recarregar
    showToast: (message: string, type?: 'success' | 'error') => void;
}

const STATUS: Record<PostDoDono['status'], { rotulo: string; classe: string }> = {
    pendente: { rotulo: 'Em revisão', classe: 'bg-amber-100 text-amber-800' },
    aprovado: { rotulo: 'No ar', classe: 'bg-green-100 text-green-800' },
    rejeitado: { rotulo: 'Não aprovado', classe: 'bg-red-100 text-red-800' },
};

const baixar = (nome: string, conteudo: string) => {
    // O "﻿" faz o Excel abrir os acentos certos
    const url = URL.createObjectURL(new Blob(['﻿', conteudo], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = nome;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const MeusPostsModal: React.FC<MeusPostsModalProps> = ({ isOpen, onClose, onPublicar, onEditar, onMudou, showToast }) => {
    const { usuario } = useConta();
    const [posts, setPosts] = useState<PostDoDono[] | null>(null);
    const [erro, setErro] = useState<string | null>(null);
    const [aberto, setAberto] = useState<PostDoDono | null>(null);
    const [interessados, setInteressados] = useState<Interessado[] | null>(null);
    const [removendo, setRemovendo] = useState<string | null>(null);

    const carregar = useCallback(async () => {
        setErro(null);
        try {
            setPosts(await meusPosts());
        } catch (e) {
            setErro(mensagemDoErro(e, 'Não foi possível carregar seus posts.'));
        }
    }, []);

    useEffect(() => { if (isOpen && usuario) carregar(); }, [isOpen, usuario, carregar]);

    const abrirInteressados = async (post: PostDoDono) => {
        setAberto(post);
        setInteressados(null);
        try {
            setInteressados(await interessadosDoPost(post.id));
        } catch (e) {
            showToast(mensagemDoErro(e, 'Não foi possível carregar a lista.'), 'error');
            setAberto(null);
        }
    };

    const remover = async (post: PostDoDono) => {
        if (removendo !== post.id) {
            setRemovendo(post.id);
            return;
        }
        try {
            await removerPost(post.id);
            setPosts(prev => (prev || []).filter(p => p.id !== post.id));
            showToast('Post removido.');
            onMudou();
        } catch (e) {
            showToast(mensagemDoErro(e), 'error');
        } finally {
            setRemovendo(null);
        }
    };

    const copiarLista = async () => {
        if (!interessados || !aberto) return;
        const texto = [`Interessados em "${aberto.titulo}" (${interessados.length})`, '',
            ...interessados.map(i => [i.nome, i.cidade, i.whatsapp, i.email, i.linkedin, i.instagram].filter(Boolean).join(' • ') + (i.mensagem ? `\n${i.mensagem}` : '')),
        ].join('\n');
        try {
            await navigator.clipboard.writeText(texto);
            showToast('Lista copiada!');
        } catch {
            showToast('Não foi possível copiar.', 'error');
        }
    };

    if (aberto) {
        return (
            <BaseModal isOpen={isOpen} onClose={() => setAberto(null)} title="Interessados" titleIcon="🙋" headerGradient="from-purple-600 to-indigo-600" applyPhoneAspectRatio={false}>
                <div className="p-4 space-y-3 bg-gray-50 min-h-full">
                    <button type="button" onClick={() => setAberto(null)} data-dica="Volta para a lista dos seus posts." className="text-sm font-semibold text-purple-600">← Meus posts</button>
                    <div className="bg-white rounded-xl shadow-sm p-3">
                        <p className="text-xs text-gray-500">{TIPOS_POST[aberto.tipo].icone} {TIPOS_POST[aberto.tipo].rotulo}</p>
                        <p className="text-sm font-bold text-gray-900">{aberto.titulo}</p>
                    </div>
                    {interessados === null ? (
                        <p className="text-sm text-gray-500 text-center py-6">Carregando...</p>
                    ) : interessados.length === 0 ? (
                        <div className="bg-white rounded-xl shadow-sm p-6 text-center">
                            <p className="text-4xl">🕐</p>
                            <p className="text-sm font-bold text-gray-900 mt-2">Ninguém ainda</p>
                            <p className="text-xs text-gray-600 mt-1">Quando alguém tocar em "Tenho interesse", aparece aqui.</p>
                        </div>
                    ) : (
                        <>
                            <div className="grid grid-cols-2 gap-2">
                                <button type="button" onClick={copiarLista} data-dica="Copia nomes, contatos e mensagens dos interessados para você colar onde quiser." className="bg-white border border-gray-300 text-gray-800 py-2 rounded-lg text-sm font-semibold">📋 Copiar lista</button>
                                <button type="button" data-dica="Baixa um arquivo de planilha com todos os interessados, para abrir no Excel." onClick={() => baixar(`interessados-${aberto.id}.csv`, interessadosCsv(interessados))} className="bg-white border border-gray-300 text-gray-800 py-2 rounded-lg text-sm font-semibold">⬇️ Baixar planilha</button>
                            </div>
                            <ul className="space-y-2">
                                {interessados.map(i => {
                                    const numero = whatsappNumero(i.whatsapp);
                                    return (
                                        <li key={i.usuario_id} className="bg-white rounded-xl shadow-sm p-3 space-y-1">
                                            <div className="flex items-baseline justify-between gap-2">
                                                <p className="text-sm font-bold text-gray-900 truncate">{i.nome || 'Sem nome'}</p>
                                                <p className="text-[11px] text-gray-500 flex-shrink-0">{quandoFoi(i.quando)}</p>
                                            </div>
                                            {i.cidade && <p className="text-xs text-gray-600">📍 {i.cidade}</p>}
                                            {i.mensagem && <p className="text-sm text-gray-700 whitespace-pre-line">{i.mensagem}</p>}
                                            <LinksDoPerfil linkedin={i.linkedin} instagram={i.instagram} nome={i.nome} />
                                            {(numero || i.email) ? (
                                                <div className="flex gap-2 pt-1">
                                                    {numero && (
                                                        <a data-dica="Abre uma conversa no WhatsApp com esta pessoa, já com uma mensagem pronta." href={`https://wa.me/${numero}?text=${encodeURIComponent(`Olá, ${i.nome.split(' ')[0]}! Vi seu interesse em "${aberto.titulo}" no Mural do Freela.`)}`} target="_blank" rel="noopener noreferrer" className="flex-1 text-center bg-green-600 hover:bg-green-700 text-white py-2 rounded-lg text-sm font-semibold">
                                                            WhatsApp
                                                        </a>
                                                    )}
                                                    {i.email && (
                                                        <a data-dica="Abre o seu e-mail para escrever a esta pessoa." href={`mailto:${i.email}?subject=${encodeURIComponent(aberto.titulo)}`} className="flex-1 text-center bg-gray-100 text-gray-800 py-2 rounded-lg text-sm font-semibold">
                                                            E-mail
                                                        </a>
                                                    )}
                                                </div>
                                            ) : (
                                                <p className="text-[11px] text-gray-500">Não deixou contato: deve ter falado com você pelo WhatsApp ou link do post.</p>
                                            )}
                                        </li>
                                    );
                                })}
                            </ul>
                        </>
                    )}
                </div>
            </BaseModal>
        );
    }

    return (
        <BaseModal isOpen={isOpen} onClose={onClose} title="Meus posts" titleIcon="📋" headerGradient="from-purple-600 to-indigo-600" applyPhoneAspectRatio={false}>
            <div className="p-4 space-y-3 bg-gray-50 min-h-full">
                {!usuario ? (
                    <EntrarNaConta motivo="Entre para publicar no Mural e ver quem se interessou pelos seus posts." />
                ) : (
                    <>
                        <button type="button" onClick={onPublicar} data-dica="Abre o formulário para publicar um novo post no Mural." className="w-full bg-purple-600 hover:bg-purple-700 text-white py-3 rounded-lg font-semibold">
                            ✍️ Publicar no Mural
                        </button>
                        {erro && <div className="bg-red-50 border-2 border-red-300 text-red-800 rounded-lg p-3 text-sm" role="alert">🚫 {erro} <button type="button" onClick={carregar} data-dica="Tenta carregar a lista dos seus posts mais uma vez." className="underline font-semibold">Tentar de novo</button></div>}
                        {posts === null && !erro && <p className="text-sm text-gray-500 text-center py-6">Carregando...</p>}
                        {posts !== null && posts.length === 0 && (
                            <div className="bg-white rounded-xl shadow-sm p-6 text-center">
                                <p className="text-4xl">📝</p>
                                <p className="text-sm font-bold text-gray-900 mt-2">Você ainda não publicou</p>
                                <p className="text-xs text-gray-600 mt-1">Divulgue um freela, vaga, curso ou novidade para quem é da área.</p>
                            </div>
                        )}
                        {(posts || []).map(p => {
                            const quando = quandoPost(p);
                            return (
                                <article key={p.id} className="bg-white rounded-xl shadow-sm p-3 space-y-2">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <span data-dica={`Tipo do post: ${TIPOS_POST[p.tipo].rotulo.toLowerCase()}.`} className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${TIPOS_POST[p.tipo].selo}`}>{TIPOS_POST[p.tipo].icone} {TIPOS_POST[p.tipo].rotulo}</span>
                                        <span data-dica={p.status === 'pendente' ? 'O post só aparece no Mural depois que o administrador aprovar.' : p.status === 'aprovado' ? 'O post foi aprovado e está visível no Mural.' : 'O administrador não aprovou este post. O motivo aparece abaixo.'} className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${STATUS[p.status].classe}`}>{STATUS[p.status].rotulo}</span>
                                    </div>
                                    <h3 className="text-sm font-bold text-gray-900">{p.titulo}</h3>
                                    <p className="text-[11px] text-gray-500">
                                        {areasDoPost(p)}{quando ? ` • ${quando}` : ''}{p.expira_em ? ` • no ar até ${p.expira_em.slice(8, 10)}/${p.expira_em.slice(5, 7)}` : ''}{p.status === 'aprovado' && typeof p.vistas === 'number' ? ` • 👁 ${p.vistas} ${p.vistas === 1 ? 'abertura' : 'aberturas'}` : ''}{p.editado_em ? ' • editado' : ''}
                                    </p>
                                    {p.status === 'pendente' && <p className="text-xs text-amber-800 bg-amber-50 rounded-lg p-2">{p.motivo || 'Aguardando a revisão da administração. Costuma ser rápido.'}</p>}
                                    {p.status === 'rejeitado' && <p className="text-xs text-red-800 bg-red-50 rounded-lg p-2">Motivo: {p.motivo || 'fora das regras do Mural'}. Toque em Editar, corrija e envie de novo.</p>}
                                    <div className="flex gap-2">
                                        {p.status === 'aprovado' && (
                                            <button type="button" onClick={() => abrirInteressados(p)} data-dica="Mostra quem tocou em Tenho interesse neste post, com mensagem e contato." className="flex-1 bg-green-600 hover:bg-green-700 text-white py-2 rounded-lg text-sm font-semibold">
                                                🙋 Interessados ({p.interessados})
                                            </button>
                                        )}
                                        <button type="button" onClick={() => onEditar(p)} data-dica="Abre o post para corrigir texto, data, áreas ou contato, sem perder a lista de interessados." className="flex-1 bg-gray-100 text-gray-800 py-2 rounded-lg text-sm font-semibold">
                                            ✏️ Editar
                                        </button>
                                        <button type="button" onClick={() => remover(p)} onBlur={() => setRemovendo(null)} data-dica={removendo === p.id ? 'Confirma e tira este post do Mural de vez.' : 'Tira este post do Mural. Pede mais um toque para confirmar.'} className={`flex-1 py-2 rounded-lg text-sm font-semibold ${removendo === p.id ? 'bg-red-600 text-white' : 'bg-gray-100 text-gray-800'}`}>
                                            {removendo === p.id ? 'Toque de novo para remover' : 'Remover'}
                                        </button>
                                    </div>
                                </article>
                            );
                        })}
                    </>
                )}
            </div>
        </BaseModal>
    );
};

export default MeusPostsModal;
