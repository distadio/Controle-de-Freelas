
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


    // Na barra, os valores do MEI vão sem centavos para caber numa linha
    const semCentavos = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(v);
    const larguraMei = Math.min(100, Math.max(0, percentualMei));
    const corBarraMei = monthData.totalMei > limiteMensal ? '#f87171' : percentualMei >= 80 ? '#facc15' : '#ffbf05';

    // Barra de resumo do mês: o que entrou e o que falta, e o quanto do limite do MEI já foi usado
    return (
        <footer
            className="text-white px-4 dex:px-[max(1rem,calc((100%-81rem)/2))] pt-2.5 sm:rounded-b-2xl amplo:rounded-none border-t-2 border-[#ffbf05] shadow-lg shrink-0"
            style={{ background: 'linear-gradient(180deg, #171204 0%, #050505 100%)', paddingBottom: 'max(0.6rem, env(safe-area-inset-bottom))' }}
        >
            <div className="flex items-end justify-between gap-3">
                <div data-dica="Soma de todos os freelas deste mês, pagos ou não." className="min-w-0">
                    <p className="text-[10px] uppercase tracking-[0.14em] text-white/60 leading-none">Total do mês</p>
                    <p className="font-marca text-2xl leading-none mt-1 text-[#ffd24a] truncate">{formatCurrency(monthData.total)}</p>
                </div>
                <div data-dica="Quanto ainda falta você receber dos freelas deste mês." className="min-w-0 text-center">
                    <p className="text-[10px] uppercase tracking-[0.14em] text-white/60 leading-none">A receber</p>
                    <p className="font-marca text-2xl leading-none mt-1 text-white truncate">{formatCurrency(monthData.pending)}</p>
                </div>
                <div className="text-right text-[11px] text-white/75 leading-tight flex-shrink-0">
                    <p data-dica="Quantidade de freelas do mês que já foram pagos."><span className="text-green-400 font-bold">{monthData.paidCount}</span> pago{monthData.paidCount !== 1 ? 's' : ''}</p>
                    <p data-dica="Quantidade de freelas do mês que ainda não foram pagos."><span className="text-yellow-300 font-bold">{monthData.pendingCount}</span> pendente{monthData.pendingCount !== 1 ? 's' : ''}</p>
                </div>
            </div>
            <button
                type="button"
                className="w-full text-left mt-2 pt-2 border-t border-white/15"
                onClick={onOpenMeiConfig}
                data-dica="Mostra quanto do limite do MEI você já usou neste mês e no ano. Toque para mudar o limite."
            >
                <div className="h-1.5 rounded-full bg-white/15 overflow-hidden" role="progressbar" aria-valuenow={Math.round(larguraMei)} aria-valuemin={0} aria-valuemax={100} aria-label="Limite mensal do MEI usado">
                    <div className="h-full rounded-full transition-all duration-500" style={{ width: `${larguraMei}%`, background: corBarraMei }} />
                </div>
                <div className="flex justify-between items-center gap-2 text-[11px] text-white/75 mt-1">
                    <span className="whitespace-nowrap">MEI mês <span className={meiColorClass}>{semCentavos(monthData.totalMei)}</span> / {semCentavos(limiteMensal)}</span>
                    <span className="whitespace-nowrap">ano <span className={meiAnoColorClass}>{semCentavos(monthData.totalMeiAno)}</span> / {semCentavos(limiteAnual)} <span className="opacity-60">⚙️</span></span>
                </div>
            </button>
        </footer>
    );
};

export default Footer;
