
import React, { useEffect, useMemo } from 'react';
import { Freela } from '../types';
import { brl as formatCurrency } from '../services/formatoService';
import { aReceberDe } from '../services/recebimentoService';

interface FooterProps {
    currentDate: Date;
    freelas: Freela[];
    limiteAnual: number;
    onOpenMeiConfig: () => void;
    setMeiStatus: React.Dispatch<React.SetStateAction<'ok' | 'warning' | 'danger'>>;
    setMeiInfo: React.Dispatch<React.SetStateAction<{ total: number; limit: number; totalAno: number; limiteAnual: number }>>;
    meiPopupShown: Record<string, boolean>;
    setMeiPopupShown: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
}

const Footer: React.FC<FooterProps> = ({ currentDate, freelas, limiteAnual, onOpenMeiConfig, setMeiStatus, setMeiInfo, meiPopupShown, setMeiPopupShown }) => {
    const limiteMensal = limiteAnual / 12;

    const monthData = useMemo(() => {
        const year = currentDate.getFullYear();
        const month = currentDate.getMonth();
        const monthFreelas = freelas.filter(freela => {
            const freelaDate = new Date(freela.data_evento + 'T00:00:00');
            return freelaDate.getFullYear() === year && freelaDate.getMonth() === month;
        });

        const total = monthFreelas.reduce((sum, f) => sum + f.valor, 0);
        const pending = monthFreelas
            .filter(f => f.status === 'pendente' || f.status === 'atrasada')
            .reduce((sum, f) => sum + aReceberDe(f), 0); // freela com parte recebida conta só o que falta

        const paidCount = monthFreelas.filter(f => f.status === 'pago').length;
        const pendingCount = monthFreelas.length - paidCount;

        const totalMei = monthFreelas
            .filter(f => f.declara_mei)
            .reduce((sum, f) => sum + f.valor, 0);

        // Acumulado MEI do ano (o limite oficial do MEI é anual)
        const totalMeiAno = freelas
            .filter(f => f.declara_mei && new Date(f.data_evento + 'T00:00:00').getFullYear() === year)
            .reduce((sum, f) => sum + f.valor, 0);

        return { total, pending, paidCount, pendingCount, totalMei, totalMeiAno };
    }, [currentDate, freelas]);


    const percentualMei = (monthData.totalMei / limiteMensal) * 100;
    const percentualMeiAno = (monthData.totalMeiAno / limiteAnual) * 100;

    const colorFor = (pct: number, over: boolean) =>
        over ? 'text-red-400 font-bold' : pct >= 80 ? 'text-yellow-400 font-bold' : 'text-green-400';

    const meiColorClass = colorFor(percentualMei, monthData.totalMei > limiteMensal);
    const meiAnoColorClass = colorFor(percentualMeiAno, monthData.totalMeiAno > limiteAnual);

    useEffect(() => {
        const currentMonthKey = `${currentDate.getFullYear()}-${currentDate.getMonth()}`;
        setMeiInfo({ total: monthData.totalMei, limit: limiteMensal, totalAno: monthData.totalMeiAno, limiteAnual });

        if (monthData.totalMei > limiteMensal) {
            if (!meiPopupShown[currentMonthKey + '-danger']) {
                setMeiStatus('danger');
                setMeiPopupShown(prev => ({ ...prev, [currentMonthKey + '-danger']: true }));
            }
        } else if (percentualMei >= 80) {
            if (!meiPopupShown[currentMonthKey + '-warning']) {
                setMeiStatus('warning');
                setMeiPopupShown(prev => ({ ...prev, [currentMonthKey + '-warning']: true }));
            }
        } else {
             setMeiStatus('ok');
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [monthData.totalMei, monthData.totalMeiAno, percentualMei, currentDate, limiteMensal, limiteAnual, setMeiStatus, setMeiInfo]);


    return (
        <footer
            className="bg-gradient-to-r from-gray-900 via-purple-900 to-gray-900 text-white px-4 pt-4 sm:rounded-b-2xl border-t-2 border-white/10 shadow-lg shrink-0"
            style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
        >
            <div className="flex justify-between items-center text-sm mb-2">
                <div>
                    <div data-dica="Soma de todos os freelas deste mês, pagos ou não." className="text-green-400 font-semibold">Total: <span>{formatCurrency(monthData.total)}</span></div>
                    <div data-dica="Quanto ainda falta você receber dos freelas deste mês." className="text-yellow-400 font-semibold">A receber: <span>{formatCurrency(monthData.pending)}</span></div>
                </div>
                <div className="text-right">
                    <div data-dica="Quantidade de freelas do mês que já foram pagos." className="text-gray-300">Pagos: <span>{monthData.paidCount}</span></div>
                    <div data-dica="Quantidade de freelas do mês que ainda não foram pagos." className="text-gray-300">Pendentes: <span>{monthData.pendingCount}</span></div>
                </div>
            </div>
            <div
                className="border-t border-white/20 pt-2 cursor-pointer hover:bg-white/5 -mx-2 px-2 rounded transition-colors"
                onClick={onOpenMeiConfig}
                data-dica="Mostra quanto você já declarou de MEI. Toque para mudar o limite."
            >
                <div className="flex justify-between items-center text-xs font-semibold text-gray-300">
                    <span data-dica="Total declarado no MEI neste mês, comparado com o limite mensal.">
                        MEI mês: <span className={meiColorClass}>{formatCurrency(monthData.totalMei)}</span> / <span className="text-blue-300">{formatCurrency(limiteMensal)}</span>
                    </span>
                    <span data-dica="Abre a configuração do limite MEI." className="opacity-60">⚙️</span>
                </div>
                <div data-dica="Total declarado no MEI neste ano, comparado com o limite anual." className="text-xs font-semibold text-gray-300 mt-0.5">
                    MEI ano: <span className={meiAnoColorClass}>{formatCurrency(monthData.totalMeiAno)}</span> / <span className="text-blue-300">{formatCurrency(limiteAnual)}</span>
                </div>
            </div>
        </footer>
    );
};

export default Footer;
