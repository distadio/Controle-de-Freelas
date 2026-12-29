import React, { useCallback, useEffect, useState } from 'react';
import { Comentario, EVENTO_BLOQUEIO_MUDOU, apagarComentario, comentar, comentariosDoPost, denunciarComentario, mensagemDoErro, quandoFoi } from '../services/contaService';
import { PainelBloquear } from './PainelPessoa';

interface ComentariosDoPostProps {
    postId: string;
    usuarioId: number | null; // conta conectada (null = visitante: lê, mas não comenta)
    onEntrar: () => void;
    onMudouTotal: (n: number) => void;
    showToast: (message: string, type?: 'success' | 'error', duration?: number) => void;
}

// Comentários de um post do Mural. Qualquer pessoa lê; comentar pede a conta.
// Quem escreveu, o dono do post e a administração podem apagar; três denúncias escondem o comentário.
const ComentariosDoPost: React.FC<ComentariosDoPostProps> = ({ postId, usuarioId, onEntrar, onMudouTotal, showToast }) => {
    const [lista, setLista] = useState<Comentario[] | null>(null);
    const [erro, setErro] = useState<string | null>(null);
    const [texto, setTexto] = useState('');
    const [enviando, setEnviando] = useState(false);
    const [denunciados, setDenunciados] = useState<number[]>([]);
    const [bloqueando, setBloqueando] = useState<number | null>(null); // comentário com a confirmação de bloqueio aberta

    const carregar = useCallback(async () => {
        setErro(null);
        try {
            const l = await comentariosDoPost(postId);
            setLista(l);
            onMudouTotal(l.length);
        } catch (e) {
            setErro(mensagemDoErro(e, 'Não foi possível carregar os comentários.'));
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [postId]);

    useEffect(() => { carregar(); }, [carregar]);
    useEffect(() => {
        window.addEventListener(EVENTO_BLOQUEIO_MUDOU, carregar);
        return () => window.removeEventListener(EVENTO_BLOQUEIO_MUDOU, carregar);
    }, [carregar]);

    const enviar = async () => {
        const t = texto.trim();
        if (t.length < 2 || enviando) return;
        setEnviando(true);
        try {
            await comentar(postId, t);
            setTexto('');
            await carregar();
        } catch (e) {
            showToast(mensagemDoErro(e, 'Não foi possível comentar.'), 'error');
        } finally {
            setEnviando(false);
        }
    };

    const apagar = async (c: Comentario) => {
        try {
            await apagarComentario(c.id);
            await carregar();
        } catch (e) {
            showToast(mensagemDoErro(e), 'error');
        }
    };

    const denunciar = async (c: Comentario) => {
        try {
            await denunciarComentario(c.id);
            setDenunciados(d => [...d, c.id]);
            showToast('Denúncia enviada. Obrigado por avisar.');
        } catch (e) {
            showToast(mensagemDoErro(e), 'error');
        }
    };

    return (
        <div className="bg-gray-50 border border-gray-200 rounded-lg p-3 space-y-2">
            {erro && <p className="text-xs text-red-700">{erro} <button type="button" onClick={carregar} data-dica="Tenta carregar os comentários de novo." className="underline font-semibold">Tentar de novo</button></p>}
            {lista === null && !erro && <p className="text-xs text-gray-500">Carregando...</p>}
            {lista !== null && lista.length === 0 && <p className="text-xs text-gray-500">Ninguém comentou ainda. Tire uma dúvida ou conte sua experiência.</p>}
            {(lista || []).map(c => (
                <div key={c.id} className="bg-white rounded-lg p-2">
                    <p className="text-xs text-gray-500">
                        <span className="font-bold text-gray-800">{c.nome || 'Sem nome'}{c.verificado ? ' ✓' : ''}</span>
                        {c.autor_do_post && <span data-dica="Quem publicou este post." className="ml-1.5 text-[10px] font-bold bg-purple-100 text-purple-800 px-1.5 py-0.5 rounded-full">autor</span>}
                        <span className="ml-1.5">{quandoFoi(c.quando)}</span>
                    </p>
                    <p className="text-sm text-gray-800 whitespace-pre-line break-words">{c.texto}</p>
                    <p className="text-[11px] text-gray-400 text-right space-x-3">
                        {c.pode_apagar && <button type="button" onClick={() => apagar(c)} data-dica="Apaga este comentário." className="underline">Apagar</button>}
                        {usuarioId && !c.meu && (denunciados.includes(c.id)
                            ? <span>denunciado</span>
                            : <button type="button" onClick={() => denunciar(c)} data-dica="Avisa a administração de que este comentário tem algum problema." className="underline">Denunciar</button>)}
                        {usuarioId && !c.meu && !!c.autor_id && bloqueando !== c.id && (
                            <button type="button" onClick={() => setBloqueando(c.id)} data-dica="Abre a confirmação para bloquear quem escreveu: vocês deixam de se ver no app." className="underline">Bloquear</button>
                        )}
                    </p>
                    {bloqueando === c.id && !!c.autor_id && (
                        <div className="mt-2"><PainelBloquear pessoa={{ id: c.autor_id, nome: c.nome }} onFechar={() => setBloqueando(null)} showToast={showToast} /></div>
                    )}
                </div>
            ))}
            {usuarioId ? (
                <div className="flex items-end gap-2">
                    <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={2} maxLength={500} aria-label="Escrever comentário" data-dica="Escreva uma dúvida ou um comentário sobre este post. Todos que veem o post podem ler." placeholder="Escreva um comentário..." className="flex-1 min-w-0 p-2 border border-gray-300 rounded-lg text-sm" />
                    <button type="button" onClick={enviar} disabled={enviando || texto.trim().length < 2} data-dica="Publica o seu comentário neste post." className="flex-shrink-0 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white px-3 py-2 rounded-lg text-sm font-semibold">{enviando ? '...' : 'Enviar'}</button>
                </div>
            ) : (
                <button type="button" onClick={onEntrar} data-dica="Entre na sua conta para poder comentar." className="w-full bg-white border border-gray-300 text-gray-800 py-2 rounded-lg text-sm font-semibold">Entrar para comentar</button>
            )}
            <p className="text-[10px] text-gray-400">Comentários são públicos para quem vê o post. Respeite as regras do Mural.</p>
        </div>
    );
};

export default ComentariosDoPost;
