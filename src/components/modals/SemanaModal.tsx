import React, { useMemo, useState } from 'react';
import BaseModal from './BaseModal';
import { Bloqueio, Compromisso, Freela } from '../../types';
import { addDays, formatShortBR, iconeBloqueio, isMultiDay, rotuloBloqueio } from '../../services/bloqueioService';
import { hojeLocal } from '../../services/statusService';
import { diasDaSemana } from '../../services/lembreteService';
import { brl } from '../../services/formatoService';
import { aReceberDe } from '../../services/recebimentoService';

interface SemanaModalProps {
    isOpen: boolean;
    onClose: () => void;
    freelas: Freela[];
    bloqueios: Bloqueio[];
    compromissos: Compromisso[];
    onAbrirFreela: (freela: Freela) => void;
    onNovoFreela: (data: string) => void;
}

const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

const SemanaModal: React.FC<SemanaModalProps> = ({ isOpen, onClose, freelas, bloqueios, compromissos, onAbrirFreela, onNovoFreela }) => {
    const hoje = hojeLocal();
    const [inicio, setInicio] = useState(hoje);
    const dias = useMemo(() => diasDaSemana(inicio, freelas, bloqueios, compromissos), [inicio, freelas, bloqueios, compromissos]);

    const resumo = useMemo(() => {
        const ids = new Set<string>();
        let valor = 0;
        dias.forEach(d => [...d.freelas, ...d.comSub, ...d.entregas].forEach(f => { if (!ids.has(f.id)) { ids.add(f.id); valor += f.valor; } }));
        const aVencer = dias.reduce((s, d) => s + d.vencimentos.reduce((t, f) => t + aReceberDe(f), 0), 0);
        return { trabalhos: ids.size, valor, aVencer, livres: dias.filter(d => d.livre).length };
    }, [dias]);

    const botaoFreela = (f: Freela, selo: string, classe: string) => (
        <button key={`${selo}${f.id}`} type="button" onClick={() => onAbrirFreela(f)} data-dica="Abre os detalhes deste freela." className="w-full text-left flex items-center justify-between gap-2 bg-gray-50 hover:bg-gray-100 rounded-lg px-3 py-2">
            <span className="min-w-0">
                <span className="block text-sm font-semibold text-gray-900 truncate">{f.descricao}</span>
                <span className="block text-xs text-gray-500 truncate">
                    <span className={`font-bold ${classe}`}>{selo}</span>
                    {[f.local, f.contratante].filter(Boolean).length > 0 ? ` • ${[f.local, f.contratante].filter(Boolean).join(' • ')}` : ''}
                </span>
            </span>
            <span className="flex-shrink-0 text-sm font-bold text-gray-900">{brl(f.valor)}</span>
        </button>
    );

    return (
        <BaseModal isOpen={isOpen} onClose={onClose} title="Minha semana" titleIcon="🗓️" headerGradient="from-indigo-600 to-blue-600" applyPhoneAspectRatio={false}>
            <div className="p-4 space-y-3 bg-gray-50 min-h-full">
                <div className="flex items-center justify-between gap-2">
                    <button type="button" onClick={() => setInicio(addDays(inicio, -7))} data-dica="Mostra os sete dias anteriores." aria-label="Semana anterior" className="w-11 h-11 rounded-full bg-white shadow-sm text-lg font-bold text-gray-700">‹</button>
                    <div className="text-center">
                        <p className="text-sm font-bold text-gray-900">{formatShortBR(inicio)} a {formatShortBR(addDays(inicio, 6))}</p>
                        {inicio !== hoje && <button type="button" onClick={() => setInicio(hoje)} data-dica="Volta para os próximos sete dias a partir de hoje." className="text-xs font-semibold text-indigo-600 underline">voltar para hoje</button>}
                    </div>
                    <button type="button" onClick={() => setInicio(addDays(inicio, 7))} data-dica="Mostra os sete dias seguintes." aria-label="Próxima semana" className="w-11 h-11 rounded-full bg-white shadow-sm text-lg font-bold text-gray-700">›</button>
                </div>

                <div data-dica="Resumo destes sete dias: quantos trabalhos, quanto somam e quanto tem para receber." className="bg-white rounded-xl shadow-sm p-3 grid grid-cols-3 gap-2 text-center">
                    <div><p className="text-lg font-bold text-gray-900">{resumo.trabalhos}</p><p className="text-[11px] text-gray-500">trabalho{resumo.trabalhos !== 1 ? 's' : ''}</p></div>
                    <div><p className="text-lg font-bold text-indigo-700">{brl(resumo.valor)}</p><p className="text-[11px] text-gray-500">em cachês</p></div>
                    <div><p className="text-lg font-bold text-amber-600">{brl(resumo.aVencer)}</p><p className="text-[11px] text-gray-500">vence no período</p></div>
                </div>

                {dias.map(d => {
                    const dataObj = new Date(d.data + 'T00:00:00');
                    const ehHoje = d.data === hoje;
                    return (
                        <section key={d.data} className={`bg-white rounded-xl shadow-sm p-3 space-y-2 ${ehHoje ? 'ring-2 ring-indigo-500' : ''}`}>
                            <div className="flex items-center justify-between gap-2">
                                <h3 className="text-sm font-bold text-gray-900">
                                    {DIAS[dataObj.getDay()]}, {formatShortBR(d.data)}
                                    {ehHoje && <span className="ml-2 text-[10px] font-bold bg-indigo-600 text-white px-1.5 py-0.5 rounded-full align-middle">HOJE</span>}
                                </h3>
                                {!d.bloqueio && (
                                    <button type="button" onClick={() => onNovoFreela(d.data)} data-dica="Abre o formulário para cadastrar um freela neste dia." aria-label={`Novo freela em ${formatShortBR(d.data)}`} className="text-xs font-semibold text-indigo-600">+ freela</button>
                                )}
                            </div>
                            {d.bloqueio && <p className="text-sm text-gray-700 bg-gray-100 rounded-lg px-3 py-2">{iconeBloqueio(d.bloqueio)} {rotuloBloqueio(d.bloqueio)}</p>}
                            {d.freelas.map(f => botaoFreela(f, isMultiDay(f) ? '🎪 festival' : f.horario_inicio ? `${f.horario_inicio}${f.horario_fim ? `–${f.horario_fim}` : ''}` : 'sem horário', 'text-indigo-700'))}
                            {d.comSub.map(f => botaoFreela(f, `🔁 sub: ${f.sub!.nome}`, 'text-teal-700'))}
                            {d.entregas.map(f => botaoFreela(f, f.entrega?.entregue ? '📦 entregue' : `📦 entregar${f.entrega?.hora ? ` até ${f.entrega.hora}` : ''}`, f.entrega?.entregue ? 'text-gray-500' : 'text-orange-600'))}
                            {d.compromissos.map(c => (
                                <p key={c.id} data-dica="Compromisso sem cachê que você trouxe do Mural." className="text-sm text-gray-800 bg-purple-50 rounded-lg px-3 py-2 truncate">📌 {c.hora ? `${c.hora} • ` : ''}{c.titulo}</p>
                            ))}
                            {d.vencimentos.map(f => (
                                <button key={`v${f.id}`} type="button" onClick={() => onAbrirFreela(f)} data-dica="Pagamento combinado para este dia e ainda não recebido. Toque para abrir o freela." className="w-full text-left text-sm text-amber-800 bg-amber-50 rounded-lg px-3 py-2 truncate">
                                    💰 Vence {brl(aReceberDe(f))} • {f.contratante || f.descricao}
                                </button>
                            ))}
                            {d.livre && d.vencimentos.length === 0 && <p className="text-xs text-gray-400">Dia livre</p>}
                        </section>
                    );
                })}
                <p className="text-center text-[11px] text-gray-500">{resumo.livres} dia{resumo.livres !== 1 ? 's' : ''} livre{resumo.livres !== 1 ? 's' : ''} neste período</p>
            </div>
        </BaseModal>
    );
};

export default SemanaModal;
