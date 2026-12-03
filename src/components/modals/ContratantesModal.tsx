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
import { CHAVE_NOTAS_CONTRATANTES, FichaContratante, NotasContratante, fichasDeContratantes, habitoDePagamento } from '../../services/contratanteService';
import { brl } from '../../services/formatoService';

interface ContratantesModalProps {
    isOpen: boolean;
    onClose: () => void;
    freelas: Freela[];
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

const ContratantesModal: React.FC<ContratantesModalProps> = ({ isOpen, onClose, freelas, onAbrirFreela, onProcurarNaRede, showToast }) => {
    const fichas = useMemo(() => fichasDeContratantes(freelas, hojeLocal()), [freelas]);
    const [busca, setBusca] = useState('');
    const [abertaChave, setAbertaChave] = useState<string | null>(null);
    // Mesmos dados de cobrança que a invoice usa (CNPJ, responsável, contato)
    const [clientes, setClientes] = useLocalStorage<Record<string, ClienteCobranca>>('controle_freelas_clientes_cobranca', {});
    const [notas, setNotas] = useLocalStorage<Record<string, NotasContratante>>(CHAVE_NOTAS_CONTRATANTES, {});
    const [rascunho, setRascunho] = useState<{ cliente: ClienteCobranca; notas: NotasContratante } | null>(null);
    const [verTodos, setVerTodos] = useState(false);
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

    const abrir = (f: FichaContratante) => {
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
                        <p className="text-xs text-gray-500">{fichas.length} contratante{fichas.length > 1 ? 's' : ''} • quem deve mais aparece primeiro</p>
                        {visiveis.map(f => (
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
                        {visiveis.length === 0 && <p className="text-sm text-gray-500 text-center py-4">Nenhum contratante com esse nome.</p>}
                    </>
                )}
            </div>
        </BaseModal>
    );
};

export default ContratantesModal;
