import React from 'react';
import { Freela, Bloqueio, Compromisso } from '../types';
import { getHoliday } from '../services/dateService';
import { findBloqueio, findFestival, isMultiDay, rotuloBloqueio, iconeBloqueio, compromissoCobre } from '../services/bloqueioService';

interface CalendarProps {
    currentDate: Date;
    freelas: Freela[];
    bloqueios: Bloqueio[];
    compromissos?: Compromisso[];
    onDayClick: (date: string) => void;
}

const statusDot: Record<string, string> = {
    pago: 'bg-green-500',
    pendente: 'bg-yellow-400',
    atrasada: 'bg-red-500',
};

const Calendar: React.FC<CalendarProps> = ({ currentDate, freelas, bloqueios, compromissos = [], onDayClick }) => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();

    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const daysInMonth = lastDay.getDate();
    const startingDayOfWeek = firstDay.getDay();

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Freelas de um dia só, agrupados por data (festivais são tratados à parte, pelo período)
    const freelasByDate: { [key: string]: Freela[] } = freelas.reduce((acc, freela) => {
        if (isMultiDay(freela)) return acc;
        (acc[freela.data_evento] = acc[freela.data_evento] || []).push(freela);
        return acc;
    }, {} as { [key: string]: Freela[] });

    // Dia com freela: o quadrado inteiro fica na cor da situação (a pior do dia: atrasado, depois
    // pendente, depois pago), levemente translúcido. Embaixo, um ponto por freela, na cor de cada um
    // (verde pago, amarelo pendente, vermelho atrasado; azul-petróleo com sub; laranja prazo de entrega).
    const corDoDia = (lista: Freela[]): string => {
        if (lista.some(f => f.status === 'atrasada')) return 'bg-red-500/85 text-white hover:bg-red-500';
        if (lista.some(f => f.status === 'pendente')) return 'bg-yellow-400/85 text-yellow-950 hover:bg-yellow-400';
        return 'bg-green-500/85 text-white hover:bg-green-500';
    };
    const corDoPonto = (f: Freela): string =>
        f.sub ? 'bg-teal-500' : f.entrega && !f.entrega.entregue ? 'bg-orange-500' : (statusDot[f.status] || statusDot.pendente);
    const situacaoTexto: Record<string, string> = { pago: 'pago', pendente: 'pendente', atrasada: 'atrasado' };

    const calendarCells = [];

    for (let i = 0; i < startingDayOfWeek; i++) {
        calendarCells.push(<div key={`empty-start-${i}`} className="aspect-square"></div>);
    }

    for (let day = 1; day <= daysInMonth; day++) {
        const date = new Date(year, month, day);
        const dateString = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        const holiday = getHoliday(dateString);
        const isCurrentDay = date.getTime() === today.getTime();
        const dailyFreelas = freelasByDate[dateString] || [];
        const bloqueio = findBloqueio(bloqueios, dateString);
        const festival = bloqueio ? undefined : findFestival(freelas, dateString);
        // Festival com freela adicional no mesmo dia = data alterada
        const alterada = !!festival && dailyFreelas.length > 0;
        // Compromisso sem cachê vindo do Mural (curso, workshop...)
        const compromisso = bloqueio ? undefined : compromissos.find(c => compromissoCobre(c, dateString));

        let cellClasses = `aspect-square flex flex-col items-center justify-center rounded-lg cursor-pointer transition-all duration-200 font-semibold relative p-1 text-xs sm:text-base`;
        let titulo: string | undefined;
        if (bloqueio) {
            cellClasses += ` bg-gray-300 text-gray-500 opacity-60 hover:opacity-80`;
            titulo = `${rotuloBloqueio(bloqueio)} — toque para desbloquear`;
        } else if (festival) {
            cellClasses += alterada
                ? ` bg-gradient-to-br from-violet-600 to-orange-500 text-white ring-2 ring-orange-400`
                : ` bg-violet-600 text-white`;
            titulo = alterada
                ? `${festival.descricao} + ${dailyFreelas.length} freela(s) adicional(is)`
                : festival.descricao;
        } else if (dailyFreelas.length > 0) {
            cellClasses += ` ${corDoDia(dailyFreelas)}`;
        } else {
            cellClasses += ` bg-gray-100 hover:bg-gray-200 text-gray-700`;
        }

        if (compromisso && !titulo) titulo = `Na agenda: ${compromisso.titulo}`;

        if (isCurrentDay && !alterada) {
            cellClasses += ` ring-2 ring-offset-1 ring-[#ffbf05]`;
        }

        const rotulo = bloqueio
            ? `${iconeBloqueio(bloqueio)} ${rotuloBloqueio(bloqueio)}`
            : festival
                ? `${alterada ? `+${dailyFreelas.length} ` : festival.sub ? '🔁 ' : '🎪 '}${festival.descricao}`
                : null;

        calendarCells.push(
            <div
                key={day}
                className={cellClasses}
                onClick={() => onDayClick(dateString)}
                data-holiday-name={holiday?.name}
                data-dica={titulo ? `${titulo}.` : holiday ? `${holiday.name}. Toque para ver ou adicionar freelas neste dia.` : 'Toque para ver ou adicionar freelas neste dia.'}
            >
                {holiday && (
                    <span
                        data-dica={`Feriado ${holiday.type === 'nacional' ? 'nacional' : 'local'}: ${holiday.name}.`}
                        className={`absolute top-1 right-1 w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold text-white ${holiday.type === 'nacional' ? 'bg-orange-500' : 'bg-blue-500'}`}
                    >!</span>
                )}
                {festival && (
                    <span data-dica={`Situação do pagamento do festival: ${festival.status}.`} className={`absolute top-1 left-1 w-2 h-2 rounded-full border border-white/70 ${statusDot[festival.status] || statusDot.pendente}`} />
                )}
                {compromisso && (
                    <span className={`absolute top-0.5 ${festival ? 'left-4' : 'left-1'} text-[10px] leading-none`} aria-label="Compromisso do Mural" data-dica="Compromisso sem cachê que veio do Mural, como curso ou workshop.">📌</span>
                )}
                <span>{day}</span>
                {rotulo ? (
                    <div className="absolute bottom-0.5 left-0.5 right-0.5 text-[8px] sm:text-[9px] leading-none font-bold truncate text-center">
                        {rotulo}
                    </div>
                ) : dailyFreelas.length > 0 && (
                    <div className="absolute bottom-1 left-0 right-0 flex gap-0.5 justify-center items-center">
                        {dailyFreelas.slice(0, 4).map(f => (
                            <span key={f.id} className={`w-1.5 h-1.5 rounded-full ring-1 ring-white/90 ${corDoPonto(f)}`} data-dica={f.sub ? `${f.descricao}: sub ${f.sub.nome} no seu lugar.` : f.entrega ? `Entrega: ${f.descricao}${f.entrega.entregue ? ' (entregue)' : ''}.` : `${f.descricao}: ${situacaoTexto[f.status] || 'pendente'}.`} />
                        ))}
                        {dailyFreelas.length > 4 && <span className="text-[8px] leading-none font-bold">+</span>}
                    </div>
                )}
            </div>
        );
    }

    const totalCells = startingDayOfWeek + daysInMonth;
    const remainingCells = (7 - (totalCells % 7)) % 7;
    for (let i = 0; i < remainingCells; i++) {
        calendarCells.push(<div key={`empty-end-${i}`} className="aspect-square"></div>);
    }

    return (
        <div>
            <div className="grid grid-cols-7 gap-1 text-center text-xs sm:text-sm font-medium text-gray-600 mb-2">
                {['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SAB'].map(day => <div key={day}>{day}</div>)}
            </div>
            <div className="grid grid-cols-7 gap-1">
                {calendarCells}
            </div>
            <p className="mt-2 flex flex-wrap justify-center gap-x-3 gap-y-1 text-[10px] text-gray-500" data-dica="A cor do dia mostra a situação dos freelas: se houver mais de um, vale a mais urgente. Os pontinhos mostram cada freela.">
                <span><span className="inline-block w-2.5 h-2.5 rounded-sm bg-green-500/85 align-middle" /> pago</span>
                <span><span className="inline-block w-2.5 h-2.5 rounded-sm bg-yellow-400/85 align-middle" /> pendente</span>
                <span><span className="inline-block w-2.5 h-2.5 rounded-sm bg-red-500/85 align-middle" /> atrasado</span>
                <span><span className="inline-block w-1.5 h-1.5 rounded-full bg-teal-500 align-middle" /> com sub</span>
                <span><span className="inline-block w-1.5 h-1.5 rounded-full bg-orange-500 align-middle" /> entrega</span>
            </p>
        </div>
    );
};

export default Calendar;