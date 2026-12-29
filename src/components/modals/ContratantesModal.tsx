import React, { useMemo, useState } from 'react';
import BaseModal from './BaseModal';
import { Freela } from '../../types';
import { useLocalStorage } from '../../hooks/useLocalStorage';
import { hojeLocal } from '../../services/statusService';
import { formatDateBR, periodoFreelaTexto } from '../../services/bloqueioService';
import { whatsappNumero } from '../../services/subService';
import { ClienteCobranca, clienteLimpo } from '../../services/invoiceService';
import { useConta } from '../../contexts/ContaContext';
import { Membro, buscarMembros, mensagemDoErro } from '../../services/contaService';
import { BaixaContratante, CHAVE_NOTAS_CONTRATANTES, FichaContratante, NotasContratante, aReceberPorMes, abertoPorMes, fichasDeContratantes, freelasEmAberto, habitoDePagamento, nomeDoMes } from '../../services/contratanteService';
import { aReceberDe, quitarPorAntiguidade, temParcial } from '../../services/recebimentoService';
import { brl, mascararValor, textoDoValor, valorDoTexto } from '../../services/formatoService';

interface ContratantesModalProps {
    isOpen: boolean;
    onClose: () => void;
    freelas: Freela[];
    baixas: BaixaContratante[];
    onDarBaixa: (chave: string, nome: string, ids: string[], valor: number, data: string, mes: string | null) => void;
    onDesfazerBaixa: (id: string) => void;
    onAbrirFreela: (freela: Freela) => void;
    onProcurarNaRede?: (nome: string) => void; // só quando a Rede de contatos está disponível
    showToast: (message: string, type?: 'success' | 'error') => void;
}

const inputClass = 'w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent';
const labelClass = 'block text-sm font-medium text-gray-700 mb-1';
const STATUS: Record<string, { rotulo: string; classe: string }> = {
    pago: { rotulo: 'Pago', classe: 'bg-green-100 text-green-800' },
    pendente: { rotulo: 'Pendente', classe: 'bg-yellow-100 text-yellow-800' },
    atrasada: { rotulo: 'Atrasado', classe: 'bg-red-100 text-red-800' },
};

const Numero: React.FC<{ rotulo: string; valor: string; dica: string; cor?: string }> = ({ rotulo, valor, dica, cor = 'text-gray-900' }) => (
    <div data-dica={dica} className="bg-white rounded-xl shadow-sm p-3">
        <p className="text-[11px] text-gray-500">{rotulo}</p>
        <p className={`text-base font-bold ${cor}`}>{valor}</p>
    </div>
);

const ContratantesModal: React.FC<ContratantesModalProps> = ({ isOpen, onClose, freelas, baixas, onDarBaixa, onDesfazerBaixa, onAbrirFreela, onProcurarNaRede, showToast }) => {
    const fichas = useMemo(() => fichasDeContratantes(freelas, hojeLocal()), [freelas]);
    const [busca, setBusca] = useState('');
    const [abertaChave, setAbertaChave] = useState<string | null>(null);
    // Mesmos dados de cobrança que a invoice usa (CNPJ, responsável, contato)
    const [clientes, setClientes] = useLocalStorage<Record<string, ClienteCobranca>>('controle_freelas_clientes_cobranca', {});
    const [notas, setNotas] = useLocalStorage<Record<string, NotasContratante>>(CHAVE_NOTAS_CONTRATANTES, {});
    const [rascunho, setRascunho] = useState<{ cliente: ClienteCobranca; notas: NotasContratante } | null>(null);
    const [verTodos, setVerTodos] = useState(false);
    // Lista: por contratante ou mês a mês
    const [visao, setVisao] = useState<'contratante' | 'mes'>('contratante');
    const meses = useMemo(() => aReceberPorMes(fichas), [fichas]);
    const totalAberto = useMemo(() => fichas.reduce((s, f) => s + f.aberto, 0), [fichas]);
    const totalAtrasado = useMemo(() => fichas.reduce((s, f) => s + f.atrasado, 0), [fichas]);
    // Baixa na ficha: de tudo ou de um mês só; valor e data de quando o dinheiro entrou
    const [baixaMes, setBaixaMes] = useState<string | null>(null);
    const [baixaValor, setBaixaValor] = useState('');
    const [baixaData, setBaixaData] = useState(hojeLocal());
    const [confirmarDesfazer, setConfirmarDesfazer] = useState<string | null>(null);
    // Vínculo com um perfil da Rede: busca pelo nome e a pessoa escolhe qual é
    const { usuario, disponivel } = useConta();
    const [achados, setAchados] = useState<Membro[] | null>(null);
    const [buscando, setBuscando] = useState(false);
    const procurarPerfis = async (nome: string) => {
        setBuscando(true);
        try {
            setAchados((await buscarMembros({ q: nome })).membros);
        } catch (e) {
            showToast(mensagemDoErro(e, 'Não foi possível buscar na Rede.'), 'error');
        } finally {
            setBuscando(false);
        }
    };
    const vincular = (chave: string, membro: { id: number; nome: string } | null) => {
        const atual = notas[chave] || {};
        const novo = { ...atual, membro };
        const sem = { ...notas };
        delete sem[chave];
        setNotas(novo.whatsapp || novo.notas || novo.membro ? { ...sem, [chave]: novo } : sem);
        setRascunho(r => (r ? { ...r, notas: { ...r.notas, membro } } : r));
        setAchados(null);
        showToast(membro ? `Vinculado ao perfil de ${membro.nome} na Rede.` : 'Vínculo removido.');
    };

    const aberta: FichaContratante | null = fichas.find(f => f.chave === abertaChave) || null;

    const abrir = (f: FichaContratante, mes: string | null = null) => {
        setBaixaMes(mes);
        setBaixaValor('');
        setBaixaData(hojeLocal());
        setConfirmarDesfazer(null);
        setAbertaChave(f.chave);
        setRascunho({ cliente: clientes[f.chave] || {}, notas: notas[f.chave] || {} });
        setVerTodos(false);
        setAchados(null);
    };

    const salvar = () => {
        if (!aberta || !rascunho) return;
        if (rascunho.notas.whatsapp?.trim() && !whatsappNumero(rascunho.notas.whatsapp)) {
            showToast('WhatsApp inválido. Use o número com DDD, ex.: 11 99999-0000.', 'error');
            return;
        }
        const cliente = clienteLimpo(rascunho.cliente);
        const semCliente = { ...clientes };
        delete semCliente[aberta.chave];
        setClientes(cliente ? { ...semCliente, [aberta.chave]: cliente } : semCliente);
        const n = { whatsapp: (rascunho.notas.whatsapp || '').trim(), notas: (rascunho.notas.notas || '').trim(), membro: rascunho.notas.membro || null };
        const semNotas = { ...notas };
        delete semNotas[aberta.chave];
        setNotas(n.whatsapp || n.notas || n.membro ? { ...semNotas, [aberta.chave]: n } : semNotas);
        showToast('Ficha salva!');
    };

    if (aberta && rascunho) {
        const habito = habitoDePagamento(aberta);
        const numero = whatsappNumero(rascunho.notas.whatsapp);
        const lista = verTodos ? aberta.freelas : aberta.freelas.slice(0, 5);
        // Baixa: o que está em aberto no escopo escolhido e o que o valor digitado quita
        const mesesAbertos = abertoPorMes(aberta);
        const mesEscolhido = baixaMes && mesesAbertos.some(m => m.mes === baixaMes) ? baixaMes : null;
        const emAberto = freelasEmAberto(aberta, mesEscolhido);
        const devido = Math.round(emAberto.reduce((s, f) => s + aReceberDe(f), 0) * 100) / 100;
        const digitado = baixaValor.trim() ? valorDoTexto(baixaValor) : devido;
        const valorBaixa = Math.min(digitado, devido);
        const partes = quitarPorAntiguidade(emAberto, valorBaixa);
        const quitam = emAberto.filter(f => (partes[f.id] || 0) >= aReceberDe(f) - 0.004);
        const parcial = emAberto.find(f => partes[f.id] && (partes[f.id] || 0) < aReceberDe(f) - 0.004);
        const baixasDaqui = baixas.filter(b => b.chave === aberta.chave).sort((a, b) => b.data.localeCompare(a.data) || b.id.localeCompare(a.id));
        const darBaixa = () => {
            if (valorBaixa <= 0) { showToast('Informe o valor recebido.', 'error'); return; }
            if (!baixaData || baixaData > hojeLocal()) { showToast('A data do recebimento não pode ser no futuro.', 'error'); return; }
            onDarBaixa(aberta.chave, aberta.nome, emAberto.map(f => f.id), valorBaixa, baixaData, mesEscolhido);
            setBaixaValor('');
        };
        return (
            <BaseModal isOpen={isOpen} onClose={() => setAbertaChave(null)} title="Ficha do contratante" titleIcon="🗂️" headerGradient="from-sky-600 to-indigo-600" applyPhoneAspectRatio={false}>
                <div className="p-4 space-y-3 bg-gray-50 min-h-full">
                    <button type="button" onClick={() => setAbertaChave(null)} data-dica="Volta para a lista de contratantes." className="text-sm font-semibold text-indigo-600">← Contratantes</button>
                    <div>
                        <h2 className="text-xl font-bold text-gray-900">{aberta.nome}</h2>
                        <p className="text-xs text-gray-600">
                            {aberta.freelas.length} freela{aberta.freelas.length > 1 ? 's' : ''}
                            {aberta.ultimo ? ` • último em ${formatDateBR(aberta.ultimo)}` : ''}
                            {aberta.proximo ? ` • próximo em ${formatDateBR(aberta.proximo)}` : ''}
                        </p>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                        <Numero rotulo="Total contratado" valor={brl(aberta.total)} dica="Soma de todos os freelas que você fez para este contratante." />
                        <Numero rotulo="Ticket médio" valor={brl(aberta.ticket)} dica="Valor médio por freela com este contratante." />
                        <Numero rotulo="Já recebido" valor={brl(aberta.recebido)} dica="Soma dos freelas deste contratante que já foram pagos." cor="text-emerald-700" />
                        <Numero rotulo="A receber" valor={brl(aberta.aberto)} dica="O que este contratante ainda deve, incluindo o que está atrasado." cor={aberta.atrasado > 0 ? 'text-red-600' : 'text-amber-600'} />
                    </div>
                    {aberta.atrasado > 0 && (
                        <p className="text-sm font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg p-2">⚠️ {brl(aberta.atrasado)} já passaram do vencimento.</p>
                    )}
                    {(aberta.aberto > 0.004 || baixasDaqui.length > 0) && (
                        <div className="bg-white rounded-xl shadow-sm p-3 space-y-3">
                            <p className="text-sm font-bold text-gray-900">💵 Dar baixa no que ele deve</p>
                            {aberta.aberto > 0.004 && (
                                <>
                                    <p className="text-xs text-gray-600">Informe quanto entrou. O app quita os freelas do mais antigo para o mais novo, sem precisar de invoice.</p>
                                    <div className="flex flex-wrap gap-2" role="group" aria-label="O que entra na baixa">
                                        <button type="button" onClick={() => { setBaixaMes(null); setBaixaValor(''); }} aria-pressed={!mesEscolhido} data-dica="A baixa vale para tudo o que este contratante deve." className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${!mesEscolhido ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-gray-700 border-gray-300'}`}>Tudo • {brl(aberta.aberto)}</button>
                                        {mesesAbertos.length > 1 && mesesAbertos.map(m => (
                                            <button key={m.mes} type="button" onClick={() => { setBaixaMes(m.mes); setBaixaValor(''); }} aria-pressed={mesEscolhido === m.mes} data-dica="A baixa vale só para os freelas deste mês." className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${mesEscolhido === m.mes ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-gray-700 border-gray-300'}`}>{nomeDoMes(m.mes)} • {brl(m.aberto)}</button>
                                        ))}
                                    </div>
                                    <div className="grid grid-cols-2 gap-2">
                                        <div data-dica="Quanto o contratante pagou. Em branco, vale o total em aberto.">
                                            <label htmlFor="bxValor" className={labelClass}>Valor recebido</label>
                                            <div className="relative">
                                                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 text-sm">R$</span>
                                                <input id="bxValor" type="text" inputMode="decimal" autoComplete="off" value={baixaValor} onChange={(e) => setBaixaValor(mascararValor(e.target.value, baixaValor))} className={`${inputClass} pl-10`} placeholder={textoDoValor(devido)} />
                                            </div>
                                        </div>
                                        <div data-dica="Dia em que o dinheiro entrou. Vira a data de pagamento dos freelas quitados.">
                                            <label htmlFor="bxData" className={labelClass}>Recebido em</label>
                                            <input id="bxData" type="date" max={hojeLocal()} value={baixaData} onChange={(e) => setBaixaData(e.target.value)} className={inputClass} />
                                        </div>
                                    </div>
                                    {digitado > devido + 0.004 && <p className="text-xs text-amber-700">O valor passa do que está em aberto ({brl(devido)}). A baixa será de {brl(devido)}.</p>}
                                    {valorBaixa > 0 && (
                                        <p className="text-xs text-gray-700 bg-gray-50 rounded-lg p-2" aria-live="polite">
                                            {quitam.length > 0 ? `Quita ${quitam.length} freela${quitam.length > 1 ? 's' : ''}` : 'Não chega a quitar um freela inteiro'}
                                            {parcial ? `${quitam.length > 0 ? ' e' : ':'} abate ${brl(partes[parcial.id])} de "${parcial.descricao}" (fica faltando ${brl(aReceberDe(parcial) - partes[parcial.id])})` : ''}.
                                            {valorBaixa < devido - 0.004 ? ` Continua em aberto: ${brl(devido - valorBaixa)}.` : ''}
                                        </p>
                                    )}
                                    <button type="button" onClick={darBaixa} data-dica="Registra o recebimento e marca os freelas correspondentes como pagos." className="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-3 rounded-lg font-semibold">Dar baixa de {brl(valorBaixa)}</button>
                                </>
                            )}
                            {baixasDaqui.length > 0 && (
                                <div className="space-y-1.5">
                                    <p className="text-xs font-semibold text-gray-700">Baixas já dadas</p>
                                    {baixasDaqui.map(b => (
                                        <div key={b.id} className="flex items-center justify-between gap-2 bg-gray-50 rounded-lg px-3 py-2">
                                            <span className="min-w-0 text-xs text-gray-700">
                                                <span className="font-bold text-gray-900">{brl(b.valor)}</span> em {formatDateBR(b.data)}{b.mes ? ` • ${nomeDoMes(b.mes)}` : ''}
                                                <span className="block text-[11px] text-gray-500">{Object.keys(b.por_freela).length} freela{Object.keys(b.por_freela).length > 1 ? 's' : ''}, {b.quitados.length} quitado{b.quitados.length !== 1 ? 's' : ''}</span>
                                            </span>
                                            {confirmarDesfazer === b.id ? (
                                                <span className="flex gap-3 flex-shrink-0">
                                                    <button type="button" onClick={() => { onDesfazerBaixa(b.id); setConfirmarDesfazer(null); }} className="text-xs font-bold text-red-600 underline">Confirmar</button>
                                                    <button type="button" onClick={() => setConfirmarDesfazer(null)} className="text-xs font-semibold text-gray-500 underline">Não</button>
                                                </span>
                                            ) : (
                                                <button type="button" onClick={() => setConfirmarDesfazer(b.id)} data-dica="Desfaz esta baixa: o valor sai dos freelas e volta a constar como a receber." className="flex-shrink-0 text-xs font-semibold text-gray-600 underline">Desfazer</button>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                    {habito && <p data-dica="Calculado pelas datas de pagamento que você registrou." className="text-sm text-gray-700 bg-white rounded-xl shadow-sm p-3">⏱️ {habito}</p>}

                    <div className="bg-white rounded-xl shadow-sm p-3 space-y-3">
                        <p className="text-sm font-bold text-gray-900">Contato e anotações</p>
                        <div data-dica="Número com DDD para você chamar este contratante direto daqui.">
                            <label htmlFor="ctWhats" className={labelClass}>WhatsApp</label>
                            <input id="ctWhats" type="tel" inputMode="tel" maxLength={20} value={rascunho.notas.whatsapp || ''} onChange={(e) => setRascunho({ ...rascunho, notas: { ...rascunho.notas, whatsapp: e.target.value } })} className={inputClass} placeholder="11 99999-0000" />
                        </div>
                        <div data-dica="CNPJ ou CPF que sai na invoice deste contratante.">
                            <label htmlFor="ctDoc" className={labelClass}>CNPJ / CPF</label>
                            <input id="ctDoc" maxLength={24} value={rascunho.cliente.documento || ''} onChange={(e) => setRascunho({ ...rascunho, cliente: { ...rascunho.cliente, documento: e.target.value } })} className={inputClass} placeholder="00.000.000/0001-00" />
                        </div>
                        <div data-dica="Pessoa que cuida do pagamento. Sai na invoice como responsável.">
                            <label htmlFor="ctResp" className={labelClass}>Responsável</label>
                            <input id="ctResp" maxLength={60} value={rascunho.cliente.responsavel || ''} onChange={(e) => setRascunho({ ...rascunho, cliente: { ...rascunho.cliente, responsavel: e.target.value } })} className={inputClass} placeholder="Quem cuida do pagamento" />
                        </div>
                        <div data-dica="E-mail ou telefone do financeiro. Sai na invoice.">
                            <label htmlFor="ctContato" className={labelClass}>E-mail ou telefone do financeiro</label>
                            <input id="ctContato" maxLength={80} value={rascunho.cliente.contato || ''} onChange={(e) => setRascunho({ ...rascunho, cliente: { ...rascunho.cliente, contato: e.target.value } })} className={inputClass} placeholder="financeiro@empresa.com" />
                        </div>
                        <div data-dica="Espaço livre: como costuma pagar, com quem falar, o que combinar antes.">
                            <label htmlFor="ctNotas" className={labelClass}>Anotações</label>
                            <textarea id="ctNotas" rows={3} maxLength={600} value={rascunho.notas.notas || ''} onChange={(e) => setRascunho({ ...rascunho, notas: { ...rascunho.notas, notas: e.target.value } })} className={inputClass} placeholder="Ex.: paga em 30 dias, pede nota fiscal, falar com a Carla." />
                        </div>
                        <button type="button" onClick={salvar} data-dica="Guarda no aparelho o contato, os dados de cobrança e as anotações deste contratante." className="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-3 rounded-lg font-semibold">Salvar ficha</button>
                        <p className="text-[11px] text-gray-500">Fica só no seu aparelho. O CNPJ, o responsável e o contato do financeiro são os mesmos usados na invoice.</p>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                        {numero && (
                            <a href={`https://wa.me/${numero}`} target="_blank" rel="noopener noreferrer" data-dica="Abre uma conversa no WhatsApp com este contratante." className="text-center bg-green-600 hover:bg-green-700 text-white py-2.5 rounded-lg text-sm font-semibold">WhatsApp</a>
                        )}
                        {onProcurarNaRede && (
                            <button type="button" onClick={() => onProcurarNaRede(aberta.nome)} data-dica="Procura este nome na Rede de contatos, para ver se ele tem perfil de Parceiro no app." className={`bg-white border border-gray-300 text-gray-800 py-2.5 rounded-lg text-sm font-semibold ${numero ? '' : 'col-span-2'}`}>🤝 Procurar na Rede</button>
                        )}
                    </div>

                    {disponivel && (
                        <div className="bg-white rounded-xl shadow-sm p-3 space-y-2">
                            <p className="text-sm font-bold text-gray-900">Perfil na Rede</p>
                            {rascunho.notas.membro ? (
                                <div className="flex items-center justify-between gap-2">
                                    <p data-dica="Este contratante está ligado a um perfil da Rede de contatos." className="text-sm text-gray-800 min-w-0 truncate">🤝 {rascunho.notas.membro.nome}</p>
                                    <div className="flex gap-3 flex-shrink-0">
                                        {onProcurarNaRede && <button type="button" onClick={() => onProcurarNaRede(rascunho.notas.membro!.nome)} data-dica="Abre a Rede já com a busca por este perfil." className="text-xs font-semibold text-indigo-600 underline">ver na Rede</button>}
                                        <button type="button" onClick={() => vincular(aberta.chave, null)} data-dica="Desfaz a ligação deste contratante com o perfil da Rede." className="text-xs font-semibold text-gray-500 underline">desvincular</button>
                                    </div>
                                </div>
                            ) : !usuario ? (
                                <p className="text-xs text-gray-600">Entre na sua conta (menu "+" › Meu perfil) para ligar este contratante ao perfil dele na Rede.</p>
                            ) : (
                                <>
                                    <p className="text-xs text-gray-600">Se este contratante tem perfil de Parceiro no app, ligue os dois: os convites de trabalho dele passam a cair nesta ficha.</p>
                                    <button type="button" onClick={() => procurarPerfis(aberta.nome)} disabled={buscando} data-dica="Procura na Rede perfis com o nome deste contratante, para você escolher qual é." className="w-full bg-white border border-gray-300 text-gray-800 py-2 rounded-lg text-sm font-semibold disabled:opacity-60">
                                        {buscando ? 'Procurando...' : '🔎 Procurar o perfil dele na Rede'}
                                    </button>
                                    {achados !== null && achados.length === 0 && <p className="text-xs text-gray-500">Ninguém com esse nome aparece na Rede. Só aparece quem escolheu ser encontrado.</p>}
                                    {(achados || []).slice(0, 5).map(m => (
                                        <div key={m.id} className="flex items-center justify-between gap-2 bg-gray-50 rounded-lg px-3 py-2">
                                            <span className="min-w-0">
                                                <span className="block text-sm font-semibold text-gray-900 truncate">{m.nome}{m.verificado ? ' ✓' : ''}</span>
                                                <span className="block text-xs text-gray-500 truncate">{[m.cidade, m.uf].filter(Boolean).join(', ') || 'sem cidade'}</span>
                                            </span>
                                            <button type="button" onClick={() => vincular(aberta.chave, { id: m.id, nome: m.nome })} data-dica="Liga este contratante a este perfil da Rede." className="flex-shrink-0 bg-indigo-600 text-white px-3 py-1.5 rounded-lg text-xs font-semibold">Vincular</button>
                                        </div>
                                    ))}
                                </>
                            )}
                        </div>
                    )}

                    <div className="space-y-2">
                        <p className="text-sm font-bold text-gray-900">Freelas com este contratante</p>
                        {lista.map(f => (
                            <button key={f.id} type="button" onClick={() => onAbrirFreela(f)} data-dica="Abre os detalhes deste freela." className="w-full text-left bg-white rounded-xl shadow-sm p-3 flex items-center justify-between gap-2">
                                <span className="min-w-0">
                                    <span className="block text-sm font-semibold text-gray-900 truncate">{f.descricao}</span>
                                    <span className="block text-xs text-gray-500">{periodoFreelaTexto(f)}</span>
                                </span>
                                <span className="flex-shrink-0 text-right">
                                    <span className="block text-sm font-bold text-gray-900">{brl(f.valor)}</span>
                                    {temParcial(f) && <span className="block text-[10px] text-gray-500">falta {brl(aReceberDe(f))}</span>}
                                    <span className={`inline-block text-[10px] font-bold px-1.5 py-0.5 rounded-full ${(STATUS[f.status] || STATUS.pendente).classe}`}>{(STATUS[f.status] || STATUS.pendente).rotulo}</span>
                                </span>
                            </button>
                        ))}
                        {!verTodos && aberta.freelas.length > 5 && (
                            <button type="button" onClick={() => setVerTodos(true)} data-dica="Mostra todos os freelas deste contratante." className="w-full text-sm font-semibold text-indigo-600 py-2">Ver todos ({aberta.freelas.length})</button>
                        )}
                    </div>
                </div>
            </BaseModal>
        );
    }

    const termo = busca.trim().toLocaleLowerCase('pt-BR');
    const visiveis = termo ? fichas.filter(f => f.chave.includes(termo)) : fichas;

    return (
        <BaseModal isOpen={isOpen} onClose={onClose} title="Contratantes" titleIcon="🗂️" headerGradient="from-sky-600 to-indigo-600" applyPhoneAspectRatio={false}>
            <div className="p-4 space-y-3 bg-gray-50 min-h-full">
                {fichas.length === 0 ? (
                    <div className="bg-white rounded-xl shadow-sm p-6 text-center">
                        <p className="text-4xl">🗂️</p>
                        <p className="text-sm font-bold text-gray-900 mt-2">Nenhum contratante ainda</p>
                        <p className="text-xs text-gray-600 mt-1">Preencha o campo "Contratante" ao lançar um freela. A ficha de cada um aparece aqui, com quanto já pagou e quanto deve.</p>
                    </div>
                ) : (
                    <>
                        {fichas.length > 6 && (
                            <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar contratante" data-dica="Filtra a lista pelo nome do contratante." className={inputClass} placeholder="Buscar contratante..." />
                        )}
                        <div className="bg-white rounded-xl shadow-sm p-3" data-dica="Soma do que todos os contratantes ainda devem, de todos os meses.">
                            <p className="text-[11px] text-gray-500">Total acumulado a receber</p>
                            <p className={`text-2xl font-bold ${totalAtrasado > 0 ? 'text-red-600' : totalAberto > 0 ? 'text-amber-600' : 'text-emerald-700'}`}>{brl(totalAberto)}</p>
                            <p className="text-xs text-gray-600">
                                {totalAberto > 0.004 ? `${fichas.filter(f => f.aberto > 0.004).length} contratante${fichas.filter(f => f.aberto > 0.004).length > 1 ? 's devem' : ' deve'}${totalAtrasado > 0 ? ` • ${brl(totalAtrasado)} com atraso` : ''}` : 'Ninguém deve nada. ✓'}
                            </p>
                        </div>
                        <div className="grid grid-cols-2 gap-1 bg-gray-200 rounded-lg p-1" role="group" aria-label="Como ver a lista">
                            <button type="button" onClick={() => setVisao('contratante')} aria-pressed={visao === 'contratante'} className={`py-2 rounded-md text-sm font-semibold ${visao === 'contratante' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600'}`}>Por contratante</button>
                            <button type="button" onClick={() => setVisao('mes')} aria-pressed={visao === 'mes'} data-dica="Quem deve em cada mês, pelo mês do evento." className={`py-2 rounded-md text-sm font-semibold ${visao === 'mes' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600'}`}>Quem deve por mês</button>
                        </div>
                        {visao === 'mes' && (meses.length === 0
                            ? <p className="text-sm text-gray-500 text-center py-4">Nenhum valor em aberto.</p>
                            : meses.map((m, i) => (
                                <div key={m.mes} className="bg-white rounded-xl shadow-sm p-3 space-y-2">
                                    <div className="flex items-baseline justify-between gap-2">
                                        <p className="text-sm font-bold text-gray-900 first-letter:uppercase">{nomeDoMes(m.mes)}</p>
                                        <p className={`text-sm font-bold ${m.atrasado > 0 ? 'text-red-600' : 'text-amber-600'}`}>{brl(m.total)}</p>
                                    </div>
                                    {meses.length > 1 && <p className="text-[11px] text-gray-500 -mt-1" data-dica="Soma deste mês com os meses anteriores ainda em aberto.">acumulado até aqui: {brl(meses.slice(0, i + 1).reduce((s, x) => s + x.total, 0))}</p>}
                                    {m.devedores.filter(d => !termo || d.chave.includes(termo)).map(d => (
                                        <button key={d.chave} type="button" onClick={() => { const f = fichas.find(x => x.chave === d.chave); if (f) abrir(f, m.mes); }} data-dica="Abre a ficha deste contratante já com este mês escolhido para dar baixa." className="w-full text-left flex items-center justify-between gap-2 bg-gray-50 rounded-lg px-3 py-2">
                                            <span className="min-w-0">
                                                <span className="block text-sm font-semibold text-gray-900 truncate">{d.nome}</span>
                                                <span className="block text-[11px] text-gray-500">{d.freelas} freela{d.freelas > 1 ? 's' : ''}{d.atrasado > 0 ? ' • com atraso' : ''}</span>
                                            </span>
                                            <span className="flex-shrink-0 text-right">
                                                <span className={`block text-sm font-bold ${d.atrasado > 0 ? 'text-red-600' : 'text-gray-900'}`}>{brl(d.aberto)}</span>
                                                <span className="block text-[11px] font-semibold text-emerald-700">dar baixa ›</span>
                                            </span>
                                        </button>
                                    ))}
                                </div>
                            )))}
                        {visao === 'contratante' && <p className="text-xs text-gray-500">{fichas.length} contratante{fichas.length > 1 ? 's' : ''} • quem deve mais aparece primeiro</p>}
                        {visao === 'contratante' && visiveis.map(f => (
                            <button key={f.chave} type="button" onClick={() => abrir(f)} data-dica="Abre a ficha deste contratante: totais, como costuma pagar, contato e anotações." className="w-full text-left bg-white rounded-xl shadow-sm p-3 flex items-center justify-between gap-3">
                                <span className="min-w-0">
                                    <span className="block text-sm font-bold text-gray-900 truncate">{f.nome}</span>
                                    <span className="block text-xs text-gray-500">{f.freelas.length} freela{f.freelas.length > 1 ? 's' : ''} • {brl(f.total)}</span>
                                </span>
                                <span className="flex-shrink-0 text-right">
                                    {f.aberto > 0 ? (
                                        <>
                                            <span className={`block text-sm font-bold ${f.atrasado > 0 ? 'text-red-600' : 'text-amber-600'}`}>{brl(f.aberto)}</span>
                                            <span className="block text-[11px] text-gray-500">{f.atrasado > 0 ? 'com atraso' : 'a receber'}</span>
                                        </>
                                    ) : (
                                        <span className="text-xs font-semibold text-emerald-700">em dia ✓</span>
                                    )}
                                </span>
                            </button>
                        ))}
                        {visao === 'contratante' && visiveis.length === 0 && <p className="text-sm text-gray-500 text-center py-4">Nenhum contratante com esse nome.</p>}
                    </>
                )}
            </div>
        </BaseModal>
    );
};

export default ContratantesModal;
