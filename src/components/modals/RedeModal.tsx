import React, { useCallback, useEffect, useRef, useState } from 'react';
import BaseModal from './BaseModal';
import EntrarNaConta from '../EntrarNaConta';
import { useConta } from '../../contexts/ContaContext';
import { Perfil, AREAS, UFS, areaPorId, lugarDe } from '../../services/perfilService';
import { whatsappNumero } from '../../services/subService';
import LinksDoPerfil from '../LinksDoPerfil';
import SeloDrt from '../SeloDrt';
import {
    Membro, Contatos, ItemContato, PessoaBloqueada, EVENTO_BLOQUEIO_MUDOU, buscarBloqueados, desbloquearPessoa, quandoFoi, buscarMembros, buscarContatos, pedirContato, responderContato, removerContato, mensagemDoErro,
} from '../../services/contaService';

interface RedeModalProps {
    isOpen: boolean;
    onClose: () => void;
    perfil: Perfil | null;
    onAbrirPerfil: () => void;
    onConvidar?: (membro: { id: number; nome: string }) => void; // convidar um contato para um trabalho
    onVerPerfil?: (usuarioId: number) => void;
    buscaInicial?: string; // nome já digitado na busca (vindo da ficha do contratante)
    showToast: (message: string, type?: 'success' | 'error') => void;
}

type Aba = 'buscar' | 'pedidos' | 'contatos' | 'bloqueados';

const chip = (ativo: boolean) =>
    `flex-shrink-0 px-3 py-1.5 rounded-full border-2 text-xs font-semibold transition-colors ${ativo ? 'bg-purple-600 border-purple-600 text-white' : 'bg-white border-gray-300 text-gray-700'}`;
const selectClass = 'flex-1 min-w-0 p-2.5 border border-gray-300 rounded-lg text-sm bg-white';

const Avatar: React.FC<{ m: Membro }> = ({ m }) => (m.foto
    ? <img src={m.foto} alt="" className="w-11 h-11 rounded-full flex-shrink-0" referrerPolicy="no-referrer" loading="lazy" />
    : <span className="w-11 h-11 rounded-full bg-purple-100 flex items-center justify-center text-xl flex-shrink-0">{m.tipos.includes('parceiro') && !m.tipos.includes('freela') ? '🏢' : '👤'}</span>);

const CartaoMembro: React.FC<{ m: Membro; children?: React.ReactNode; onVerPerfil?: (id: number) => void }> = ({ m, children, onVerPerfil }) => {
    const funcoes = m.areas.flatMap(a => m.funcoes[a] || []).slice(0, 4);
    const areas = m.areas.map(a => areaPorId(a)).filter(Boolean).map(a => `${a!.icone} ${a!.nome}`);
    return (
        <li className="bg-white rounded-xl shadow-sm p-3 space-y-2">
            <div className="flex gap-3">
                <Avatar m={m} />
                <div className="flex-1 min-w-0">
                    <p data-dica={m.verificado ? 'O ✓ indica que o administrador confirmou esta pessoa ou empresa.' : 'Nome com que esta pessoa aparece na Rede.'} className="text-sm font-bold text-gray-900 truncate">{m.nome}{m.verificado ? ' ✓' : ''}</p>
                    <p data-dica="Se é freela, parceiro (empresa, escola ou patrocinador) ou os dois, e a cidade." className="text-xs text-gray-600">
                        {m.tipos.includes('parceiro') ? (m.tipos.includes('freela') ? 'Freela e parceiro' : 'Parceiro') : 'Freela'}
                        {lugarDe(m) ? ` • ${lugarDe(m)}` : ''}
                    </p>
                    {m.drt && <p className="mt-0.5"><SeloDrt drt={m.drt} /></p>}
                    {m.reputacao && <p data-dica="Média das notas que esta pessoa recebeu em trabalhos combinados pelo app, e quantas avaliações foram." className="text-xs font-semibold text-amber-600">★ {m.reputacao.media.toFixed(1).replace('.', ',')} <span className="font-normal text-gray-500">({m.reputacao.n} avaliaç{m.reputacao.n > 1 ? 'ões' : 'ão'})</span></p>}
                    {funcoes.length > 0 && <p data-dica="Funções que esta pessoa diz exercer no setor." className="text-xs text-gray-800 mt-0.5">{funcoes.join(' · ')}</p>}
                    <p data-dica="Áreas de trabalho em que esta pessoa atua." className="text-[11px] text-gray-500 mt-0.5">{areas.join('  ')}</p>
                </div>
            </div>
            {m.sobre && <p className="text-sm text-gray-700 whitespace-pre-line">{m.sobre}</p>}
            <LinksDoPerfil linkedin={m.linkedin} instagram={m.instagram} nome={m.nome} />
            {onVerPerfil && <button type="button" onClick={() => onVerPerfil(m.id)} data-dica="Abre a página de perfil desta pessoa: áreas, funções, avaliações e histórico pelo app." className="w-full bg-white border border-gray-300 text-gray-800 py-2 rounded-lg text-sm font-semibold">👤 Ver perfil completo</button>}
            {children}
        </li>
    );
};

const RedeModal: React.FC<RedeModalProps> = ({ isOpen, onClose, perfil, onAbrirPerfil, showToast, buscaInicial, onConvidar, onVerPerfil }) => {
    const { usuario, avisos, atualizar } = useConta();
    const [aba, setAba] = useState<Aba>('buscar');
    const [q, setQ] = useState(buscaInicial || '');
    const [area, setArea] = useState('');
    const [tipo, setTipo] = useState('');
    const [uf, setUf] = useState('');
    const [soDrt, setSoDrt] = useState(false);
    const [membros, setMembros] = useState<Membro[] | null>(null);
    const [total, setTotal] = useState(0);
    const [contatos, setContatos] = useState<Contatos | null>(null);
    const [bloqueados, setBloqueados] = useState<PessoaBloqueada[] | null>(null);
    const [erro, setErro] = useState<string | null>(null);
    const [pedindo, setPedindo] = useState<number | null>(null);
    const [mensagem, setMensagem] = useState('');
    const [desfazendo, setDesfazendo] = useState<number | null>(null);
    const pedido = useRef(0);

    const buscar = useCallback(async () => {
        const meu = ++pedido.current;
        setErro(null);
        try {
            const r = await buscarMembros({ q: q.trim(), area, tipo, uf, drt: soDrt ? '1' : '' });
            if (meu !== pedido.current) return; // chegou uma busca mais nova
            setMembros(r.membros);
            setTotal(r.total);
        } catch (e) {
            if (meu === pedido.current) setErro(mensagemDoErro(e, 'Não foi possível buscar.'));
        }
    }, [q, area, tipo, uf, soDrt]);

    const carregarContatos = useCallback(async () => {
        try {
            setContatos(await buscarContatos());
        } catch (e) {
            setErro(mensagemDoErro(e, 'Não foi possível carregar seus contatos.'));
        }
    }, []);

    const carregarBloqueados = useCallback(async () => {
        try {
            setBloqueados(await buscarBloqueados());
        } catch (e) {
            setErro(mensagemDoErro(e, 'Não foi possível carregar os bloqueados.'));
        }
    }, []);

    // Busca enquanto digita, com uma pequena espera
    useEffect(() => {
        if (!isOpen || !usuario) return;
        const t = setTimeout(buscar, 350);
        return () => clearTimeout(t);
    }, [isOpen, usuario, buscar]);

    useEffect(() => { if (isOpen && usuario) { carregarContatos(); carregarBloqueados(); } }, [isOpen, usuario, carregarContatos, carregarBloqueados]);

    // Bloqueou ou desbloqueou alguém (aqui ou na página de perfil, por cima): atualiza as listas
    useEffect(() => {
        if (!isOpen || !usuario) return;
        const recarregar = () => { buscar(); carregarContatos(); carregarBloqueados(); };
        window.addEventListener(EVENTO_BLOQUEIO_MUDOU, recarregar);
        return () => window.removeEventListener(EVENTO_BLOQUEIO_MUDOU, recarregar);
    }, [isOpen, usuario, buscar, carregarContatos, carregarBloqueados]);

    const mudarRelacao = (id: number, relacao: Membro['relacao']) =>
        setMembros(prev => (prev || []).map(m => (m.id === id ? { ...m, relacao } : m)));

    const abrirPedido = (m: Membro) => {
        if (!perfil?.nome) {
            showToast('Preencha seu nome no perfil antes de pedir um contato.', 'error');
            onAbrirPerfil();
            return;
        }
        setPedindo(m.id);
        setMensagem('');
    };

    const enviarPedido = async (m: Membro) => {
        try {
            const r = await pedirContato(m.id, mensagem.trim());
            mudarRelacao(m.id, r.status === 'aceito' ? 'contato' : 'pedido_enviado');
            showToast(r.status === 'aceito' ? `${m.nome} já tinha pedido seu contato: agora vocês estão conectados!` : 'Pedido enviado!');
            setPedindo(null);
            carregarContatos();
        } catch (e) {
            showToast(mensagemDoErro(e), 'error');
        }
    };

    const responder = async (item: ItemContato, aceitar: boolean) => {
        try {
            await responderContato(item.contato_id, aceitar);
            showToast(aceitar ? `${item.membro.nome} agora é seu contato.` : 'Pedido recusado.');
            await carregarContatos();
            atualizar();
            mudarRelacao(item.membro.id, aceitar ? 'contato' : 'nenhum');
        } catch (e) {
            showToast(mensagemDoErro(e), 'error');
        }
    };

    const desfazer = async (item: ItemContato) => {
        if (desfazendo !== item.contato_id) {
            setDesfazendo(item.contato_id);
            return;
        }
        try {
            await removerContato(item.contato_id);
            showToast('Contato removido.');
            setDesfazendo(null);
            await carregarContatos();
            mudarRelacao(item.membro.id, 'nenhum');
        } catch (e) {
            showToast(mensagemDoErro(e), 'error');
        }
    };

    const desbloquear = async (p: PessoaBloqueada) => {
        try {
            await desbloquearPessoa(p.id);
            showToast(`Você desbloqueou ${p.nome || 'esta pessoa'}.`);
        } catch (e) {
            showToast(mensagemDoErro(e), 'error');
        }
    };

    const nRecebidos = contatos ? contatos.recebidos.length : (avisos?.pedidos_contato || 0);
    const naRede = !!perfil?.visivel;

    return (
        <BaseModal isOpen={isOpen} onClose={onClose} title="Rede de contatos" titleIcon="🤝" headerGradient="from-purple-600 to-indigo-600" maxWidth="sm:max-w-xl" applyPhoneAspectRatio={false}>
            <div className="p-4 space-y-3 bg-gray-50 min-h-full">
                {!usuario ? (
                    <EntrarNaConta motivo="Encontre técnicos, produtores, empresas e escolas do setor por área, função e cidade. O contato só é trocado quando os dois lados aceitam." />
                ) : (
                    <>
                        {!naRede && (
                            <div className="bg-amber-50 border-2 border-amber-200 rounded-xl p-3 flex items-center gap-3">
                                <p className="flex-1 text-xs text-gray-700">Você ainda não aparece na rede. Marque "Aparecer na Rede de contatos" no seu perfil para ser encontrado.</p>
                                <button type="button" onClick={onAbrirPerfil} data-dica="Abre o seu perfil, onde você liga a opção de aparecer na Rede de contatos." className="flex-shrink-0 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold px-3 py-2 rounded-lg">Meu perfil</button>
                            </div>
                        )}

                        <div className="flex flex-wrap gap-2">
                            <button type="button" onClick={() => setAba('buscar')} data-dica="Procura pessoas e empresas do setor por nome, área, tipo e estado." className={chip(aba === 'buscar')}>🔎 Buscar</button>
                            <button type="button" onClick={() => setAba('pedidos')} data-dica="Mostra os pedidos de contato que você recebeu e os que enviou." className={chip(aba === 'pedidos')}>📨 Pedidos{nRecebidos > 0 ? ` (${nRecebidos})` : ''}</button>
                            <button type="button" onClick={() => setAba('contatos')} data-dica="Mostra quem já aceitou trocar contato com você." className={chip(aba === 'contatos')}>👥 Meus contatos{contatos ? ` (${contatos.aceitos.length})` : ''}</button>
                            <button type="button" onClick={() => setAba('bloqueados')} data-dica="Mostra quem você bloqueou, para desbloquear se quiser." className={chip(aba === 'bloqueados')}>🚫 Bloqueados{bloqueados && bloqueados.length > 0 ? ` (${bloqueados.length})` : ''}</button>
                        </div>

                        {erro && <div className="bg-red-50 border-2 border-red-300 text-red-800 rounded-lg p-3 text-sm" role="alert">🚫 {erro}</div>}

                        {aba === 'buscar' && (
                            <>
                                <input
                                    value={q}
                                    onChange={(e) => setQ(e.target.value)}
                                    maxLength={60}
                                    type="search"
                                    aria-label="Buscar por nome, função ou cidade"
                                    data-dica="Digite parte do nome, da função ou da cidade. A lista se atualiza enquanto você escreve."
                                    placeholder="Nome, função ou cidade"
                                    className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                                />
                                <div className="flex gap-2">
                                    <select value={area} onChange={(e) => setArea(e.target.value)} aria-label="Área" data-dica="Mostra só pessoas que atuam nesta área de trabalho." className={selectClass}>
                                        <option value="">Todas as áreas</option>
                                        {AREAS.map(a => <option key={a.id} value={a.id}>{a.nome}</option>)}
                                    </select>
                                    <select value={tipo} onChange={(e) => setTipo(e.target.value)} aria-label="Tipo" data-dica="Escolha ver só freelas, só parceiros (empresas e escolas) ou todos." className={selectClass}>
                                        <option value="">Todos</option>
                                        <option value="freela">Freelas</option>
                                        <option value="parceiro">Parceiros</option>
                                    </select>
                                    <select value={uf} onChange={(e) => setUf(e.target.value)} aria-label="Estado" data-dica="Mostra só pessoas deste estado." className="w-20 flex-shrink-0 p-2.5 border border-gray-300 rounded-lg text-sm bg-white">
                                        <option value="">UF</option>
                                        {UFS.map(u => <option key={u} value={u}>{u}</option>)}
                                    </select>
                                </div>
                                <label data-dica="Mostra só quem cadastrou o registro profissional (DRT/SRTE) no perfil. Útil para vagas que exigem o registro." className="flex items-center gap-2 cursor-pointer text-sm text-gray-800">
                                    <input type="checkbox" checked={soDrt} onChange={(e) => setSoDrt(e.target.checked)} className="h-5 w-5 rounded text-purple-600 focus:ring-purple-500" />
                                    🪪 Só quem tem DRT / SRTE
                                </label>

                                {membros === null && !erro && <p className="text-sm text-gray-500 text-center py-6">Buscando...</p>}
                                {membros !== null && membros.length === 0 && (
                                    <div className="bg-white rounded-xl shadow-sm p-6 text-center">
                                        <p className="text-4xl">🔎</p>
                                        <p className="text-sm font-bold text-gray-900 mt-2">Ninguém encontrado</p>
                                        <p className="text-xs text-gray-600 mt-1">A rede está começando. Tente outra busca ou volte em alguns dias.</p>
                                    </div>
                                )}
                                {membros !== null && membros.length > 0 && (
                                    <>
                                        <p className="text-[11px] text-gray-500">{total > membros.length ? `Mostrando ${membros.length} de ${total}. Refine a busca para ver os demais.` : `${total} ${total === 1 ? 'pessoa' : 'pessoas'}`}</p>
                                        <ul className="space-y-2">
                                            {membros.map(m => (
                                                <CartaoMembro key={m.id} m={m} onVerPerfil={onVerPerfil}>
                                                    {pedindo === m.id ? (
                                                        <div className="bg-purple-50 border-2 border-purple-200 rounded-lg p-3 space-y-2">
                                                            <textarea value={mensagem} onChange={(e) => setMensagem(e.target.value)} maxLength={300} rows={2} aria-label="Mensagem do pedido" data-dica="Uma linha para a pessoa saber quem é você. Pode deixar em branco." placeholder="Apresente-se em uma linha (opcional)" className="w-full p-2 border border-purple-300 rounded-lg text-sm" />
                                                            <div className="grid grid-cols-2 gap-2">
                                                                <button type="button" onClick={() => enviarPedido(m)} data-dica="Envia o pedido. O contato só é trocado se a pessoa aceitar." className="bg-purple-600 hover:bg-purple-700 text-white py-2 rounded-lg text-sm font-semibold">Enviar pedido</button>
                                                                <button type="button" onClick={() => setPedindo(null)} data-dica="Fecha o pedido sem enviar nada." className="bg-gray-100 text-gray-700 py-2 rounded-lg text-sm font-semibold">Voltar</button>
                                                            </div>
                                                        </div>
                                                    ) : m.relacao === 'contato' ? (
                                                        <button type="button" onClick={() => setAba('contatos')} data-dica="Vocês já trocaram contato. Abre a lista dos seus contatos." className="w-full bg-green-100 text-green-800 py-2 rounded-lg text-sm font-semibold">✓ Já é seu contato</button>
                                                    ) : m.relacao === 'pedido_enviado' ? (
                                                        <p data-dica="Você já pediu o contato. Falta esta pessoa aceitar." className="w-full bg-gray-100 text-gray-600 py-2 rounded-lg text-sm font-semibold text-center">Pedido enviado, aguardando</p>
                                                    ) : m.relacao === 'pedido_recebido' ? (
                                                        <button type="button" onClick={() => setAba('pedidos')} data-dica="Esta pessoa pediu o seu contato. Abre a aba Pedidos para você aceitar ou recusar." className="w-full bg-amber-100 text-amber-900 py-2 rounded-lg text-sm font-semibold">Pediu seu contato: ver pedido</button>
                                                    ) : (
                                                        <button type="button" onClick={() => abrirPedido(m)} data-dica="Pede para trocar WhatsApp e e-mail com esta pessoa. Só vale se ela aceitar." className="w-full bg-purple-600 hover:bg-purple-700 text-white py-2 rounded-lg text-sm font-semibold">Pedir contato</button>
                                                    )}
                                                </CartaoMembro>
                                            ))}
                                        </ul>
                                    </>
                                )}
                            </>
                        )}

                        {aba === 'pedidos' && contatos && (
                            <>
                                {contatos.recebidos.length === 0 && contatos.enviados.length === 0 && (
                                    <div className="bg-white rounded-xl shadow-sm p-6 text-center">
                                        <p className="text-4xl">📨</p>
                                        <p className="text-sm font-bold text-gray-900 mt-2">Nenhum pedido</p>
                                        <p className="text-xs text-gray-600 mt-1">Quando alguém pedir seu contato, aparece aqui para você aceitar ou recusar.</p>
                                    </div>
                                )}
                                {contatos.recebidos.length > 0 && <p data-dica="Pessoas que pediram para trocar contato com você." className="text-xs font-bold text-gray-700 uppercase tracking-wider">Querem seu contato</p>}
                                <ul className="space-y-2">
                                    {contatos.recebidos.map(item => (
                                        <CartaoMembro key={item.contato_id} m={item.membro} onVerPerfil={onVerPerfil}>
                                            {item.mensagem && <p className="text-sm text-gray-800 bg-gray-50 rounded-lg p-2 whitespace-pre-line">“{item.mensagem}”</p>}
                                            <div className="grid grid-cols-2 gap-2">
                                                <button type="button" onClick={() => responder(item, true)} data-dica="Aceita o pedido. Vocês passam a ver o WhatsApp um do outro." className="bg-green-600 hover:bg-green-700 text-white py-2 rounded-lg text-sm font-semibold">Aceitar</button>
                                                <button type="button" onClick={() => responder(item, false)} data-dica="Recusa o pedido. A pessoa não recebe seus contatos." className="bg-gray-100 text-gray-700 py-2 rounded-lg text-sm font-semibold">Recusar</button>
                                            </div>
                                            <p className="text-[11px] text-gray-500">Ao aceitar, cada um vê o WhatsApp (e o e-mail, se liberado) do outro.</p>
                                        </CartaoMembro>
                                    ))}
                                </ul>
                                {contatos.enviados.length > 0 && <p data-dica="Pedidos que você enviou e ainda não foram respondidos." className="text-xs font-bold text-gray-700 uppercase tracking-wider pt-2">Você pediu</p>}
                                <ul className="space-y-2">
                                    {contatos.enviados.map(item => (
                                        <CartaoMembro key={item.contato_id} m={item.membro} onVerPerfil={onVerPerfil}>
                                            <button type="button" onClick={() => desfazer(item)} onBlur={() => setDesfazendo(null)} data-dica={desfazendo === item.contato_id ? 'Confirma e cancela o pedido de contato.' : 'Cancela o pedido que você fez. Pede mais um toque para confirmar.'} className={`w-full py-2 rounded-lg text-sm font-semibold ${desfazendo === item.contato_id ? 'bg-red-600 text-white' : 'bg-gray-100 text-gray-700'}`}>
                                                {desfazendo === item.contato_id ? 'Toque de novo para cancelar' : 'Aguardando • cancelar pedido'}
                                            </button>
                                        </CartaoMembro>
                                    ))}
                                </ul>
                            </>
                        )}

                        {aba === 'contatos' && contatos && (
                            contatos.aceitos.length === 0 ? (
                                <div className="bg-white rounded-xl shadow-sm p-6 text-center">
                                    <p className="text-4xl">👥</p>
                                    <p className="text-sm font-bold text-gray-900 mt-2">Você ainda não tem contatos</p>
                                    <p className="text-xs text-gray-600 mt-1">Busque pessoas da sua área e peça o contato.</p>
                                    <button type="button" onClick={() => setAba('buscar')} data-dica="Volta para a busca de pessoas da sua área." className="mt-3 bg-purple-600 text-white text-sm font-semibold px-4 py-2 rounded-lg">Buscar</button>
                                </div>
                            ) : (
                                <ul className="space-y-2">
                                    {contatos.aceitos.map(item => {
                                        const numero = whatsappNumero(item.whatsapp);
                                        return (
                                            <CartaoMembro key={item.contato_id} m={item.membro} onVerPerfil={onVerPerfil}>
                                                <div className="flex gap-2">
                                                    {numero && <a data-dica="Abre uma conversa no WhatsApp com este contato." href={`https://wa.me/${numero}`} target="_blank" rel="noopener noreferrer" className="flex-1 text-center bg-green-600 hover:bg-green-700 text-white py-2 rounded-lg text-sm font-semibold">WhatsApp</a>}
                                                    {item.email && <a data-dica="Abre o seu e-mail para escrever a este contato." href={`mailto:${item.email}`} className="flex-1 text-center bg-gray-100 text-gray-800 py-2 rounded-lg text-sm font-semibold">E-mail</a>}
                                                    {!numero && !item.email && <p className="flex-1 text-xs text-gray-500 py-2">Ainda não cadastrou WhatsApp nem liberou o e-mail.</p>}
                                                </div>
                                                {onConvidar && (
                                                    <button type="button" onClick={() => onConvidar({ id: item.membro.id, nome: item.membro.nome })} data-dica="Envia um convite de trabalho a este contato, com data e cachê. Se ele aceitar, entra na agenda dele." className="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-2 rounded-lg text-sm font-semibold">📨 Convidar para um trabalho</button>
                                                )}
                                                <button type="button" onClick={() => desfazer(item)} onBlur={() => setDesfazendo(null)} data-dica={desfazendo === item.contato_id ? 'Confirma e desfaz esta conexão.' : 'Desfaz a conexão com esta pessoa. Pede mais um toque para confirmar.'} className={`text-xs font-semibold underline ${desfazendo === item.contato_id ? 'text-red-600' : 'text-gray-500'}`}>
                                                    {desfazendo === item.contato_id ? 'Toque de novo para remover' : 'Remover contato'}
                                                </button>
                                            </CartaoMembro>
                                        );
                                    })}
                                </ul>
                            )
                        )}
                        {aba === 'bloqueados' && bloqueados && (
                            bloqueados.length === 0 ? (
                                <div className="bg-white rounded-xl shadow-sm p-6 text-center">
                                    <p className="text-4xl">🕊️</p>
                                    <p className="text-sm font-bold text-gray-900 mt-2">Você não bloqueou ninguém</p>
                                    <p className="text-xs text-gray-600 mt-1">Para bloquear, abra o perfil da pessoa e toque em Bloquear. Também dá pelo post ou pelo comentário dela no Mural.</p>
                                </div>
                            ) : (
                                <>
                                    <p className="text-xs text-gray-600">Vocês não se veem no Mural, nos comentários nem na Rede. Ao desbloquear, o contato que já existia volta.</p>
                                    <ul className="space-y-2">
                                        {bloqueados.map(p => (
                                            <li key={p.id} className="bg-white rounded-xl shadow-sm p-3 flex items-center gap-3">
                                                {p.foto
                                                    ? <img src={p.foto} alt="" className="w-10 h-10 rounded-full flex-shrink-0" referrerPolicy="no-referrer" loading="lazy" />
                                                    : <span className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center text-lg flex-shrink-0">👤</span>}
                                                <div className="flex-1 min-w-0">
                                                    <p className="text-sm font-bold text-gray-900 truncate">{p.nome || 'Sem nome'}</p>
                                                    <p className="text-[11px] text-gray-500">Bloqueado em {quandoFoi(p.quando)}</p>
                                                </div>
                                                <button type="button" onClick={() => desbloquear(p)} data-dica="Desfaz o bloqueio. Vocês voltam a se ver no app." className="flex-shrink-0 bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-semibold px-3 py-2 rounded-lg">Desbloquear</button>
                                            </li>
                                        ))}
                                    </ul>
                                </>
                            )
                        )}
                        {aba !== 'buscar' && !(aba === 'bloqueados' ? bloqueados : contatos) && !erro && <p className="text-sm text-gray-500 text-center py-6">Carregando...</p>}
                    </>
                )}
            </div>
        </BaseModal>
    );
};

export default RedeModal;
