import React, { useCallback, useEffect, useMemo, useState } from 'react';
import BaseModal from './BaseModal';
import EntrarNaConta from '../EntrarNaConta';
import { useConta } from '../../contexts/ContaContext';
import { AREAS, areaPorId } from '../../services/perfilService';
import { brl } from '../../services/formatoService';
import { hojeLocal } from '../../services/statusService';
import { formatDateBR, formatShortBR } from '../../services/bloqueioService';
import { whatsappNumero } from '../../services/subService';
import { compartilharArquivo, compartilharTexto, ehNativo } from '../../services/nativoService';
import { nomeParaArquivo } from '../../services/textService';
import {
    EventoContratante, Vaga, Ocorrencia, NovoEvento, NovaVaga, ItemContato, TipoOcorrencia, STATUS_VAGA, TIPOS_OCORRENCIA,
    buscarEventos, buscarEvento, salvarEvento, removerEvento, criarVagas, editarVaga, escalarPessoa, liberarVaga, situacaoDaVaga,
    removerVaga, publicarVaga, registrarOcorrencia, removerOcorrencia, buscarContatos, ordemDoDia, custosCsv, mensagemDoErro, quandoFoi,
} from '../../services/contaService';

interface EventosModalProps {
    isOpen: boolean;
    onClose: () => void;
    onAbrirTrabalhos: () => void; // cobranças e pagamentos ficam na tela Trabalhos
    onAbrirPerfil: (usuarioId: number) => void;
    onAbrirRede: () => void;
    showToast: (message: string, type?: 'success' | 'error', duracao?: number) => void;
}

const inputClass = 'w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent';
const labelClass = 'block text-sm font-medium text-gray-700 mb-1';
const botao = 'py-2.5 px-3 rounded-lg text-sm font-semibold';
const chip = (ativo: boolean) => `flex-shrink-0 px-3 py-2 rounded-full border-2 text-sm font-semibold transition-colors ${ativo ? 'bg-indigo-600 border-indigo-600 text-white' : 'bg-white border-gray-300 text-gray-700'}`;
const nomeDaArea = (id: string) => areaPorId(id)?.nome || id;
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

const periodo = (e: { data: string; data_fim: string | null }) =>
    (e.data_fim && e.data_fim > e.data ? `${formatShortBR(e.data)} a ${formatDateBR(e.data_fim)}` : formatDateBR(e.data));
const cobre = (e: EventoContratante, dia: string) => e.data <= dia && dia <= (e.data_fim && e.data_fim > e.data ? e.data_fim : e.data);
// Cor do evento pela equipe: verde completa, amarela faltando resposta, vermelha com vaga aberta
const corDaEquipe = (e: EventoContratante): string => {
    const r = e.resumo;
    if (r.vagas === 0) return 'bg-gray-400';
    if (r.abertas > 0) return 'bg-red-500';
    if (r.convidados > 0) return 'bg-yellow-400';
    return 'bg-green-500';
};

const Barra: React.FC<{ e: EventoContratante }> = ({ e }) => {
    const r = e.resumo;
    const pct = (n: number) => (r.vagas > 0 ? `${(n / r.vagas) * 100}%` : '0%');
    return (
        <div data-dica="Equipe do evento: verde confirmados, amarelo aguardando resposta, vermelho vagas sem ninguém." className="h-2 rounded-full bg-gray-200 overflow-hidden flex">
            <span className="bg-green-500" style={{ width: pct(r.confirmados) }} />
            <span className="bg-yellow-400" style={{ width: pct(r.convidados) }} />
            <span className="bg-red-500" style={{ width: pct(r.abertas) }} />
        </div>
    );
};

const Kpi: React.FC<{ rotulo: string; valor: string; detalhe?: string; cor?: string; dica: string }> = ({ rotulo, valor, detalhe, cor = 'text-gray-900', dica }) => (
    <div data-dica={dica} className="bg-white rounded-xl shadow-sm p-3 min-w-0">
        <p className="text-[11px] uppercase tracking-wide text-gray-500">{rotulo}</p>
        <p className={`text-lg font-black leading-tight truncate ${cor}`}>{valor}</p>
        {detalhe && <p className="text-[11px] text-gray-500 truncate">{detalhe}</p>}
    </div>
);

const EVENTO_VAZIO: NovoEvento = { nome: '', cliente: '', local: '', data: '', data_fim: '', orcamento: 0, notas: '' };
const VAGA_VAZIA: NovaVaga = { area: 'audio', funcao: '', cache: 0, chamada: '', hora_fim: '', obs: '', quantidade: 1 };

type Aba = 'equipe' | 'custos' | 'ordem' | 'ocorrencias';

const EventosModal: React.FC<EventosModalProps> = ({ isOpen, onClose, onAbrirTrabalhos, onAbrirPerfil, onAbrirRede, showToast }) => {
    const { usuario } = useConta();
    const hoje = hojeLocal();
    const [eventos, setEventos] = useState<EventoContratante[] | null>(null);
    const [erro, setErro] = useState<string | null>(null);
    const [mes, setMes] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
    const [diaFiltro, setDiaFiltro] = useState<string | null>(null);
    const [verPassados, setVerPassados] = useState(false);

    // Evento aberto
    const [abertoId, setAbertoId] = useState<string | null>(null);
    const [detalhe, setDetalhe] = useState<{ evento: EventoContratante; escala: Vaga[]; ocorrencias: Ocorrencia[] } | null>(null);
    const [aba, setAba] = useState<Aba>('equipe');
    const [ocupado, setOcupado] = useState(false);

    // Formulários
    const [formEvento, setFormEvento] = useState<{ id?: string; dados: NovoEvento } | null>(null);
    const [formVaga, setFormVaga] = useState<{ id?: number; dados: NovaVaga; travada?: boolean } | null>(null);
    const [vagaAberta, setVagaAberta] = useState<number | null>(null);
    const [acaoVaga, setAcaoVaga] = useState<'contato' | 'externo' | 'publicar' | 'remover' | 'tirar' | null>(null);
    const [contatos, setContatos] = useState<ItemContato[] | null>(null);
    const [buscaContato, setBuscaContato] = useState('');
    const [externo, setExterno] = useState({ nome: '', contato: '', confirmado: false });
    const [textoPost, setTextoPost] = useState('');
    const [regiaoPost, setRegiaoPost] = useState('');
    const [novaOc, setNovaOc] = useState<{ pessoa: string; tipo: TipoOcorrencia; texto: string }>({ pessoa: '', tipo: 'atraso', texto: '' });
    const [removendoEvento, setRemovendoEvento] = useState(false);

    const carregarLista = useCallback(async () => {
        setErro(null);
        try {
            setEventos(await buscarEventos());
        } catch (e) {
            setErro(mensagemDoErro(e, 'Não foi possível carregar seus eventos.'));
        }
    }, []);

    const carregarDetalhe = useCallback(async (id: string) => {
        try {
            setDetalhe(await buscarEvento(id));
        } catch (e) {
            showToast(mensagemDoErro(e, 'Não foi possível abrir o evento.'), 'error');
            setAbertoId(null);
        }
    }, [showToast]);

    useEffect(() => { if (isOpen && usuario) carregarLista(); }, [isOpen, usuario, carregarLista]);
    useEffect(() => {
        setDetalhe(null);
        setVagaAberta(null);
        setAcaoVaga(null);
        setFormVaga(null);
        setAba('equipe');
        if (abertoId) carregarDetalhe(abertoId);
    }, [abertoId, carregarDetalhe]);

    // Executa uma ação no servidor e recarrega o que estiver na tela
    const fazer = async (acao: () => Promise<unknown>, ok?: string, depois?: () => void) => {
        if (ocupado) return;
        setOcupado(true);
        try {
            await acao();
            if (ok) showToast(ok);
            depois?.();
            if (abertoId) await carregarDetalhe(abertoId);
            carregarLista();
        } catch (e) {
            showToast(mensagemDoErro(e), 'error', 6000);
        } finally {
            setOcupado(false);
        }
    };

    const fecharAcoes = () => { setAcaoVaga(null); setBuscaContato(''); setExterno({ nome: '', contato: '', confirmado: false }); setTextoPost(''); };

    const salvarFormEvento = async () => {
        if (!formEvento) return;
        const d = formEvento.dados;
        if (d.nome.trim().length < 3) return showToast('Dê um nome ao evento.', 'error');
        if (!d.data) return showToast('Informe a data do evento.', 'error');
        if (ocupado) return;
        setOcupado(true);
        try {
            const r = await salvarEvento({ ...d, nome: d.nome.trim(), data_fim: d.data_fim || null }, formEvento.id);
            showToast(formEvento.id ? 'Evento atualizado!' : 'Evento criado! Agora monte a equipe.');
            setFormEvento(null);
            await carregarLista();
            if (abertoId === r.id) await carregarDetalhe(r.id); else setAbertoId(r.id);
        } catch (e) {
            showToast(mensagemDoErro(e), 'error', 6000);
        } finally {
            setOcupado(false);
        }
    };

    const salvarFormVaga = () => {
        if (!formVaga || !abertoId) return;
        const d = formVaga.dados;
        if (d.funcao.trim().length < 2) return showToast('Diga qual é a função.', 'error');
        const dados = { ...d, funcao: d.funcao.trim(), chamada: d.chamada || null, hora_fim: d.hora_fim || null };
        fazer(
            () => (formVaga.id ? editarVaga(formVaga.id, dados) : criarVagas(abertoId, dados)),
            formVaga.id ? 'Vaga atualizada.' : `${d.quantidade && d.quantidade > 1 ? `${d.quantidade} vagas adicionadas` : 'Vaga adicionada'}.`,
            () => setFormVaga(null),
        );
    };

    const abrirContatos = async () => {
        setAcaoVaga('contato');
        if (contatos !== null) return;
        try {
            setContatos((await buscarContatos()).aceitos);
        } catch (e) {
            showToast(mensagemDoErro(e, 'Não foi possível carregar seus contatos.'), 'error');
            setContatos([]);
        }
    };

    const baixarPlanilha = () => {
        if (!detalhe) return;
        const planilha = new Blob(['﻿', custosCsv(detalhe.evento, detalhe.escala, nomeDaArea)], { type: 'text/csv;charset=utf-8' });
        const nome = `equipe-${nomeParaArquivo(detalhe.evento.nome) || 'evento'}.csv`;
        if (ehNativo()) { void compartilharArquivo(planilha, nome); return; }
        const url = URL.createObjectURL(planilha);
        const a = document.createElement('a');
        a.href = url;
        a.download = nome;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    const enviarOrdem = async () => {
        if (!detalhe) return;
        const texto = ordemDoDia(detalhe.evento, detalhe.escala, nomeDaArea);
        if (await compartilharTexto(detalhe.evento.nome, texto)) return;
        if (navigator.share) {
            try { await navigator.share({ title: detalhe.evento.nome, text: texto }); } catch { /* cancelado */ }
            return;
        }
        try {
            await navigator.clipboard.writeText(texto);
            showToast('Ordem do dia copiada!');
        } catch {
            showToast('Não foi possível copiar.', 'error');
        }
    };

    // ---------------------------------------------------------------- calendário de eventos
    const calendario = useMemo(() => {
        const ano = mes.getFullYear();
        const m = mes.getMonth();
        const primeiro = new Date(ano, m, 1).getDay();
        const dias = new Date(ano, m + 1, 0).getDate();
        const celulas: (string | null)[] = Array.from({ length: primeiro }, () => null);
        for (let d = 1; d <= dias; d++) celulas.push(`${ano}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
        return celulas;
    }, [mes]);

    const ativos = useMemo(() => (eventos || []).filter(e => !e.arquivado), [eventos]);
    const fimDe = (e: EventoContratante) => (e.data_fim && e.data_fim > e.data ? e.data_fim : e.data);
    const proximos = useMemo(() => ativos.filter(e => fimDe(e) >= hoje).sort((a, b) => a.data.localeCompare(b.data)), [ativos, hoje]);
    const passados = useMemo(() => (eventos || []).filter(e => fimDe(e) < hoje || e.arquivado), [eventos, hoje]);
    const doDia = diaFiltro ? (eventos || []).filter(e => cobre(e, diaFiltro)) : null;

    const cartaoEvento = (e: EventoContratante) => {
        const r = e.resumo;
        return (
            <button key={e.id} type="button" onClick={() => setAbertoId(e.id)} data-dica="Abre o evento: equipe por disciplina, custos, ordem do dia e ocorrências." className="w-full text-left bg-white rounded-xl shadow-sm p-3 space-y-2 hover:shadow-md transition-shadow">
                <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                        <p className="text-base font-bold text-gray-900 truncate">{e.nome}</p>
                        <p className="text-xs text-gray-600 truncate">{periodo(e)}{e.local ? ` • ${e.local}` : ''}{e.cliente ? ` • ${e.cliente}` : ''}</p>
                    </div>
                    <span className={`flex-shrink-0 w-3 h-3 rounded-full mt-1.5 ${corDaEquipe(e)}`} aria-hidden="true" />
                </div>
                <Barra e={e} />
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-700">
                    <span className="font-semibold">{r.vagas === 0 ? 'Equipe ainda não montada' : `${r.confirmados} de ${r.vagas} confirmado${r.vagas > 1 ? 's' : ''}`}</span>
                    {r.convidados > 0 && <span className="text-amber-700">{r.convidados} aguardando</span>}
                    {r.abertas > 0 && <span className="text-red-600 font-semibold">{r.abertas} vaga{r.abertas > 1 ? 's' : ''} aberta{r.abertas > 1 ? 's' : ''}</span>}
                    {r.cobrancas > 0 && <span className="text-sky-700 font-semibold">💰 {r.cobrancas} cobrança{r.cobrancas > 1 ? 's' : ''} a pagar</span>}
                    {r.comprometido > 0 && <span className="ml-auto font-semibold">{brl(r.comprometido)}</span>}
                </div>
            </button>
        );
    };

    // ---------------------------------------------------------------- formulário de evento
    if (formEvento) {
        const d = formEvento.dados;
        const mudar = (p: Partial<NovoEvento>) => setFormEvento({ ...formEvento, dados: { ...d, ...p } });
        return (
            <BaseModal isOpen={isOpen} onClose={() => setFormEvento(null)} title={formEvento.id ? 'Editar evento' : 'Novo evento'} titleIcon="🎪" applyPhoneAspectRatio={false}>
                <div className="p-5 space-y-4">
                    <div data-dica="Nome do evento, como você e a equipe o chamam.">
                        <label htmlFor="evNome" className={labelClass}>Nome do evento *</label>
                        <input id="evNome" value={d.nome} onChange={(e) => mudar({ nome: e.target.value })} maxLength={90} className={inputClass} placeholder="Ex.: Festival de Verão 2027" />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div data-dica="Primeiro dia do evento.">
                            <label htmlFor="evData" className={labelClass}>Data *</label>
                            <input id="evData" type="date" value={d.data} onChange={(e) => mudar({ data: e.target.value })} className={inputClass} />
                        </div>
                        <div data-dica="Último dia, se o evento durar mais de um dia.">
                            <label htmlFor="evFim" className={labelClass}>Até <span className="text-gray-400 font-normal">(opcional)</span></label>
                            <input id="evFim" type="date" value={d.data_fim || ''} min={d.data} onChange={(e) => mudar({ data_fim: e.target.value })} className={inputClass} />
                        </div>
                    </div>
                    <div data-dica="Onde o evento acontece. Vai no convite de cada pessoa da equipe.">
                        <label htmlFor="evLocal" className={labelClass}>Local</label>
                        <input id="evLocal" value={d.local || ''} onChange={(e) => mudar({ local: e.target.value })} maxLength={100} className={inputClass} placeholder="Nome do lugar ou endereço" />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div data-dica="Quem contratou você para fazer este evento.">
                            <label htmlFor="evCliente" className={labelClass}>Cliente</label>
                            <input id="evCliente" value={d.cliente || ''} onChange={(e) => mudar({ cliente: e.target.value })} maxLength={80} className={inputClass} placeholder="Quem contratou" />
                        </div>
                        <div data-dica="Quanto você pode gastar com a equipe. O painel mostra quanto já está comprometido.">
                            <label htmlFor="evOrc" className={labelClass}>Orçamento da equipe (R$)</label>
                            <input id="evOrc" type="number" inputMode="decimal" min="0" step="0.01" value={d.orcamento || ''} onChange={(e) => mudar({ orcamento: e.target.value === '' ? 0 : parseFloat(e.target.value) })} className={inputClass} placeholder="0,00" />
                        </div>
                    </div>
                    <div data-dica="Avisos gerais para a equipe: estacionamento, traje, credenciamento. Entram na ordem do dia.">
                        <label htmlFor="evNotas" className={labelClass}>Avisos para a equipe</label>
                        <textarea id="evNotas" rows={3} value={d.notas || ''} onChange={(e) => mudar({ notas: e.target.value })} maxLength={1000} className={inputClass} placeholder="Estacionamento, traje, credenciamento..." />
                    </div>
                    <button type="button" onClick={salvarFormEvento} disabled={ocupado} data-dica="Grava o evento. Depois você monta a equipe por disciplina." className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white py-3 rounded-lg font-semibold">{ocupado ? 'Salvando...' : formEvento.id ? 'Salvar alterações' : 'Criar evento'}</button>
                </div>
            </BaseModal>
        );
    }

    // ---------------------------------------------------------------- evento aberto
    if (abertoId) {
        const e = detalhe?.evento;
        const escala = detalhe?.escala || [];
        const areasUsadas = AREAS.filter(a => escala.some(v => v.area === a.id));
        const pessoas = escala.filter(v => v.pessoa).map(v => ({ id: v.pessoa!.id, nome: v.pessoa!.nome }))
            .filter((p, i, l) => l.findIndex(x => x.nome === p.nome && x.id === p.id) === i);
        const termo = buscaContato.trim().toLocaleLowerCase('pt-BR');

        const cartaoVaga = (v: Vaga) => {
            const st = STATUS_VAGA[v.status];
            const expandida = vagaAberta === v.id;
            const livre = !v.pessoa || v.status === 'recusado' || v.status === 'cancelado';
            const deFora = !!v.pessoa && v.pessoa.id === null;
            const numero = deFora ? whatsappNumero(v.pessoa!.contato) : null;
            return (
                <div key={v.id} className={`bg-white rounded-lg shadow-sm border-l-4 ${st.borda} ${expandida ? 'ring-2 ring-indigo-400' : ''}`}>
                    <button type="button" onClick={() => { setVagaAberta(expandida ? null : v.id); fecharAcoes(); }} aria-expanded={expandida} data-dica={expandida ? 'Fecha as ações desta vaga.' : 'Abre as ações desta vaga: escalar, publicar, confirmar, pagar.'} className="w-full text-left p-2.5">
                        <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-bold text-gray-900 leading-tight">{v.funcao}</p>
                            <span className="flex-shrink-0 text-sm font-bold text-gray-900">{v.cache > 0 ? brl(v.cache) : 'a combinar'}</span>
                        </div>
                        <p className="text-[11px] text-gray-500">{v.chamada ? `chamada ${v.chamada}${v.hora_fim ? ` • até ${v.hora_fim}` : ''}` : 'sem horário de chamada'}</p>
                        <div className="mt-1.5 flex items-center justify-between gap-2">
                            <p className={`text-sm truncate ${v.pessoa && !livre ? 'text-gray-900 font-semibold' : 'text-gray-400 italic'}`}>
                                {v.pessoa ? `${v.pessoa.nome}${deFora ? ' (fora do app)' : ''}` : 'ninguém ainda'}
                            </p>
                            <span className={`flex-shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full ${st.selo}`}>{st.rotulo}</span>
                        </div>
                        {(v.pago || v.cobrado || v.post_id) && (
                            <p className="mt-1 text-[11px] font-semibold space-x-2">
                                {v.pago && <span className="text-emerald-700">✓ pago</span>}
                                {v.cobrado && <span className="text-sky-700">💰 cobrança recebida</span>}
                                {v.post_id && <span className="text-purple-700">📣 no Mural{v.post_status === 'pendente' ? ' (em revisão)' : ''} • {v.interessados} interessado{v.interessados !== 1 ? 's' : ''}</span>}
                            </p>
                        )}
                    </button>
                    {expandida && (
                        <div className="px-2.5 pb-2.5 pt-2 border-t border-gray-100 space-y-2">
                            {v.obs && <p className="text-xs text-gray-600 whitespace-pre-line">{v.obs}</p>}
                            {acaoVaga === 'contato' ? (
                                <div className="space-y-2">
                                    <input value={buscaContato} onChange={(ev) => setBuscaContato(ev.target.value)} aria-label="Buscar nos meus contatos" data-dica="Filtra os seus contatos da Rede pelo nome." className="w-full p-2 border border-gray-300 rounded-lg text-sm" placeholder="Buscar nos meus contatos..." />
                                    {contatos === null ? <p className="text-xs text-gray-500">Carregando contatos...</p> : contatos.length === 0 ? (
                                        <div className="text-xs text-gray-600 space-y-2">
                                            <p>Você ainda não tem contatos na Rede. Só dá para convidar pelo app quem já é seu contato ou demonstrou interesse numa vaga sua.</p>
                                            <button type="button" onClick={onAbrirRede} data-dica="Abre a Rede para você encontrar pessoas e pedir contato." className="text-indigo-600 font-semibold underline">Abrir a Rede de contatos</button>
                                        </div>
                                    ) : (
                                        <div className="max-h-52 overflow-y-auto space-y-1">
                                            {contatos.filter(c => !termo || c.membro.nome.toLocaleLowerCase('pt-BR').includes(termo)).map(c => (
                                                <button key={c.membro.id} type="button" disabled={ocupado} onClick={() => fazer(() => escalarPessoa(v.id, { membro_id: c.membro.id }), `Convite enviado para ${c.membro.nome}.`, fecharAcoes)} data-dica="Envia o convite desta vaga a este contato. Ele responde na tela Trabalhos." className="w-full text-left bg-gray-50 hover:bg-indigo-50 rounded-lg px-2.5 py-2 disabled:opacity-60">
                                                    <span className="block text-sm font-semibold text-gray-900 truncate">{c.membro.nome}{c.membro.reputacao ? <span className="ml-1.5 text-amber-600 font-normal">★ {c.membro.reputacao.media.toFixed(1).replace('.', ',')}</span> : null}</span>
                                                    <span className="block text-[11px] text-gray-500 truncate">{c.membro.areas.flatMap(a => c.membro.funcoes[a] || []).slice(0, 3).join(' · ') || c.membro.areas.map(nomeDaArea).join(' · ')}</span>
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                    <button type="button" onClick={fecharAcoes} data-dica="Volta sem escolher ninguém." className="text-xs font-semibold text-gray-500 underline">Voltar</button>
                                </div>
                            ) : acaoVaga === 'externo' ? (
                                <div className="space-y-2">
                                    <input value={externo.nome} onChange={(ev) => setExterno({ ...externo, nome: ev.target.value })} maxLength={60} aria-label="Nome da pessoa" data-dica="Nome de quem vai fazer esta função e ainda não usa o app." className="w-full p-2 border border-gray-300 rounded-lg text-sm" placeholder="Nome da pessoa" />
                                    <input value={externo.contato} onChange={(ev) => setExterno({ ...externo, contato: ev.target.value })} type="tel" inputMode="tel" maxLength={20} aria-label="WhatsApp da pessoa" data-dica="WhatsApp com DDD, para você chamar daqui." className="w-full p-2 border border-gray-300 rounded-lg text-sm" placeholder="WhatsApp (opcional)" />
                                    <label data-dica="Marque se a pessoa já disse que vai." className="flex items-center gap-2 text-xs text-gray-800 cursor-pointer">
                                        <input type="checkbox" checked={externo.confirmado} onChange={(ev) => setExterno({ ...externo, confirmado: ev.target.checked })} className="h-4 w-4 rounded text-indigo-600" />
                                        Já confirmou presença
                                    </label>
                                    <div className="grid grid-cols-2 gap-2">
                                        <button type="button" disabled={ocupado || externo.nome.trim().length < 2} onClick={() => fazer(() => escalarPessoa(v.id, { nome_externo: externo.nome.trim(), contato_externo: externo.contato.trim(), confirmado: externo.confirmado }), 'Pessoa anotada na vaga.', fecharAcoes)} data-dica="Põe esta pessoa na vaga. Como ela não usa o app, você anota à mão se confirmou e se já pagou." className={`bg-indigo-600 text-white disabled:opacity-50 ${botao}`}>Anotar</button>
                                        <button type="button" onClick={fecharAcoes} data-dica="Volta sem anotar." className={`bg-gray-100 text-gray-700 ${botao}`}>Voltar</button>
                                    </div>
                                </div>
                            ) : acaoVaga === 'publicar' ? (
                                <div className="space-y-2">
                                    <p className="text-xs text-gray-700">O Mural recebe a vaga já montada: <strong>{v.funcao}</strong>, {e ? periodo(e) : ''}{v.chamada ? ` às ${v.chamada}` : ''}, {v.cache > 0 ? brl(v.cache) : 'cachê a combinar'}. Só quem atua em {nomeDaArea(v.area)} recebe.</p>
                                    <textarea value={textoPost} onChange={(ev) => setTextoPost(ev.target.value)} rows={3} maxLength={1500} aria-label="Detalhes da vaga" data-dica="Detalhes para quem vai ler a vaga. Em branco, o app escreve um texto padrão." className="w-full p-2 border border-gray-300 rounded-lg text-sm" placeholder="Detalhes (opcional): equipamento, experiência, o que levar..." />
                                    <input value={regiaoPost} onChange={(ev) => setRegiaoPost(ev.target.value)} maxLength={60} aria-label="Cidade e estado" data-dica="Onde vale a vaga, para aparecer a quem mora por perto. Ex.: São Paulo, SP." className="w-full p-2 border border-gray-300 rounded-lg text-sm" placeholder="Cidade e estado (ex.: São Paulo, SP)" />
                                    <div className="grid grid-cols-2 gap-2">
                                        <button type="button" disabled={ocupado} onClick={() => fazer(async () => { const r = await publicarVaga(v.id, textoPost.trim(), regiaoPost.trim()); showToast(r.status === 'aprovado' ? 'Vaga publicada no Mural!' : 'Vaga enviada para revisão. Entra no Mural depois de aprovada.', 'success', 5000); }, undefined, fecharAcoes)} data-dica="Publica a vaga no Mural. Os interessados aparecem em Mural › Meus posts, com o valor que cada um pede." className={`bg-purple-600 text-white disabled:opacity-60 ${botao}`}>Publicar no Mural</button>
                                        <button type="button" onClick={fecharAcoes} data-dica="Volta sem publicar." className={`bg-gray-100 text-gray-700 ${botao}`}>Voltar</button>
                                    </div>
                                </div>
                            ) : acaoVaga === 'remover' || acaoVaga === 'tirar' ? (
                                <div className="bg-red-50 border border-red-200 rounded-lg p-2 space-y-2">
                                    <p className="text-xs font-semibold text-red-900">{acaoVaga === 'remover' ? 'Apagar esta vaga do evento?' : `Tirar ${v.pessoa?.nome} desta vaga?`}{v.job_id && !v.pago ? ' O convite dela é cancelado e ela é avisada.' : ''}{acaoVaga === 'remover' && v.post_id ? ' O post do Mural sai do ar.' : ''}</p>
                                    <div className="grid grid-cols-2 gap-2">
                                        <button type="button" disabled={ocupado} onClick={() => fazer(() => (acaoVaga === 'remover' ? removerVaga(v.id) : liberarVaga(v.id)), acaoVaga === 'remover' ? 'Vaga removida.' : 'Vaga reaberta.', () => { fecharAcoes(); if (acaoVaga === 'remover') setVagaAberta(null); })} data-dica="Confirma." className={`bg-red-600 text-white disabled:opacity-60 ${botao}`}>Confirmar</button>
                                        <button type="button" onClick={fecharAcoes} data-dica="Volta sem mudar nada." className={`bg-white border border-gray-300 text-gray-700 ${botao}`}>Voltar</button>
                                    </div>
                                </div>
                            ) : (
                                <div className="grid grid-cols-2 gap-2">
                                    {livre && (
                                        <>
                                            <button type="button" onClick={abrirContatos} data-dica="Escolhe um contato da Rede e envia o convite desta vaga. Ele aceita ou recusa pelo app." className={`bg-indigo-600 text-white ${botao}`}>📨 Convidar contato</button>
                                            <button type="button" onClick={() => setAcaoVaga('externo')} data-dica="Anota alguém que não usa o app: só nome e WhatsApp." className={`bg-white border border-gray-300 text-gray-800 ${botao}`}>✍️ Pessoa de fora</button>
                                            {!v.post_id && <button type="button" onClick={() => setAcaoVaga('publicar')} data-dica="Publica esta vaga no Mural, já com função, data e cachê, para quem atua nesta disciplina." className={`col-span-2 bg-purple-100 text-purple-800 ${botao}`}>📣 Publicar no Mural</button>}
                                        </>
                                    )}
                                    {v.pessoa && !livre && v.pessoa.id !== null && (
                                        <>
                                            <button type="button" onClick={() => onAbrirPerfil(v.pessoa!.id!)} data-dica="Abre o perfil desta pessoa: o que faz, avaliações e o seu histórico com ela." className={`bg-white border border-gray-300 text-gray-800 ${botao}`}>👤 Ver perfil</button>
                                            <button type="button" onClick={onAbrirTrabalhos} data-dica="Abre a tela Trabalhos: convite, cobrança recebida, aviso de pagamento e avaliação." className={`${v.cobrado ? 'bg-sky-600 text-white' : 'bg-white border border-gray-300 text-gray-800'} ${botao}`}>{v.cobrado ? '💰 Pagar' : '💼 Trabalhos'}</button>
                                        </>
                                    )}
                                    {deFora && !livre && (
                                        <>
                                            <button type="button" disabled={ocupado} onClick={() => fazer(() => situacaoDaVaga(v.id, { status: v.status === 'confirmado' ? 'convidado' : 'confirmado' }))} data-dica={v.status === 'confirmado' ? 'Volta a pessoa para "convidado", como se ainda não tivesse confirmado.' : 'Anota que a pessoa confirmou presença.'} className={`${v.status === 'confirmado' ? 'bg-gray-100 text-gray-800' : 'bg-green-600 text-white'} disabled:opacity-60 ${botao}`}>{v.status === 'confirmado' ? 'Desfazer confirmação' : '✅ Confirmou'}</button>
                                            <button type="button" disabled={ocupado} onClick={() => fazer(() => situacaoDaVaga(v.id, { pago: !v.pago }))} data-dica={v.pago ? 'Desfaz a marcação de pago.' : 'Anota que você já pagou esta pessoa.'} className={`${v.pago ? 'bg-gray-100 text-gray-800' : 'bg-emerald-600 text-white'} disabled:opacity-60 ${botao}`}>{v.pago ? 'Desfazer pago' : '💸 Paguei'}</button>
                                            {numero && <a href={`https://wa.me/${numero}?text=${encodeURIComponent(`Olá, ${v.pessoa!.nome.split(' ')[0]}! Sobre ${e?.nome || 'o evento'} (${e ? periodo(e) : ''}): ${v.funcao}${v.chamada ? `, chamada às ${v.chamada}` : ''}.`)}`} target="_blank" rel="noopener noreferrer" data-dica="Abre o WhatsApp com esta pessoa, com uma mensagem pronta sobre o evento." className={`col-span-2 text-center bg-green-600 text-white ${botao}`}>WhatsApp</a>}
                                        </>
                                    )}
                                    {v.pessoa && (
                                        <button type="button" onClick={() => { setAba('ocorrencias'); setNovaOc({ pessoa: v.pessoa!.id !== null ? `id:${v.pessoa!.id}` : `nome:${v.pessoa!.nome}`, tipo: 'atraso', texto: '' }); }} data-dica="Anota um atraso, falta, hora extra ou elogio desta pessoa neste evento. Só você vê." className={`col-span-2 bg-amber-50 text-amber-900 ${botao}`}>📝 Registrar ocorrência</button>
                                    )}
                                    {v.pessoa && !livre && !v.pago && <button type="button" onClick={() => setAcaoVaga('tirar')} data-dica="Tira a pessoa desta vaga. A vaga volta a ficar aberta." className="text-xs font-semibold text-red-600 py-1">Tirar da vaga</button>}
                                    <button type="button" onClick={() => setFormVaga({ id: v.id, travada: !!v.job_id && !livre, dados: { area: v.area, funcao: v.funcao, cache: v.cache, chamada: v.chamada || '', hora_fim: v.hora_fim || '', obs: v.obs } })} data-dica="Muda a função, o cachê ou o horário desta vaga." className="text-xs font-semibold text-gray-600 py-1">Editar vaga</button>
                                    {!v.pago && <button type="button" onClick={() => setAcaoVaga('remover')} data-dica="Apaga esta vaga do evento." className="text-xs font-semibold text-red-600 py-1">Remover vaga</button>}
                                </div>
                            )}
                        </div>
                    )}
                </div>
            );
        };

        return (
            <BaseModal isOpen={isOpen} onClose={() => setAbertoId(null)} title={e?.nome || 'Evento'} titleIcon="🎪" maxWidth="sm:max-w-6xl" applyPhoneAspectRatio={false}>
                <div className="p-4 space-y-3 bg-gray-50 min-h-full">
                    <button type="button" onClick={() => setAbertoId(null)} data-dica="Volta para a agenda de eventos." className="text-sm font-semibold text-indigo-600">← Meus eventos</button>
                    {!e ? <p className="text-sm text-gray-500 text-center py-10">Carregando...</p> : (
                        <>
                            <div className="bg-white rounded-xl shadow-sm p-3 flex flex-wrap items-start justify-between gap-3">
                                <div className="min-w-0">
                                    <h2 className="text-xl font-black text-gray-900 leading-tight">{e.nome}</h2>
                                    <p className="text-sm text-gray-600">📅 {periodo(e)}{e.local ? ` • 📍 ${e.local}` : ''}{e.cliente ? ` • cliente: ${e.cliente}` : ''}</p>
                                </div>
                                <div className="flex gap-3 text-xs font-semibold">
                                    <button type="button" onClick={() => setFormEvento({ id: e.id, dados: { nome: e.nome, cliente: e.cliente, local: e.local, data: e.data, data_fim: e.data_fim || '', orcamento: e.orcamento, notas: e.notas, arquivado: e.arquivado } })} data-dica="Muda nome, data, local, orçamento ou avisos do evento." className="text-indigo-600 underline">Editar</button>
                                    <button type="button" onClick={() => (removendoEvento ? fazer(() => removerEvento(e.id), 'Evento removido.', () => { setRemovendoEvento(false); setAbertoId(null); }) : setRemovendoEvento(true))} onBlur={() => setRemovendoEvento(false)} data-dica={removendoEvento ? 'Confirma: apaga o evento e cancela os convites ainda não pagos.' : 'Apaga o evento. Pede mais um toque para confirmar.'} className={removendoEvento ? 'text-white bg-red-600 px-2 py-1 rounded' : 'text-red-600 underline'}>{removendoEvento ? 'Toque de novo para apagar' : 'Apagar'}</button>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                                <Kpi rotulo="Equipe" valor={e.resumo.vagas === 0 ? 'sem vagas' : `${e.resumo.confirmados} de ${e.resumo.vagas}`} detalhe={[e.resumo.convidados > 0 ? `${e.resumo.convidados} aguardando` : '', e.resumo.abertas > 0 ? `${e.resumo.abertas} aberta${e.resumo.abertas > 1 ? 's' : ''}` : ''].filter(Boolean).join(' • ') || (e.resumo.vagas > 0 ? 'equipe completa' : 'adicione as vagas')} cor={e.resumo.abertas > 0 ? 'text-red-600' : e.resumo.convidados > 0 ? 'text-amber-600' : 'text-emerald-700'} dica="Quantas pessoas já confirmaram, do total de vagas do evento." />
                                <Kpi rotulo="Comprometido" valor={brl(e.resumo.comprometido)} detalhe="cachês dos confirmados" dica="Soma dos cachês de quem já confirmou presença." />
                                <Kpi rotulo="A pagar" valor={brl(e.resumo.a_pagar)} detalhe={e.resumo.cobrancas > 0 ? `${e.resumo.cobrancas} cobrança${e.resumo.cobrancas > 1 ? 's' : ''} recebida${e.resumo.cobrancas > 1 ? 's' : ''}` : `${brl(e.resumo.pago)} já pago`} cor={e.resumo.a_pagar > 0 ? 'text-amber-600' : 'text-emerald-700'} dica="Quanto ainda falta pagar à equipe confirmada." />
                                <Kpi rotulo="Orçamento" valor={e.orcamento > 0 ? brl(e.orcamento - e.resumo.comprometido) : '—'} detalhe={e.orcamento > 0 ? (e.resumo.comprometido > e.orcamento ? 'acima do orçamento' : `sobra, de ${brl(e.orcamento)}`) : 'defina em Editar'} cor={e.orcamento > 0 && e.resumo.comprometido > e.orcamento ? 'text-red-600' : 'text-gray-900'} dica="Orçamento da equipe menos o que já está comprometido." />
                            </div>

                            <div className="flex gap-2 overflow-x-auto pb-1">
                                <button type="button" onClick={() => setAba('equipe')} data-dica="A equipe do evento, separada por disciplina." className={chip(aba === 'equipe')}>👥 Equipe</button>
                                <button type="button" onClick={() => setAba('custos')} data-dica="Quanto custa a equipe, por disciplina, e o que falta pagar." className={chip(aba === 'custos')}>💰 Custos</button>
                                <button type="button" onClick={() => setAba('ordem')} data-dica="Horário de chamada de cada pessoa, pronto para mandar à equipe." className={chip(aba === 'ordem')}>🕒 Ordem do dia</button>
                                <button type="button" onClick={() => setAba('ocorrencias')} data-dica="Atrasos, faltas, horas extras e elogios. Só você vê." className={chip(aba === 'ocorrencias')}>📝 Ocorrências{detalhe!.ocorrencias.length > 0 ? ` (${detalhe!.ocorrencias.length})` : ''}</button>
                            </div>

                            {aba === 'equipe' && (
                                <>
                                    {formVaga ? (
                                        <div className="bg-white rounded-xl shadow-sm p-3 space-y-3 border-2 border-indigo-200">
                                            <p className="text-sm font-bold text-gray-900">{formVaga.id ? 'Editar vaga' : 'Nova vaga'}</p>
                                            {formVaga.travada && <p className="text-xs text-amber-800 bg-amber-50 rounded-lg p-2">Esta vaga já tem convite enviado: função, cachê e horário não mudam por aqui. Para mudar, tire a pessoa e convide de novo. As observações podem ser alteradas.</p>}
                                            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                                                <div className="col-span-2" data-dica="A disciplina desta vaga. A equipe aparece agrupada por ela.">
                                                    <label htmlFor="vgArea" className={labelClass}>Disciplina *</label>
                                                    <select id="vgArea" disabled={formVaga.travada} value={formVaga.dados.area} onChange={(ev) => setFormVaga({ ...formVaga, dados: { ...formVaga.dados, area: ev.target.value } })} className={inputClass}>
                                                        {AREAS.map(a => <option key={a.id} value={a.id}>{a.icone} {a.nome}</option>)}
                                                    </select>
                                                </div>
                                                <div className="col-span-2" data-dica="A função da pessoa. As sugestões são as funções desta disciplina.">
                                                    <label htmlFor="vgFuncao" className={labelClass}>Função *</label>
                                                    <input id="vgFuncao" list="funcoes-da-area" disabled={formVaga.travada} value={formVaga.dados.funcao} onChange={(ev) => setFormVaga({ ...formVaga, dados: { ...formVaga.dados, funcao: ev.target.value } })} maxLength={60} className={inputClass} placeholder="Ex.: Técnico de PA" />
                                                    <datalist id="funcoes-da-area">{(areaPorId(formVaga.dados.area)?.funcoes || []).map(f => <option key={f} value={f} />)}</datalist>
                                                </div>
                                                <div data-dica="Cachê desta vaga, por pessoa.">
                                                    <label htmlFor="vgCache" className={labelClass}>Cachê (R$)</label>
                                                    <input id="vgCache" type="number" inputMode="decimal" min="0" step="0.01" disabled={formVaga.travada} value={formVaga.dados.cache || ''} onChange={(ev) => setFormVaga({ ...formVaga, dados: { ...formVaga.dados, cache: ev.target.value === '' ? 0 : parseFloat(ev.target.value) } })} className={inputClass} placeholder="0,00" />
                                                </div>
                                                <div data-dica="Horário em que a pessoa precisa chegar.">
                                                    <label htmlFor="vgChamada" className={labelClass}>Chamada</label>
                                                    <input id="vgChamada" type="time" disabled={formVaga.travada} value={formVaga.dados.chamada || ''} onChange={(ev) => setFormVaga({ ...formVaga, dados: { ...formVaga.dados, chamada: ev.target.value } })} className={inputClass} />
                                                </div>
                                                <div data-dica="Horário previsto para terminar.">
                                                    <label htmlFor="vgFim" className={labelClass}>Até</label>
                                                    <input id="vgFim" type="time" disabled={formVaga.travada} value={formVaga.dados.hora_fim || ''} onChange={(ev) => setFormVaga({ ...formVaga, dados: { ...formVaga.dados, hora_fim: ev.target.value } })} className={inputClass} />
                                                </div>
                                                {!formVaga.id && (
                                                    <div data-dica="Quantas pessoas você precisa nesta mesma função. Cria uma vaga para cada uma.">
                                                        <label htmlFor="vgQtd" className={labelClass}>Quantas</label>
                                                        <input id="vgQtd" type="number" inputMode="numeric" min="1" max="20" value={formVaga.dados.quantidade || 1} onChange={(ev) => setFormVaga({ ...formVaga, dados: { ...formVaga.dados, quantidade: Math.max(1, Math.min(20, parseInt(ev.target.value) || 1)) } })} className={inputClass} />
                                                    </div>
                                                )}
                                                <div className="col-span-2 md:col-span-4" data-dica="O que a pessoa precisa saber: equipamento, traje, o que levar. Vai no convite.">
                                                    <label htmlFor="vgObs" className={labelClass}>Observações</label>
                                                    <input id="vgObs" value={formVaga.dados.obs || ''} onChange={(ev) => setFormVaga({ ...formVaga, dados: { ...formVaga.dados, obs: ev.target.value } })} maxLength={300} className={inputClass} placeholder="Equipamento, traje, o que levar..." />
                                                </div>
                                            </div>
                                            <div className="grid grid-cols-2 gap-2">
                                                <button type="button" onClick={salvarFormVaga} disabled={ocupado} data-dica="Grava a vaga na escala do evento." className={`bg-indigo-600 text-white disabled:opacity-60 ${botao}`}>{formVaga.id ? 'Salvar' : 'Adicionar'}</button>
                                                <button type="button" onClick={() => setFormVaga(null)} data-dica="Volta sem gravar." className={`bg-gray-100 text-gray-700 ${botao}`}>Cancelar</button>
                                            </div>
                                        </div>
                                    ) : (
                                        <button type="button" onClick={() => setFormVaga({ dados: { ...VAGA_VAZIA } })} data-dica="Acrescenta uma ou mais vagas à equipe: disciplina, função, cachê e horário de chamada." className="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-3 rounded-lg font-semibold">+ Adicionar vaga</button>
                                    )}
                                    {escala.length === 0 && !formVaga && (
                                        <div className="bg-white rounded-xl shadow-sm p-6 text-center">
                                            <p className="text-4xl">👥</p>
                                            <p className="text-sm font-bold text-gray-900 mt-2">Monte a equipe</p>
                                            <p className="text-xs text-gray-600 mt-1">Adicione as vagas por disciplina. Para cada uma, convide um contato, anote alguém de fora ou publique no Mural.</p>
                                        </div>
                                    )}
                                    {/* Quadro da equipe: uma coluna por disciplina na tela larga, uma seção por disciplina no celular */}
                                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 items-start">
                                        {areasUsadas.map(a => {
                                            const vagas = escala.filter(v => v.area === a.id);
                                            const ok = vagas.filter(v => v.status === 'confirmado').length;
                                            return (
                                                <section key={a.id} className="bg-gray-100 rounded-xl p-2.5 space-y-2">
                                                    <div className="flex items-center justify-between gap-2 px-1">
                                                        <h3 className="text-sm font-black text-gray-900">{a.icone} {a.nome}</h3>
                                                        <span data-dica="Confirmados desta disciplina, do total de vagas." className={`text-xs font-bold ${ok === vagas.length ? 'text-emerald-700' : 'text-gray-600'}`}>{ok}/{vagas.length}</span>
                                                    </div>
                                                    {vagas.map(cartaoVaga)}
                                                </section>
                                            );
                                        })}
                                    </div>
                                </>
                            )}

                            {aba === 'custos' && (
                                <div className="space-y-3">
                                    {e.orcamento > 0 && (
                                        <div className="bg-white rounded-xl shadow-sm p-3" data-dica="Quanto do orçamento da equipe já está comprometido com quem confirmou.">
                                            <div className="flex justify-between text-xs font-semibold text-gray-700 mb-1"><span>Comprometido: {brl(e.resumo.comprometido)}</span><span>Orçamento: {brl(e.orcamento)}</span></div>
                                            <div className="h-2.5 rounded-full bg-gray-200 overflow-hidden"><div className={`h-full ${e.resumo.comprometido > e.orcamento ? 'bg-red-500' : 'bg-indigo-500'}`} style={{ width: `${Math.min(100, (e.resumo.comprometido / e.orcamento) * 100)}%` }} /></div>
                                        </div>
                                    )}
                                    <div className="bg-white rounded-xl shadow-sm overflow-x-auto">
                                        <table className="w-full text-sm">
                                            <thead><tr className="text-left text-[11px] uppercase text-gray-500 border-b border-gray-200"><th className="p-2.5">Disciplina</th><th className="p-2.5 text-center">Equipe</th><th className="p-2.5 text-right">Comprometido</th><th className="p-2.5 text-right">Pago</th><th className="p-2.5 text-right">A pagar</th></tr></thead>
                                            <tbody>
                                                {areasUsadas.map(a => {
                                                    const conf = escala.filter(v => v.area === a.id && v.status === 'confirmado');
                                                    const total = conf.reduce((s, v) => s + v.cache, 0);
                                                    const pago = conf.filter(v => v.pago).reduce((s, v) => s + v.cache, 0);
                                                    return (
                                                        <tr key={a.id} className="border-b border-gray-100">
                                                            <td className="p-2.5 font-semibold text-gray-900">{a.icone} {a.nome}</td>
                                                            <td className="p-2.5 text-center text-gray-700">{conf.length}/{escala.filter(v => v.area === a.id).length}</td>
                                                            <td className="p-2.5 text-right text-gray-900">{brl(total)}</td>
                                                            <td className="p-2.5 text-right text-emerald-700">{brl(pago)}</td>
                                                            <td className={`p-2.5 text-right font-semibold ${total - pago > 0 ? 'text-amber-600' : 'text-gray-500'}`}>{brl(total - pago)}</td>
                                                        </tr>
                                                    );
                                                })}
                                                <tr className="font-black text-gray-900"><td className="p-2.5">Total</td><td className="p-2.5 text-center">{e.resumo.confirmados}/{e.resumo.vagas}</td><td className="p-2.5 text-right">{brl(e.resumo.comprometido)}</td><td className="p-2.5 text-right">{brl(e.resumo.pago)}</td><td className="p-2.5 text-right">{brl(e.resumo.a_pagar)}</td></tr>
                                            </tbody>
                                        </table>
                                    </div>
                                    <p className="text-xs text-gray-600">Entram na conta só os cachês de quem confirmou. Quem tem conta no app cobra e confirma o recebimento pela tela Trabalhos; para quem é de fora, você marca "Paguei" na vaga.</p>
                                    <div className="grid grid-cols-2 gap-2">
                                        <button type="button" onClick={onAbrirTrabalhos} data-dica="Abre a tela Trabalhos, com as cobranças recebidas e o botão para avisar que pagou." className={`${e.resumo.cobrancas > 0 ? 'bg-sky-600 text-white' : 'bg-white border border-gray-300 text-gray-800'} ${botao}`}>💼 {e.resumo.cobrancas > 0 ? `Pagar ${e.resumo.cobrancas} cobrança${e.resumo.cobrancas > 1 ? 's' : ''}` : 'Abrir Trabalhos'}</button>
                                        <button type="button" onClick={baixarPlanilha} data-dica="Baixa a escala e os custos numa planilha, para abrir no Excel." className={`bg-white border border-gray-300 text-gray-800 ${botao}`}>⬇️ Baixar planilha</button>
                                    </div>
                                </div>
                            )}

                            {aba === 'ordem' && (
                                <div className="space-y-3">
                                    <pre data-dica="Texto pronto com o horário de chamada de cada pessoa. Você pode copiar ou enviar." className="bg-white rounded-xl shadow-sm p-3 text-sm text-gray-800 whitespace-pre-wrap font-sans">{ordemDoDia(e, escala, nomeDaArea)}</pre>
                                    <button type="button" onClick={enviarOrdem} data-dica="Envia a ordem do dia pelo WhatsApp ou outro app, ou copia o texto." className="w-full bg-green-600 hover:bg-green-700 text-white py-3 rounded-lg font-semibold">📤 Enviar para a equipe</button>
                                    <p className="text-xs text-gray-600">Entram os confirmados e os convidados (marcados como "a confirmar"), por ordem de chamada. Os avisos do evento vão no fim.</p>
                                </div>
                            )}

                            {aba === 'ocorrencias' && (
                                <div className="space-y-3">
                                    <div className="bg-white rounded-xl shadow-sm p-3 space-y-2">
                                        <p className="text-sm font-bold text-gray-900">Nova ocorrência</p>
                                        <select value={novaOc.pessoa} onChange={(ev) => setNovaOc({ ...novaOc, pessoa: ev.target.value })} aria-label="De quem é a ocorrência" data-dica="Escolha a pessoa da equipe." className={inputClass}>
                                            <option value="">Escolha a pessoa...</option>
                                            {pessoas.map(p => <option key={`${p.id}-${p.nome}`} value={p.id !== null ? `id:${p.id}` : `nome:${p.nome}`}>{p.nome}</option>)}
                                        </select>
                                        <div className="flex flex-wrap gap-1.5">
                                            {(Object.keys(TIPOS_OCORRENCIA) as TipoOcorrencia[]).map(t => (
                                                <button key={t} type="button" onClick={() => setNovaOc({ ...novaOc, tipo: t })} aria-pressed={novaOc.tipo === t} data-dica={`Marca a ocorrência como ${TIPOS_OCORRENCIA[t].rotulo.toLowerCase()}.`} className={`px-2.5 py-1.5 rounded-full border-2 text-xs font-semibold ${novaOc.tipo === t ? 'bg-indigo-600 border-indigo-600 text-white' : 'bg-white border-gray-300 text-gray-700'}`}>{TIPOS_OCORRENCIA[t].icone} {TIPOS_OCORRENCIA[t].rotulo}</button>
                                            ))}
                                        </div>
                                        <input value={novaOc.texto} onChange={(ev) => setNovaOc({ ...novaOc, texto: ev.target.value })} maxLength={400} aria-label="O que aconteceu" data-dica="Descreva em poucas palavras o que aconteceu." className={inputClass} placeholder="O que aconteceu (opcional)" />
                                        <button type="button" disabled={ocupado || !novaOc.pessoa} onClick={() => fazer(() => registrarOcorrencia(e.id, { ...(novaOc.pessoa.startsWith('id:') ? { pessoa_id: parseInt(novaOc.pessoa.slice(3)) } : { pessoa_nome: novaOc.pessoa.slice(5) }), tipo: novaOc.tipo, texto: novaOc.texto.trim() }), 'Ocorrência registrada.', () => setNovaOc({ pessoa: '', tipo: 'atraso', texto: '' }))} data-dica="Guarda a ocorrência no histórico deste evento e desta pessoa." className={`w-full bg-indigo-600 text-white disabled:opacity-50 ${botao}`}>Registrar</button>
                                        <p className="text-[11px] text-gray-500">🔒 Só você vê as ocorrências. Elas formam o seu histórico com cada pessoa e não aparecem no perfil dela nem na nota pública.</p>
                                    </div>
                                    {detalhe!.ocorrencias.length === 0 ? <p className="text-sm text-gray-500 text-center py-4">Nenhuma ocorrência neste evento.</p> : detalhe!.ocorrencias.map(o => (
                                        <div key={o.id} className="bg-white rounded-xl shadow-sm p-3 flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <p className="text-sm font-bold text-gray-900"><span className={`text-[10px] font-bold px-2 py-0.5 rounded-full mr-1.5 ${TIPOS_OCORRENCIA[o.tipo].selo}`}>{TIPOS_OCORRENCIA[o.tipo].icone} {TIPOS_OCORRENCIA[o.tipo].rotulo}</span>{o.pessoa_nome}</p>
                                                {o.texto && <p className="text-sm text-gray-700 mt-1">{o.texto}</p>}
                                                <p className="text-[11px] text-gray-500 mt-0.5">{quandoFoi(o.quando)}</p>
                                            </div>
                                            <button type="button" onClick={() => fazer(() => removerOcorrencia(o.id), 'Ocorrência apagada.')} data-dica="Apaga esta ocorrência." aria-label="Apagar ocorrência" className="flex-shrink-0 text-gray-400 hover:text-red-600 text-lg leading-none px-1">×</button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </>
                    )}
                </div>
            </BaseModal>
        );
    }

    // ---------------------------------------------------------------- agenda de eventos
    return (
        <BaseModal isOpen={isOpen} onClose={onClose} title="Meus eventos" titleIcon="🎪" maxWidth="sm:max-w-6xl" applyPhoneAspectRatio={false}>
            <div className="p-4 space-y-3 bg-gray-50 min-h-full">
                {!usuario ? (
                    <EntrarNaConta motivo="Entre para montar a equipe dos seus eventos, enviar convites e acompanhar custos e pagamentos." />
                ) : (
                    <>
                        <button type="button" onClick={() => setFormEvento({ dados: { ...EVENTO_VAZIO, data: diaFiltro || '' } })} data-dica="Cria um evento. Depois você monta a equipe por disciplina e acompanha custos e pagamentos." className="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-3 rounded-lg font-semibold">+ Novo evento</button>
                        {erro && <div className="bg-red-50 border-2 border-red-300 text-red-800 rounded-lg p-3 text-sm" role="alert">🚫 {erro} <button type="button" onClick={carregarLista} data-dica="Tenta carregar de novo." className="underline font-semibold">Tentar de novo</button></div>}
                        {eventos === null && !erro && <p className="text-sm text-gray-500 text-center py-6">Carregando...</p>}
                        {eventos !== null && (
                            <div className="grid grid-cols-1 md:grid-cols-[22rem_1fr] gap-4 items-start">
                                {/* Calendário: cada dia mostra os eventos e a cor da equipe */}
                                <div className="bg-white rounded-xl shadow-sm p-3">
                                    <div className="flex items-center justify-between mb-2">
                                        <button type="button" onClick={() => setMes(new Date(mes.getFullYear(), mes.getMonth() - 1, 1))} aria-label="Mês anterior" data-dica="Mostra o mês anterior." className="w-9 h-9 rounded-full hover:bg-gray-100 text-lg font-bold text-gray-700">‹</button>
                                        <p className="text-sm font-black text-gray-900">{MESES[mes.getMonth()]} {mes.getFullYear()}</p>
                                        <button type="button" onClick={() => setMes(new Date(mes.getFullYear(), mes.getMonth() + 1, 1))} aria-label="Próximo mês" data-dica="Mostra o próximo mês." className="w-9 h-9 rounded-full hover:bg-gray-100 text-lg font-bold text-gray-700">›</button>
                                    </div>
                                    <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-gray-500 mb-1">{['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((d, i) => <span key={i}>{d}</span>)}</div>
                                    <div className="grid grid-cols-7 gap-1">
                                        {calendario.map((dia, i) => {
                                            if (!dia) return <span key={`v${i}`} />;
                                            const evs = (eventos || []).filter(ev => !ev.arquivado && cobre(ev, dia));
                                            const selecionado = diaFiltro === dia;
                                            return (
                                                <button key={dia} type="button" onClick={() => setDiaFiltro(selecionado ? null : dia)} aria-pressed={selecionado} data-dica={evs.length > 0 ? `${evs.map(ev => ev.nome).join(', ')}. Toque para ver só os eventos deste dia.` : 'Sem evento. Toque e depois em "Novo evento" para criar um neste dia.'} className={`aspect-square rounded-lg text-xs font-semibold flex flex-col items-center justify-center gap-0.5 ${selecionado ? 'bg-indigo-600 text-white' : evs.length > 0 ? 'bg-indigo-50 text-gray-900' : 'bg-gray-100 text-gray-600'} ${dia === hoje ? 'ring-2 ring-[#ffbf05]' : ''}`}>
                                                    <span>{parseInt(dia.slice(8))}</span>
                                                    {evs.length > 0 && <span className="flex gap-0.5">{evs.slice(0, 3).map(ev => <span key={ev.id} className={`w-1.5 h-1.5 rounded-full ${corDaEquipe(ev)}`} />)}</span>}
                                                </button>
                                            );
                                        })}
                                    </div>
                                    <p className="mt-2 flex flex-wrap justify-center gap-x-3 gap-y-1 text-[10px] text-gray-500">
                                        <span><span className="inline-block w-1.5 h-1.5 rounded-full bg-green-500 align-middle" /> equipe completa</span>
                                        <span><span className="inline-block w-1.5 h-1.5 rounded-full bg-yellow-400 align-middle" /> aguardando resposta</span>
                                        <span><span className="inline-block w-1.5 h-1.5 rounded-full bg-red-500 align-middle" /> vaga aberta</span>
                                    </p>
                                </div>

                                <div className="space-y-3 min-w-0">
                                    {doDia ? (
                                        <>
                                            <div className="flex items-center justify-between gap-2">
                                                <p className="text-sm font-bold text-gray-900">{formatDateBR(diaFiltro!)}</p>
                                                <button type="button" onClick={() => setDiaFiltro(null)} data-dica="Volta a mostrar todos os eventos." className="text-xs font-semibold text-indigo-600 underline">ver todos</button>
                                            </div>
                                            {doDia.length === 0 ? <p className="text-sm text-gray-500 bg-white rounded-xl shadow-sm p-4 text-center">Nenhum evento neste dia.</p> : doDia.map(cartaoEvento)}
                                        </>
                                    ) : eventos.length === 0 ? (
                                        <div className="bg-white rounded-xl shadow-sm p-6 text-center">
                                            <p className="text-4xl">🎪</p>
                                            <p className="text-sm font-bold text-gray-900 mt-2">Seu primeiro evento</p>
                                            <p className="text-xs text-gray-600 mt-1">Crie o evento, adicione as vagas por disciplina (áudio, luz, vídeo...) e escale a equipe. O painel mostra quem confirmou, quanto custa e o que falta pagar.</p>
                                        </div>
                                    ) : (
                                        <>
                                            <p className="text-xs font-bold uppercase tracking-wide text-gray-500">Próximos ({proximos.length})</p>
                                            {proximos.length === 0 ? <p className="text-sm text-gray-500 bg-white rounded-xl shadow-sm p-4 text-center">Nenhum evento marcado.</p> : proximos.map(cartaoEvento)}
                                            {passados.length > 0 && (
                                                <>
                                                    <button type="button" onClick={() => setVerPassados(!verPassados)} aria-expanded={verPassados} data-dica="Mostra ou esconde os eventos que já aconteceram." className="text-xs font-bold uppercase tracking-wide text-gray-500">Já aconteceram ({passados.length}) {verPassados ? '▴' : '▾'}</button>
                                                    {verPassados && passados.map(cartaoEvento)}
                                                </>
                                            )}
                                        </>
                                    )}
                                </div>
                            </div>
                        )}
                    </>
                )}
            </div>
        </BaseModal>
    );
};

export default EventosModal;
