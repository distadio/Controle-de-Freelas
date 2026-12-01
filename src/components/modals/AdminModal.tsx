import React, { useCallback, useEffect, useState } from 'react';
import BaseModal from './BaseModal';
import { useConta } from '../../contexts/ContaContext';
import { areaPorId, ehFuncaoNova } from '../../services/perfilService';
import { TIPOS_POST, TipoPost, quandoPost, areasDoPost } from '../../services/muralService';
import {
    PostPendente, DenunciaAdmin, ContaAdmin, ResumoAdmin,
    adminResumo, adminPatrocinio, relatorioDePatrocinio, PatrocinioAdmin, adminPendentes, adminModerar, adminDenuncias, adminResolverDenuncia, adminFuncoes, adminContas, adminMudarPapel,
    removerPost, quandoFoi, mensagemDoErro, ComentarioDenunciado, adminComentarios, adminComentario,
} from '../../services/contaService';

interface AdminModalProps {
    isOpen: boolean;
    onClose: () => void;
    onMudou: () => void; // um post entrou ou saiu do ar
    showToast: (message: string, type?: 'success' | 'error') => void;
}

type Aba = 'pendentes' | 'denuncias' | 'comentarios' | 'funcoes' | 'contas' | 'numeros' | 'patrocinio';

const chip = (ativo: boolean) =>
    `flex-shrink-0 px-3 py-1.5 rounded-full border-2 text-xs font-semibold transition-colors ${ativo ? 'bg-purple-600 border-purple-600 text-white' : 'bg-white border-gray-300 text-gray-700'}`;

const MOTIVOS = ['Fora do setor de eventos', 'Faltam informações (data, contato)', 'Área errada', 'Parece propaganda enganosa', 'Repetido'];

const AdminModal: React.FC<AdminModalProps> = ({ isOpen, onClose, onMudou, showToast }) => {
    const { usuario, atualizar } = useConta();
    const [aba, setAba] = useState<Aba>('pendentes');
    const [pendentes, setPendentes] = useState<PostPendente[] | null>(null);
    const [denuncias, setDenuncias] = useState<DenunciaAdmin[] | null>(null);
    const [comentarios, setComentarios] = useState<ComentarioDenunciado[] | null>(null);
    const [funcoes, setFuncoes] = useState<{ area: string; nome: string; n: number }[] | null>(null);
    const [contas, setContas] = useState<ContaAdmin[] | null>(null);
    const [resumo, setResumo] = useState<ResumoAdmin | null>(null);
    const [patrocinio, setPatrocinio] = useState<PatrocinioAdmin[] | null>(null);
    const [copiado, setCopiado] = useState<string | null>(null);
    const [busca, setBusca] = useState('');
    const [rejeitando, setRejeitando] = useState<string | null>(null);
    const [motivo, setMotivo] = useState('');
    const [erro, setErro] = useState<string | null>(null);

    const carregar = useCallback(async (qual: Aba, q = '') => {
        setErro(null);
        try {
            if (qual === 'pendentes') setPendentes(await adminPendentes());
            if (qual === 'denuncias') setDenuncias(await adminDenuncias());
            if (qual === 'comentarios') setComentarios(await adminComentarios());
            if (qual === 'funcoes') setFuncoes(await adminFuncoes());
            if (qual === 'contas') setContas(await adminContas(q));
            if (qual === 'numeros') setResumo(await adminResumo());
            if (qual === 'patrocinio') setPatrocinio(await adminPatrocinio());
        } catch (e) {
            setErro(mensagemDoErro(e, 'Não foi possível carregar.'));
        }
    }, []);

    useEffect(() => { if (isOpen && usuario?.admin) carregar(aba); }, [isOpen, usuario, aba, carregar]);

    const feito = (texto: string) => {
        showToast(texto);
        atualizar();
        onMudou();
    };

    const moderar = async (id: string, acao: 'aprovar' | 'rejeitar', porQue?: string) => {
        try {
            await adminModerar(id, acao, porQue);
            setPendentes(prev => (prev || []).filter(p => p.id !== id));
            setDenuncias(prev => (prev || []).filter(d => d.post_id !== id));
            setRejeitando(null);
            setMotivo('');
            feito(acao === 'aprovar' ? 'Post aprovado: está no ar.' : 'Post não aprovado. O autor vê o motivo.');
        } catch (e) {
            showToast(mensagemDoErro(e), 'error');
        }
    };

    const manter = async (postId: string) => {
        try {
            await adminResolverDenuncia(postId);
            setDenuncias(prev => (prev || []).filter(d => d.post_id !== postId));
            feito('Denúncias arquivadas. O post continua no ar.');
        } catch (e) {
            showToast(mensagemDoErro(e), 'error');
        }
    };

    const apagar = async (postId: string) => {
        try {
            await removerPost(postId);
            setDenuncias(prev => (prev || []).filter(d => d.post_id !== postId));
            feito('Post apagado.');
        } catch (e) {
            showToast(mensagemDoErro(e), 'error');
        }
    };

    const mudarPapel = async (c: ContaAdmin, papel: 'usuario' | 'verificado' | 'bloqueado') => {
        try {
            await adminMudarPapel(c.id, papel);
            setContas(prev => (prev || []).map(x => (x.id === c.id ? { ...x, papel } : x)));
            feito(papel === 'verificado' ? `${c.nome} agora é parceiro verificado: publica sem revisão.` : papel === 'bloqueado' ? `${c.nome} foi bloqueado.` : `${c.nome} voltou a ser conta comum.`);
        } catch (e) {
            showToast(mensagemDoErro(e), 'error');
        }
    };

    const copiarFuncoes = async (lista: { area: string; nome: string; n: number }[]) => {
        const texto = lista.map(f => `${areaPorId(f.area)?.nome || f.area}\t${f.nome}\t${f.n}`).join('\n');
        try {
            await navigator.clipboard.writeText(`Área\tFunção\tPessoas\n${texto}`);
            showToast('Relatório copiado!');
        } catch {
            showToast('Não foi possível copiar.', 'error');
        }
    };

    if (!usuario?.admin) return null;

    const novas = (funcoes || []).filter(f => { const a = areaPorId(f.area); return !!a && ehFuncaoNova(a, f.nome); });

    return (
        <BaseModal isOpen={isOpen} onClose={onClose} title="Administração" titleIcon="🛡️" headerGradient="from-slate-700 to-indigo-700" maxWidth="sm:max-w-xl" applyPhoneAspectRatio={false}>
            <div className="p-4 space-y-3 bg-gray-50 min-h-full">
                <div className="flex gap-2 overflow-x-auto pb-1">
                    <button type="button" onClick={() => setAba('pendentes')} data-dica="Posts novos esperando você aprovar ou recusar." className={chip(aba === 'pendentes')}>Em revisão{pendentes ? ` (${pendentes.length})` : ''}</button>
                    <button type="button" onClick={() => setAba('denuncias')} data-dica="Posts que os usuários denunciaram e precisam da sua decisão." className={chip(aba === 'denuncias')}>Denúncias{denuncias ? ` (${denuncias.length})` : ''}</button>
                    <button type="button" onClick={() => setAba('comentarios')} data-dica="Comentários que os usuários denunciaram. Com três denúncias o comentário some até você decidir." className={chip(aba === 'comentarios')}>Comentários{comentarios ? ` (${comentarios.length})` : ''}</button>
                    <button type="button" onClick={() => setAba('contas')} data-dica="Busca contas para verificar um parceiro ou bloquear alguém." className={chip(aba === 'contas')}>Contas</button>
                    <button type="button" onClick={() => setAba('funcoes')} data-dica="Funções que as pessoas escreveram no perfil e que ainda não estão na lista do app." className={chip(aba === 'funcoes')}>Funções novas</button>
                    <button type="button" onClick={() => setAba('numeros')} data-dica="Mostra os números gerais do Mural: contas, posts, interesses e contatos." className={chip(aba === 'numeros')}>Números</button>
                    <button type="button" onClick={() => setAba('patrocinio')} data-dica="Quantas vezes cada patrocinador apareceu na tela de abertura e quantas vezes foi tocado." className={chip(aba === 'patrocinio')}>Patrocínio</button>
                </div>

                {erro && <div className="bg-red-50 border-2 border-red-300 text-red-800 rounded-lg p-3 text-sm" role="alert">🚫 {erro}</div>}

                {aba === 'pendentes' && (
                    pendentes === null ? <p className="text-sm text-gray-500 text-center py-6">Carregando...</p>
                        : pendentes.length === 0 ? (
                            <div className="bg-white rounded-xl shadow-sm p-6 text-center">
                                <p className="text-4xl">✅</p>
                                <p className="text-sm font-bold text-gray-900 mt-2">Nada esperando revisão</p>
                            </div>
                        ) : pendentes.map(p => {
                            const quando = quandoPost(p);
                            return (
                                <article key={p.id} className="bg-white rounded-xl shadow-sm p-3 space-y-2">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <span data-dica={`Tipo do post: ${TIPOS_POST[p.tipo].rotulo.toLowerCase()}.`} className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${TIPOS_POST[p.tipo].selo}`}>{TIPOS_POST[p.tipo].icone} {TIPOS_POST[p.tipo].rotulo}</span>
                                        <span data-dica="Quando o autor enviou o post para revisão." className="text-[11px] text-gray-500">{quandoFoi(p.criado_em)}</span>
                                    </div>
                                    <h3 className="text-sm font-bold text-gray-900">{p.titulo}</h3>
                                    <p data-dica="Nome que o autor pôs no post e a conta de quem o enviou." className="text-xs text-gray-600">Por {p.autor.nome} • conta: {p.autor_conta} ({p.autor_email})</p>
                                    <p className="text-sm text-gray-700 whitespace-pre-line">{p.texto}</p>
                                    <ul className="text-xs text-gray-700 space-y-0.5">
                                        <li>🎯 {areasDoPost(p)}{p.regiao ? ` • ${p.regiao}` : ''}</li>
                                        {quando && <li>📅 {quando}</li>}
                                        {p.local && <li>📍 {p.local}</li>}
                                        {p.valor && <li>💰 {p.valor}</li>}
                                        {p.contato?.whatsapp && <li>📱 {p.contato.whatsapp}</li>}
                                        {p.contato?.email && <li>✉️ {p.contato.email}</li>}
                                        {p.link && <li className="break-all">🔗 <a href={p.link} target="_blank" rel="noopener noreferrer" data-dica="Abre o link do post em outra página, para você conferir." className="text-blue-600 underline">{p.link}</a></li>}
                                        {p.instagram && <li className="break-all">📷 <a href={p.instagram} target="_blank" rel="noopener noreferrer" data-dica="Abre o post do Instagram em outra página, para você conferir." className="text-blue-600 underline">{p.instagram}</a></li>}
                                    </ul>
                                    {p.motivo && <p data-dica="Observação registrada sobre este post." className="text-xs text-amber-800 bg-amber-50 rounded-lg p-2">{p.motivo}</p>}
                                    {rejeitando === p.id ? (
                                        <div className="bg-red-50 border-2 border-red-200 rounded-lg p-3 space-y-2">
                                            <div className="flex flex-wrap gap-1.5">
                                                {MOTIVOS.map(m => <button key={m} type="button" onClick={() => setMotivo(m)} data-dica={`Usa este motivo para recusar o post. O autor vai ler: ${m.toLowerCase()}.`} className={chip(motivo === m)}>{m}</button>)}
                                            </div>
                                            <input value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={200} aria-label="Motivo" data-dica="Escreva por que o post não foi aprovado. O autor vê esta mensagem." placeholder="Motivo (o autor vai ver)" className="w-full p-2 border border-red-300 rounded-lg text-sm" />
                                            <div className="grid grid-cols-2 gap-2">
                                                <button type="button" onClick={() => moderar(p.id, 'rejeitar', motivo)} data-dica="Recusa o post. Ele não vai ao Mural e o autor vê o motivo." className="bg-red-600 hover:bg-red-700 text-white py-2 rounded-lg text-sm font-semibold">Não aprovar</button>
                                                <button type="button" onClick={() => setRejeitando(null)} data-dica="Fecha o motivo sem recusar o post." className="bg-white border border-gray-300 text-gray-700 py-2 rounded-lg text-sm font-semibold">Voltar</button>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="grid grid-cols-2 gap-2">
                                            <button type="button" onClick={() => moderar(p.id, 'aprovar')} data-dica="Aprova o post. Ele entra no ar no Mural na hora." className="bg-green-600 hover:bg-green-700 text-white py-2 rounded-lg text-sm font-semibold">Aprovar</button>
                                            <button type="button" onClick={() => { setRejeitando(p.id); setMotivo(''); }} data-dica="Abre a escolha do motivo para recusar o post." className="bg-gray-100 text-gray-800 py-2 rounded-lg text-sm font-semibold">Não aprovar</button>
                                        </div>
                                    )}
                                </article>
                            );
                        })
                )}

                {aba === 'denuncias' && (
                    denuncias === null ? <p className="text-sm text-gray-500 text-center py-6">Carregando...</p>
                        : denuncias.length === 0 ? (
                            <div className="bg-white rounded-xl shadow-sm p-6 text-center">
                                <p className="text-4xl">🕊️</p>
                                <p className="text-sm font-bold text-gray-900 mt-2">Nenhuma denúncia aberta</p>
                            </div>
                        ) : denuncias.map(d => (
                            <article key={d.post_id} className="bg-white rounded-xl shadow-sm p-3 space-y-2">
                                <p data-dica="Tipo do post, quem publicou e se ele ainda está visível no Mural." className="text-[11px] text-gray-500">{TIPOS_POST[d.tipo as TipoPost]?.rotulo || d.tipo} • por {d.autor} • {d.status === 'aprovado' ? 'no ar' : 'fora do ar'}</p>
                                <h3 className="text-sm font-bold text-gray-900">{d.titulo}</h3>
                                <p className="text-sm text-gray-700 whitespace-pre-line line-clamp-4">{d.texto}</p>
                                <ul data-dica="Quem denunciou este post e o motivo que escreveu." className="bg-red-50 rounded-lg p-2 space-y-1">
                                    {d.denuncias.map((x, i) => (
                                        <li key={i} className="text-xs text-red-900">🚩 <strong>{x.quem}</strong>: {x.motivo || 'sem motivo escrito'}</li>
                                    ))}
                                </ul>
                                <div className="grid grid-cols-2 gap-2">
                                    <button type="button" onClick={() => (d.status === 'aprovado' ? manter(d.post_id) : moderar(d.post_id, 'aprovar'))} data-dica={d.status === 'aprovado' ? 'Arquiva as denúncias e deixa o post no ar.' : 'Aprova o post de novo e arquiva as denúncias.'} className="bg-gray-100 text-gray-800 py-2 rounded-lg text-sm font-semibold">
                                        {d.status === 'aprovado' ? 'Manter no ar' : 'Devolver ao ar'}
                                    </button>
                                    <button type="button" onClick={() => apagar(d.post_id)} data-dica="Apaga o post de vez do Mural e fecha as denúncias." className="bg-red-600 hover:bg-red-700 text-white py-2 rounded-lg text-sm font-semibold">Apagar post</button>
                                </div>
                            </article>
                        ))
                )}

                {aba === 'comentarios' && (
                    comentarios === null ? <p className="text-sm text-gray-500 text-center py-6">Carregando...</p>
                        : comentarios.length === 0 ? (
                            <div className="bg-white rounded-xl shadow-sm p-6 text-center">
                                <p className="text-4xl">💬</p>
                                <p className="text-sm font-bold text-gray-900 mt-2">Nenhum comentário denunciado</p>
                            </div>
                        ) : comentarios.map(c => (
                            <article key={c.id} className="bg-white rounded-xl shadow-sm p-3 space-y-2">
                                <p className="text-[11px] text-gray-500">No post "{c.post}" • por {c.autor} ({c.autor_email}) • {quandoFoi(c.quando)}</p>
                                <p className="text-sm text-gray-800 whitespace-pre-line">{c.texto}</p>
                                <p className="text-xs font-semibold text-red-700">🚩 {c.denuncias} denúncia{c.denuncias > 1 ? 's' : ''} • {c.oculto ? 'escondido' : 'ainda visível'}</p>
                                <div className="grid grid-cols-2 gap-2">
                                    <button type="button" onClick={async () => { try { await adminComentario(c.id, 'liberar'); carregar('comentarios'); showToast('Comentário liberado.'); } catch (e) { showToast(mensagemDoErro(e), 'error'); } }} data-dica="Zera as denúncias e deixa o comentário visível." className="bg-gray-100 text-gray-800 py-2 rounded-lg text-sm font-semibold">Manter</button>
                                    <button type="button" onClick={async () => { try { await adminComentario(c.id, 'apagar'); carregar('comentarios'); showToast('Comentário apagado.'); } catch (e) { showToast(mensagemDoErro(e), 'error'); } }} data-dica="Apaga o comentário de vez." className="bg-red-600 hover:bg-red-700 text-white py-2 rounded-lg text-sm font-semibold">Apagar</button>
                                </div>
                            </article>
                        ))
                )}

                {aba === 'contas' && (
                    <>
                        <form onSubmit={(e) => { e.preventDefault(); carregar('contas', busca); }} className="flex gap-2">
                            <input value={busca} onChange={(e) => setBusca(e.target.value)} maxLength={60} type="search" aria-label="Buscar conta" data-dica="Digite parte do nome ou do e-mail da conta que você procura." placeholder="Nome ou e-mail" className="flex-1 min-w-0 p-3 border border-gray-300 rounded-lg" />
                            <button type="submit" data-dica="Procura contas com o nome ou e-mail digitado ao lado." className="bg-purple-600 text-white font-semibold px-4 rounded-lg">Buscar</button>
                        </form>
                        {contas === null ? <p className="text-sm text-gray-500 text-center py-6">Carregando...</p> : (
                            <ul className="space-y-2">
                                {contas.map(c => (
                                    <li key={c.id} className="bg-white rounded-xl shadow-sm p-3 space-y-2">
                                        <div>
                                            <p data-dica="Nome da conta. O ✓ é parceiro verificado, o escudo é administrador e o 🚫 é bloqueado." className="text-sm font-bold text-gray-900">{c.nome || 'Sem nome'}{c.papel === 'verificado' ? ' ✓' : ''}{c.papel === 'admin' ? ' 🛡️' : ''}{c.papel === 'bloqueado' ? ' 🚫' : ''}</p>
                                            <p className="text-xs text-gray-600 break-all">{c.email}</p>
                                            <p className="text-[11px] text-gray-500">
                                                {c.tipos.includes('parceiro') ? 'Parceiro' : c.tipos.length ? 'Freela' : 'Sem perfil'}{c.cidade ? ` • ${c.cidade}` : ''} • {c.posts} {c.posts === 1 ? 'post' : 'posts'} • visto em {quandoFoi(c.visto_em)}
                                            </p>
                                        </div>
                                        {c.papel !== 'admin' && (
                                            <div className="flex gap-2">
                                                {c.papel !== 'verificado' && c.papel !== 'bloqueado' && <button type="button" onClick={() => mudarPapel(c, 'verificado')} data-dica="Marca como parceiro verificado. Os posts dele vão ao ar sem revisão." className="flex-1 bg-green-100 text-green-800 py-2 rounded-lg text-xs font-semibold">Verificar parceiro</button>}
                                                {c.papel === 'verificado' && <button type="button" onClick={() => mudarPapel(c, 'usuario')} data-dica="Volta esta conta ao normal. Os posts dela voltam a passar por revisão." className="flex-1 bg-gray-100 text-gray-800 py-2 rounded-lg text-xs font-semibold">Tirar verificação</button>}
                                                {c.papel !== 'bloqueado'
                                                    ? <button type="button" onClick={() => mudarPapel(c, 'bloqueado')} data-dica="Impede esta conta de publicar e de usar a Rede de contatos." className="flex-1 bg-red-100 text-red-800 py-2 rounded-lg text-xs font-semibold">Bloquear</button>
                                                    : <button type="button" onClick={() => mudarPapel(c, 'usuario')} data-dica="Libera esta conta para usar o Mural de novo." className="flex-1 bg-gray-100 text-gray-800 py-2 rounded-lg text-xs font-semibold">Desbloquear</button>}
                                            </div>
                                        )}
                                    </li>
                                ))}
                                {contas.length === 0 && <p className="text-sm text-gray-500 text-center py-4">Nenhuma conta encontrada.</p>}
                            </ul>
                        )}
                    </>
                )}

                {aba === 'funcoes' && (
                    funcoes === null ? <p className="text-sm text-gray-500 text-center py-6">Carregando...</p> : (
                        <>
                            <div data-dica="Explica esta lista: funções escritas à mão pelas pessoas, candidatas a entrar na lista oficial." className="bg-white rounded-xl shadow-sm p-3 text-xs text-gray-700">
                                Funções que as pessoas escreveram no perfil e ainda não estão na lista do app. As mais usadas são candidatas a entrar na lista oficial.
                            </div>
                            {novas.length === 0 ? <p className="text-sm text-gray-500 text-center py-4">Nenhuma função nova por enquanto.</p> : (
                                <>
                                    <button type="button" onClick={() => copiarFuncoes(novas)} data-dica="Copia a lista de funções novas e quantas pessoas usam cada uma." className="w-full bg-white border border-gray-300 text-gray-800 py-2 rounded-lg text-sm font-semibold">📋 Copiar relatório</button>
                                    <ul className="bg-white rounded-xl shadow-sm divide-y divide-gray-100">
                                        {novas.map(f => (
                                            <li key={`${f.area}|${f.nome}`} className="p-3 flex items-center gap-3">
                                                <span className="text-lg">{areaPorId(f.area)?.icone}</span>
                                                <span className="flex-1 min-w-0">
                                                    <span className="block text-sm font-semibold text-gray-900">{f.nome}</span>
                                                    <span className="block text-[11px] text-gray-500">{areaPorId(f.area)?.nome}</span>
                                                </span>
                                                <span data-dica="Quantas pessoas escreveram esta função no perfil." className="text-sm font-bold text-purple-700">{f.n}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </>
                            )}
                        </>
                    )
                )}

                {aba === 'patrocinio' && (
                    patrocinio === null ? <p className="text-sm text-gray-500 text-center py-6">Carregando...</p> : patrocinio.length === 0 ? (
                        <p className="text-sm text-gray-500 text-center py-6">Nenhum patrocinador publicado ainda. O guia está em docs/PATROCINIO.md.</p>
                    ) : (
                        <div className="space-y-2">
                            <p className="text-xs text-gray-600" data-dica="Exibição: a marca apareceu numa abertura do app. Toque: alguém abriu o link dela. Não guardamos quem foi.">
                                Exibições e toques de cada marca na tela de abertura.
                            </p>
                            {patrocinio.map(p => (
                                <div key={p.id} className="bg-white rounded-xl shadow-sm p-3 space-y-2">
                                    <div className="flex items-center justify-between gap-2">
                                        <p className="text-sm font-bold text-gray-900 truncate">{p.nome}</p>
                                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${p.no_ar ? 'bg-green-100 text-green-800' : 'bg-gray-200 text-gray-700'}`} data-dica={p.no_ar ? 'Esta marca está no arquivo de patrocinadores publicado.' : 'Esta marca saiu do arquivo de patrocinadores. Os números ficam guardados.'}>
                                            {p.no_ar ? 'Publicado' : 'Fora do ar'}
                                        </span>
                                    </div>
                                    <div className="grid grid-cols-4 gap-1.5 text-center">
                                        {([['Hoje', p.hoje], ['7 dias', p.d7], ['30 dias', p.d30], ['Total', p.total]] as [string, [number, number]][]).map(([rotulo, [v, c]]) => (
                                            <div key={rotulo} className="bg-gray-50 rounded-lg py-1.5" data-dica={`${rotulo}: ${v} exibições e ${c} toques.`}>
                                                <p className="text-sm font-bold text-gray-900">{v}</p>
                                                <p className="text-[10px] text-gray-600">{c} toque{c !== 1 ? 's' : ''}</p>
                                                <p className="text-[10px] text-gray-500">{rotulo}</p>
                                            </div>
                                        ))}
                                    </div>
                                    <button
                                        type="button"
                                        onClick={async () => { try { await navigator.clipboard.writeText(relatorioDePatrocinio(p)); setCopiado(p.id); } catch { setCopiado(null); } }}
                                        className="w-full text-xs font-semibold text-purple-700 border border-purple-300 rounded-lg py-2"
                                        data-dica="Copia um resumo destes números para você mandar ao patrocinador."
                                    >
                                        {copiado === p.id ? 'Copiado' : 'Copiar relatório'}
                                    </button>
                                </div>
                            ))}
                        </div>
                    )
                )}

                {aba === 'numeros' && (
                    resumo === null ? <p className="text-sm text-gray-500 text-center py-6">Carregando...</p> : (
                        <div className="grid grid-cols-2 gap-2">
                            {([
                                ['Contas', resumo.usuarios], ['Ativas em 7 dias', resumo.ativos_7d],
                                ['Na Rede de contatos', resumo.na_rede], ['Parceiros', resumo.parceiros],
                                ['Posts no ar', resumo.posts_no_ar], ['Em revisão', resumo.pendentes],
                                ['Interesses registrados', resumo.interesses], ['Contatos feitos', resumo.contatos],
                            ] as [string, number][]).map(([rotulo, n]) => (
                                <div key={rotulo} data-dica={({
                                    'Contas': 'Total de pessoas que já criaram conta no Mural.',
                                    'Ativas em 7 dias': 'Contas que usaram o app nos últimos 7 dias.',
                                    'Na Rede de contatos': 'Contas que aceitaram aparecer na Rede de contatos.',
                                    'Parceiros': 'Contas de empresas, escolas ou patrocinadores.',
                                    'Posts no ar': 'Posts aprovados que estão visíveis no Mural agora.',
                                    'Em revisão': 'Posts esperando o administrador aprovar ou recusar.',
                                    'Interesses registrados': 'Quantas vezes alguém tocou em Tenho interesse em posts publicados.',
                                    'Contatos feitos': 'Pares de pessoas que aceitaram trocar contato.',
                                } as Record<string, string>)[rotulo]} className="bg-white rounded-xl shadow-sm p-3">
                                    <p className="text-2xl font-bold text-gray-900">{n}</p>
                                    <p className="text-xs text-gray-600">{rotulo}</p>
                                </div>
                            ))}
                        </div>
                    )
                )}
            </div>
        </BaseModal>
    );
};

export default AdminModal;
