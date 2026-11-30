import React from 'react';
import { Compromisso, Freela } from '../../types';
import BaseModal from './BaseModal';
import FreelaCard from '../FreelaCard';
import { isMultiDay, formatDateBR } from '../../services/bloqueioService';

interface DayFreelasModalProps {
    isOpen: boolean;
    onClose: () => void;
    date: string; // YYYY-MM-DD
    freelas: Freela[];
    compromissos?: Compromisso[];
    onRemoverCompromisso?: (id: string) => void;
    allFreelas: Freela[];
    onNewFreela: () => void;
    onFreelaClick: (freela: Freela) => void;
}

const DayFreelasModal: React.FC<DayFreelasModalProps> = ({ isOpen, onClose, date, freelas, compromissos = [], onRemoverCompromisso, allFreelas, onNewFreela, onFreelaClick }) => {
    const dateObj = new Date(date + 'T00:00:00');
    const formattedDate = dateObj.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
    const title = formattedDate.charAt(0).toUpperCase() + formattedDate.slice(1);

    // Festival (período de vários dias) primeiro, depois os freelas do dia por horário
    const sortedFreelas = [...freelas].sort((a, b) =>
        Number(isMultiDay(b)) - Number(isMultiDay(a))
        || (a.horario_inicio || '').localeCompare(b.horario_inicio || '')
    );

    return (
        <BaseModal isOpen={isOpen} onClose={onClose} title={title} titleIcon="📅" applyPhoneAspectRatio={false}>
            <div className="p-4 space-y-4">
                <button
                    onClick={onNewFreela}
                    data-dica="Abre o formulário para cadastrar um freela neste dia."
                    className="w-full bg-gradient-to-r from-purple-600 to-indigo-600 text-white font-bold py-3 px-4 rounded-lg shadow-md hover:shadow-lg transform hover:scale-[1.02] transition-all duration-200 flex items-center justify-center gap-2"
                >
                    <span className="text-xl">📝</span>
                    Cadastrar Novo Freela
                </button>

                {compromissos.length > 0 && (
                    <div>
                        <h4 className="text-sm font-bold text-gray-700 uppercase tracking-wider mb-2">Compromissos</h4>
                        <div className="space-y-2">
                            {compromissos.map(c => (
                                <div key={c.id} data-dica="Compromisso que veio do Mural, sem cachê, e que não entra nos totais." className="bg-indigo-50 border-2 border-indigo-200 rounded-lg p-3 flex items-start gap-3">
                                    <span className="text-xl leading-none mt-0.5">📌</span>
                                    <div className="flex-1 min-w-0">
                                        <p className="text-sm font-semibold text-gray-900">{c.titulo}</p>
                                        <p className="text-xs text-gray-600">
                                            {c.data_fim && c.data_fim > c.data ? `${formatDateBR(c.data)} a ${formatDateBR(c.data_fim)}` : formatDateBR(c.data)}
                                            {c.hora ? ` às ${c.hora}` : ''}
                                            {c.local ? ` • ${c.local}` : ''}
                                        </p>
                                        <p className="text-[11px] text-indigo-700 font-semibold mt-0.5">Do Mural do Freela • sem cachê, não entra nos totais</p>
                                    </div>
                                    {onRemoverCompromisso && (
                                        <button
                                            onClick={() => onRemoverCompromisso(c.id)}
                                            data-dica="Tira este compromisso da sua agenda."
                                            className="flex-shrink-0 text-xs font-semibold text-red-600 underline py-1"
                                        >
                                            Remover
                                        </button>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {sortedFreelas.length > 0 && (
                    <div>
                        <div className="flex items-center justify-between mb-2">
                            <h4 data-dica="Freelas marcados para este dia, em ordem de horário." className="text-sm font-bold text-gray-700 uppercase tracking-wider">Freelas do dia</h4>
                            <span data-dica="Quantos freelas existem neste dia." className="text-sm text-gray-500 font-medium">{sortedFreelas.length} freela{sortedFreelas.length !== 1 ? 's' : ''}</span>
                        </div>
                        <div className="space-y-3">
                            {sortedFreelas.map(freela => (
                                <FreelaCard key={freela.id} freela={freela} onClick={() => onFreelaClick(freela)} allFreelas={allFreelas} />
                            ))}
                        </div>
                    </div>
                )}
            </div>
        </BaseModal>
    );
};

export default DayFreelasModal;
