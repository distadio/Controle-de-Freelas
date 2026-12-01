import React from 'react';
import { Freela } from '../../types';
import BaseModal from './BaseModal';
import { isMultiDay, daysBetween } from '../../services/bloqueioService';
import { repasseSub, liquidoFreela, alternarPagamentoSub, whatsappNumero, totalDespesas } from '../../services/subService';
import { prazoEntrega, alternarEntregue, CORES_URGENCIA } from '../../services/entregaService';
import { rotuloCategoria, rotuloTipoServico } from '../../services/rotuloService';
import { brl as formatCurrency } from '../../services/formatoService';
import { recebidoDe, aReceberDe, temParcial, aplicarBaixa } from '../../services/recebimentoService';
import { useLocalStorage } from '../../hooks/useLocalStorage';
import { CHAVE_FAVORITOS, Favorito, favoritoDe, guardarFavorito } from '../../services/favoritoService';
import { hojeLocal } from '../../services/statusService';
import { compartilharTexto } from '../../services/nativoService';

interface FreelaDetailsModalProps {
    isOpen: boolean;
    onClose: () => void;
    freela: Freela;
    onEdit: (freela: Freela) => void;
    onDelete: (id: string) => void;
    onTogglePayment: (freela: Freela) => void;
    onDuplicate: (freela: Freela) => void;
    onUpdate: (freela: Freela) => void;
}

const DetailItem: React.FC<{ label: string; value: React.ReactNode }> = ({ label, value }) => (
    <div data-dica={`Informação do freela: ${label.toLowerCase()}.`}>
        <span className="font-semibold text-gray-600">{label}:</span>
        <span className="text-gray-800 ml-2">{value}</span>
    </div>
);

const FreelaDetailsModal: React.FC<FreelaDetailsModalProps> = ({ isOpen, onClose, freela, onEdit, onDelete, onTogglePayment, onDuplicate, onUpdate }) => {
    const [confirmDelete, setConfirmDelete] = React.useState(false);
    const [copied, setCopied] = React.useState(false);
    // Favoritar direto daqui: o freela vira modelo para os próximos
    const [favoritos, setFavoritos] = useLocalStorage<Favorito[]>(CHAVE_FAVORITOS, []);
    const [favoritado, setFavoritado] = React.useState(false);
    const favoritar = () => {
        setFavoritos(guardarFavorito(favoritos, favoritoDe(freela, freela.descricao)));
        setFavoritado(true);
        setTimeout(() => setFavoritado(false), 2500);
    };
    // Baixa parcial neste freela (sem invoice): recebi só uma parte do cachê
    const [parteAberta, setParteAberta] = React.useState(false);
    const [valorParte, setValorParte] = React.useState('');
    const [dataParte, setDataParte] = React.useState(hojeLocal());
    const valorDigitado = Math.round((parseFloat(valorParte.replace(',', '.')) || 0) * 100) / 100;
    const parteValida = valorDigitado > 0 && valorDigitado <= aReceberDe(freela) + 0.004;
    const receberParte = () => {
        if (!parteValida) return;
        onUpdate(aplicarBaixa([freela], [freela.id], valorDigitado, dataParte || hojeLocal()).freelas[0]);
        setParteAberta(false);
        setValorParte('');
    };
    const zerarParte = () => onUpdate({ ...freela, valor_recebido: null, recebido_em: null, updated_at: new Date().toISOString() });

    const formatDate = (dateString?: string | null) => dateString ? new Date(dateString + 'T00:00:00').toLocaleDateString('pt-BR') : '-';
    const festival = isMultiDay(freela);
    const periodo = festival
        ? `${formatDate(freela.data_evento)} a ${formatDate(freela.data_fim)} (${daysBetween(freela.data_evento, freela.data_fim!) + 1} dias)`
        : formatDate(freela.data_evento);

    // Linha de data das mensagens: horário do evento ou prazo de entrega
    const quandoTexto = freela.entrega
        ? `📦 Entrega: ${periodo}${freela.entrega.hora ? ` até ${freela.entrega.hora}` : ''}`
        : `📅 ${periodo}${freela.horario_inicio ? ` • ${freela.horario_inicio}${freela.horario_fim ? ` às ${freela.horario_fim}` : ''}${festival ? ' (diário)' : ''}` : ''}`;

    // Compartilhamento nativo (WhatsApp etc.) com fallback para copiar
    const handleShare = async () => {
        const linhas = [
            `🎭 *${freela.descricao}*`,
            quandoTexto,
        ];
        if (freela.local) linhas.push(`📍 ${freela.local}`);
        if (freela.contratante) linhas.push(`👤 ${freela.contratante}`);
        linhas.push(`💰 ${formatCurrency(freela.valor)}`);
        linhas.push(freela.status === 'pago'
            ? `✅ Pago${freela.data_pagamento ? ` em ${formatDate(freela.data_pagamento)}` : ''}`
            : `⏳ Pagamento pendente${freela.data_vencimento ? ` (vence ${formatDate(freela.data_vencimento)})` : ''}`);
        if (freela.observacoes) linhas.push(`📝 ${freela.observacoes}`);
        linhas.push('', '_Gerado pelo Controle & Freela_');
        const texto = linhas.join('\n');

        if (await compartilharTexto(freela.descricao, texto)) return;
        if (navigator.share) {
            try {
                await navigator.share({ title: freela.descricao, text: texto });
            } catch { /* usuário cancelou */ }
        } else {
            try {
                await navigator.clipboard.writeText(texto);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
            } catch { /* clipboard indisponível */ }
        }
    };

    // Manda ao sub os dados do trabalho com o valor do repasse (não o cachê cheio)
    const handleEnviarAoSub = async () => {
        if (!freela.sub) return;
        const categoria = rotuloCategoria(freela.categoria, freela.categoria_customizada);
        const linhas = [
            `Olá, ${freela.sub.nome}! Seguem os dados do freela:`,
            '',
            `🎭 *${freela.descricao}*`,
            quandoTexto,
        ];
        if (freela.local) linhas.push(`📍 ${freela.local}`);
        linhas.push(`🎛️ Função: ${categoria}`);
        linhas.push(`💰 Seu cachê: ${formatCurrency(repasseSub(freela))}`);
        if (freela.observacoes) linhas.push(`📝 ${freela.observacoes}`);
        const texto = linhas.join('\n');

        const numero = whatsappNumero(freela.sub.contato);
        if (numero) {
            window.open(`https://wa.me/${numero}?text=${encodeURIComponent(texto)}`, '_blank', 'noopener');
            return;
        }
        if (await compartilharTexto(freela.descricao, texto)) return;
        if (navigator.share) {
            try { await navigator.share({ title: freela.descricao, text: texto }); } catch { /* cancelado */ }
            return;
        }
        try {
            await navigator.clipboard.writeText(texto);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch { /* clipboard indisponível */ }
    };

    const statusInfo = {
        pago: { badge: 'status-paid', text: 'Pago', button: 'Marcar como Pendente', btnClass: 'bg-yellow-500 hover:bg-yellow-600' },
        pendente: { badge: 'status-pending', text: 'Pendente', button: 'Marcar como Pago', btnClass: 'bg-green-500 hover:bg-green-600' },
        atrasada: { badge: 'status-overdue', text: 'Atrasado', button: 'Marcar como Pago', btnClass: 'bg-green-500 hover:bg-green-600' }
    }[freela.status] || { badge: 'status-pending', text: 'Pendente', button: 'Marcar como Pago', btnClass: 'bg-green-500 hover:bg-green-600' };

    const handleDeleteClick = () => {
        if (confirmDelete) {
            onDelete(freela.id);
        } else {
            setConfirmDelete(true);
            setTimeout(() => setConfirmDelete(false), 3000);
        }
    };

    return (
        <BaseModal isOpen={isOpen} onClose={onClose} title="Detalhes do Freela">
            <div className="p-6 space-y-6">
                <div>
                    <p className="text-sm text-gray-500 mb-1">{periodo}</p>
                    {festival && (
                        <span data-dica="Freela de vários dias com um cachê único para o período todo." className="inline-block mb-2 px-2 py-0.5 text-xs font-bold rounded-full bg-violet-100 text-violet-800">🎪 Festival / cachê único</span>
                    )}
                    <h2 className="text-2xl font-bold text-gray-900 mb-2">{freela.descricao}</h2>
                    <p data-dica="Valor do cachê deste freela." className="text-3xl font-bold text-blue-600">{formatCurrency(freela.valor)}</p>
                    {temParcial(freela) && (
                        <p data-dica="Parte do cachê que já entrou. O freela segue em aberto até completar." className="mt-1 text-sm font-semibold text-sky-700">
                            Recebido {formatCurrency(recebidoDe(freela))}{freela.recebido_em ? ` em ${formatDate(freela.recebido_em).slice(0, 5)}` : ''} • falta {formatCurrency(aReceberDe(freela))}
                        </p>
                    )}
                </div>

                <div className="flex items-center justify-between">
                    <div>
                        <p className="text-sm text-gray-500 mb-1">Status</p>
                        <span data-dica="Situação do pagamento deste freela." className={`inline-block px-3 py-1 text-sm font-semibold rounded-full ${statusInfo.badge === 'status-paid' ? 'bg-green-100 text-green-800' : statusInfo.badge === 'status-pending' ? 'bg-yellow-100 text-yellow-800' : 'bg-red-100 text-red-800'}`}>{statusInfo.text}</span>
                    </div>
                    <button onClick={() => onTogglePayment(freela)} data-dica={freela.status === 'pago' ? 'Volta este freela para pendente, como se ainda não tivesse sido pago.' : 'Marca este freela como pago, com a data de hoje.'} className={`text-white px-4 py-2 rounded-lg transition-colors text-sm font-semibold ${statusInfo.btnClass}`}>
                        {statusInfo.button}
                    </button>
                </div>

                {freela.status !== 'pago' && (
                    parteAberta ? (
                        <div className="bg-sky-50 border-2 border-sky-200 rounded-lg p-3 space-y-2">
                            <p className="text-sm font-bold text-gray-900">Recebi uma parte</p>
                            <div className="grid grid-cols-2 gap-2">
                                <label className="block text-xs text-gray-700" data-dica="Quanto entrou agora. O freela continua em aberto até completar o cachê.">
                                    Valor (falta {formatCurrency(aReceberDe(freela))})
                                    <input type="number" inputMode="decimal" min="0" step="0.01" value={valorParte} onChange={(e) => setValorParte(e.target.value)} className="w-full mt-1 p-2 border border-sky-300 rounded-lg text-sm" placeholder="0,00" autoFocus />
                                </label>
                                <label className="block text-xs text-gray-700" data-dica="O dia em que essa parte entrou.">
                                    Data
                                    <input type="date" value={dataParte} max={hojeLocal()} onChange={(e) => setDataParte(e.target.value)} className="w-full mt-1 p-2 border border-sky-300 rounded-lg text-sm" />
                                </label>
                            </div>
                            {valorDigitado > aReceberDe(freela) + 0.004 && <p className="text-xs font-semibold text-red-700">O valor é maior do que falta receber.</p>}
                            {parteValida && <p className="text-xs text-gray-600">{valorDigitado >= aReceberDe(freela) - 0.004 ? 'Com isso o freela fica pago.' : `Depois disso ainda falta ${formatCurrency(aReceberDe(freela) - valorDigitado)}.`}</p>}
                            <div className="grid grid-cols-2 gap-2">
                                <button onClick={receberParte} disabled={!parteValida} data-dica="Anota essa parte como recebida." className="bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white py-2 rounded-lg text-sm font-semibold">Confirmar</button>
                                <button onClick={() => setParteAberta(false)} data-dica="Volta sem anotar nada." className="bg-gray-100 text-gray-700 py-2 rounded-lg text-sm font-semibold">Voltar</button>
                            </div>
                        </div>
                    ) : (
                        <div className="flex items-center justify-between gap-3 -mt-3">
                            <button onClick={() => setParteAberta(true)} data-dica="O contratante pagou só uma parte do cachê? Anote o valor: o freela segue em aberto pelo que falta." className="text-sm font-semibold text-sky-700 underline">Recebi só uma parte</button>
                            {temParcial(freela) && <button onClick={zerarParte} data-dica="Apaga a parte anotada como recebida; o freela volta a constar inteiro como a receber." className="text-xs font-semibold text-gray-500 underline">zerar o recebido</button>}
                        </div>
                    )
                )}

                {freela.entrega && (() => {
                    const prazo = prazoEntrega(freela);
                    const entregue = freela.entrega.entregue;
                    return (
                        <div className="bg-orange-50 border-2 border-orange-200 rounded-lg p-4 space-y-3">
                            <div className="flex items-start justify-between gap-2">
                                <div>
                                    <p className="text-xs font-bold uppercase text-orange-700">📦 Prazo de entrega</p>
                                    <p className="text-lg font-bold text-gray-900">
                                        {formatDate(freela.data_evento)}{freela.entrega.hora ? ` até ${freela.entrega.hora}` : ''}
                                    </p>
                                </div>
                                <span data-dica={entregue ? 'O trabalho já foi entregue.' : 'Quanto tempo falta para o prazo de entrega.'} className={`flex-shrink-0 whitespace-nowrap px-2 py-1 text-xs font-semibold rounded-full ${entregue ? 'bg-green-100 text-green-800' : CORES_URGENCIA[prazo.urgencia]}`}>
                                    {entregue ? `Entregue${freela.entrega.data_entregue ? ` ${formatDate(freela.entrega.data_entregue).slice(0, 5)}` : ''}` : prazo.curto}
                                </span>
                            </div>
                            <button
                                onClick={() => onUpdate(alternarEntregue(freela))}
                                data-dica={entregue ? 'Volta o trabalho para não entregue.' : 'Avisa que você já entregou o trabalho.'}
                                className={`w-full py-2 rounded-lg text-sm font-semibold transition-colors ${entregue ? 'bg-gray-100 text-gray-700 hover:bg-gray-200' : 'bg-orange-500 text-white hover:bg-orange-600'}`}
                            >
                                {entregue ? 'Desfazer entrega' : '✅ Marcar como entregue'}
                            </button>
                        </div>
                    );
                })()}

                {totalDespesas(freela) > 0 && (
                    <div className="bg-rose-50 border-2 border-rose-200 rounded-lg p-4 space-y-2">
                        <p className="text-xs font-bold uppercase text-rose-700">🧾 Despesas deste freela</p>
                        <ul className="text-sm text-gray-800 space-y-1">
                            {(freela.despesas || []).map((d, i) => (
                                <li key={i} className="flex justify-between gap-2"><span className="truncate">{d.descricao}</span><span className="font-semibold flex-shrink-0">− {formatCurrency(d.valor)}</span></li>
                            ))}
                        </ul>
                        <div data-dica="Cachê menos as despesas (e menos o repasse ao sub, se houver)." className="flex justify-between gap-2 border-t border-rose-200 pt-2 text-sm">
                            <span className="font-bold text-gray-900">Sobra para você</span>
                            <span className={`font-bold ${liquidoFreela(freela) < 0 ? 'text-red-600' : 'text-emerald-700'}`}>{formatCurrency(liquidoFreela(freela))}</span>
                        </div>
                    </div>
                )}

                {freela.sub && (
                    <div className="bg-teal-50 border-2 border-teal-200 rounded-lg p-4 space-y-3">
                        <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                                <p className="text-xs font-bold uppercase text-teal-700">🔁 Sub no seu lugar</p>
                                <p className="text-lg font-bold text-gray-900 truncate">{freela.sub.nome}</p>
                                {freela.sub.contato && <p className="text-xs text-gray-600">{freela.sub.contato}</p>}
                            </div>
                            <span data-dica="Mostra se você já pagou o sub que foi no seu lugar." className={`flex-shrink-0 px-2 py-1 text-xs font-semibold rounded-full ${freela.sub.pago ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800'}`}>
                                {freela.sub.pago ? `Sub pago${freela.sub.data_pagamento ? ` ${formatDate(freela.sub.data_pagamento).slice(0, 5)}` : ''}` : 'A pagar ao sub'}
                            </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-sm">
                            <div data-dica="Valor que você paga ao sub por este freela." className="bg-white rounded-lg p-2">
                                <p className="text-[11px] text-gray-500">Repasse{freela.sub.integral ? ' (integral)' : ''}</p>
                                <p className="font-bold text-gray-900">{formatCurrency(repasseSub(freela))}</p>
                            </div>
                            <div data-dica="O que sobra para você depois de pagar o sub e as despesas." className="bg-white rounded-lg p-2">
                                <p className="text-[11px] text-gray-500">Você fica com</p>
                                <p className={`font-bold ${liquidoFreela(freela) < 0 ? 'text-red-600' : 'text-gray-900'}`}>{formatCurrency(liquidoFreela(freela))}</p>
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <button
                                onClick={() => onUpdate(alternarPagamentoSub(freela))}
                                data-dica={freela.sub.pago ? 'Desfaz a marcação de que você pagou o sub.' : 'Marca que você já pagou o sub.'}
                                className={`py-2 rounded-lg text-sm font-semibold transition-colors ${freela.sub.pago ? 'bg-gray-100 text-gray-700 hover:bg-gray-200' : 'bg-teal-600 text-white hover:bg-teal-700'}`}
                            >
                                {freela.sub.pago ? 'Desmarcar pgto' : '✅ Paguei o sub'}
                            </button>
                            <button onClick={handleEnviarAoSub} data-dica="Manda ao sub os dados do trabalho e o valor que ele vai receber." className="py-2 rounded-lg text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700 transition-colors">
                                {copied ? 'Copiado!' : '📲 Enviar ao sub'}
                            </button>
                        </div>
                    </div>
                )}

                <div className="space-y-3 text-sm border-t border-gray-200 pt-4">
                    {(freela.horario_inicio || freela.horario_fim) && <DetailItem label="Horário" value={`${freela.horario_inicio || ''} - ${freela.horario_fim || ''}`} />}
                    {freela.data_vencimento && <DetailItem label="Vencimento" value={formatDate(freela.data_vencimento)} />}
                    {freela.status === 'pago' && (
                        <div data-dica="Data em que você recebeu este pagamento. Toque para mudar." className="flex items-center gap-2">
                            <span className="font-semibold text-gray-600">Pago em:</span>
                            <input
                                type="date"
                                value={freela.data_pagamento || ''}
                                onChange={(e) => onUpdate({ ...freela, data_pagamento: e.target.value || null, updated_at: new Date().toISOString() })}
                                className="border border-gray-300 rounded-lg px-2 py-1 text-sm focus:ring-2 focus:ring-blue-500"
                            />
                        </div>
                    )}
                    {freela.tipo_servico && <DetailItem label="Tipo" value={rotuloTipoServico(freela.tipo_servico)} />}
                    {freela.categoria && <DetailItem label="Categoria" value={rotuloCategoria(freela.categoria, freela.categoria_customizada)} />}
                    {freela.local && <DetailItem label="Local" value={freela.local} />}
                    {freela.contratante && <DetailItem label="Contratante" value={freela.contratante} />}
                    {freela.observacoes && <DetailItem label="Observações" value={<p className="italic text-gray-700 normal-case">{freela.observacoes}</p>} />}
                    {freela.declara_mei && <div data-dica="Este valor entra na soma que você declara como MEI." className="bg-blue-50 border border-blue-200 rounded p-2 mt-2"><span className="font-semibold text-blue-700">✓ Declarado como MEI</span></div>}
                </div>

                <div className="grid grid-cols-2 gap-3 pt-4 border-t border-gray-200">
                    <button onClick={handleShare} data-dica="Compartilha os dados deste freela por WhatsApp ou copia o texto." className="bg-emerald-600 text-white py-2.5 rounded-lg hover:bg-emerald-700 transition-colors font-semibold flex items-center justify-center gap-2">
                        <span>📤</span> {copied ? 'Copiado!' : 'Compartilhar'}
                    </button>
                    <button onClick={() => onDuplicate(freela)} data-dica="Cria um novo freela copiando os dados deste." className="bg-indigo-600 text-white py-2.5 rounded-lg hover:bg-indigo-700 transition-colors font-semibold flex items-center justify-center gap-2">
                        <span>📄</span> Duplicar
                    </button>
                    <button onClick={favoritar} data-dica="Guarda este freela como favorito: na próxima vez o formulário já vem preenchido com local, contratante, horário e cachê." className="col-span-2 bg-amber-400 text-black py-2.5 rounded-lg hover:bg-amber-500 transition-colors font-semibold flex items-center justify-center gap-2">
                        <span>⭐</span> {favoritado ? 'Salvo nos favoritos!' : 'Favoritar'}
                    </button>
                    <button onClick={() => onEdit(freela)} data-dica="Abre o formulário para mudar os dados deste freela." className="bg-gray-100 text-gray-700 py-2.5 rounded-lg hover:bg-gray-200 transition-colors font-semibold">Editar</button>
                    <button onClick={handleDeleteClick} data-dica={confirmDelete ? 'Toque de novo para apagar este freela de vez.' : 'Apaga este freela. Pede uma segunda confirmação.'} className={`text-white py-2.5 rounded-lg transition-colors font-semibold ${confirmDelete ? 'bg-red-700 hover:bg-red-800' : 'bg-red-500 hover:bg-red-600'}`}>
                        {confirmDelete ? 'Confirmar?' : 'Excluir'}
                    </button>
                </div>
            </div>
        </BaseModal>
    );
};

export default FreelaDetailsModal;