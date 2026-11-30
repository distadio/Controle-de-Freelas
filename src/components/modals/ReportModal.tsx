import React, { useState, useMemo, useEffect, useRef } from 'react';
import ReactDOM from 'react-dom';
import { Freela, Categoria, TipoServico } from '../../types';
import BaseModal from './BaseModal';
import InvoiceModal from './InvoiceModal';
import InvoicesTab from '../InvoicesTab';
import type { InvoiceOps } from '../../services/invoiceService';
import { normalizeName, nameKey } from '../../services/textService';
import { periodoFreelaTexto } from '../../services/bloqueioService';
import { repasseSub, liquidoFreela, totalDespesas } from '../../services/subService';
import { rotuloCategoria, rotuloTipoServico } from '../../services/rotuloService';

interface ReportModalProps {
    isOpen: boolean;
    onClose: () => void;
    freelas: Freela[];
    currentDate: Date;
    invoiceOps?: InvoiceOps;
    abaInicial?: 'relatorio' | 'invoices';
}

type Scope = 'mes' | 'trimestre' | 'ano' | 'tudo' | 'datas';

interface Filtros {
    contratante: string;
    tipo: string;
    categoria: string;
    status: string;
    local: string;
    mei: string;
    sub: string; // '' | SUB_EU | SUB_QUALQUER | nome do sub
    busca: string;
}

const FILTROS_VAZIOS: Filtros = { contratante: '', tipo: '', categoria: '', status: '', local: '', mei: '', sub: '', busca: '' };

const SUB_EU = '__eu';
const SUB_QUALQUER = '__sub';

// Quadro (KPI) tocado: filtra só a Lista de Freelas, sem mexer nos números dos quadros
type Quadro = '' | 'recebido' | 'receber' | 'atrasado' | 'mei' | 'ticket' | 'subs' | 'despesas' | 'liquido';

const QUADROS: Record<Exclude<Quadro, ''>, {
    titulo: string;
    filtra: (f: Freela, ticketMedio: number) => boolean;
    ordena?: (a: Freela, b: Freela) => number;
    soma: (f: Freela) => number; // o rodapé da lista bate com o valor do quadro
}> = {
    recebido: { titulo: 'Recebido', filtra: f => f.status === 'pago', soma: f => f.valor },
    receber: { titulo: 'A receber', filtra: f => f.status !== 'pago', soma: f => f.valor },
    atrasado: { titulo: 'Atrasado', filtra: f => f.status === 'atrasada', soma: f => f.valor },
    mei: { titulo: 'MEI declarado', filtra: f => f.declara_mei, soma: f => f.valor },
    ticket: { titulo: 'Acima do ticket médio', filtra: (f, m) => f.valor >= m - 0.005, ordena: (a, b) => b.valor - a.valor, soma: f => f.valor },
    subs: { titulo: 'Gasto com subs', filtra: f => !!f.sub, soma: repasseSub },
    despesas: { titulo: 'Despesas dos freelas', filtra: f => totalDespesas(f) > 0, ordena: (a, b) => totalDespesas(b) - totalDespesas(a), soma: totalDespesas },
    liquido: { titulo: 'Lucro líquido', filtra: () => true, ordena: (a, b) => liquidoFreela(b) - liquidoFreela(a), soma: liquidoFreela },
};

const STATUS_LABEL: Record<string, string> = { pago: 'Pago', pendente: 'Pendente', atrasada: 'Atrasado' };
// Texto digitado pelo usuário (ou vindo de um backup importado) entra no HTML do PDF: sempre escapado
const escHtml = (s?: string | null) => (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const formatCurrency = (value: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
const monthShort = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const monthLong = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

const CategoriaInfo: Record<string, { icon: string; label: string }> = {
    'som': { icon: '🔊', label: 'Som' }, 'iluminacao': { icon: '💡', label: 'Iluminação' }, 'video': { icon: '📹', label: 'Vídeo' },
    'producao': { icon: '🎬', label: 'Produção' }, 'performance': { icon: '🎭', label: 'Performance' }, 'bombeiro_civil': { icon: '⛑️', label: 'Bombeiro Civil' },
    'seguranca_patrimonial': { icon: '🛡️', label: 'Segurança' }, 'fotografia': { icon: '📸', label: 'Fotografia' }, 'videomaker': { icon: '🎥', label: 'VideoMaker' },
    'edicao_audiovisual': { icon: '✂️', label: 'Ed. Audiovisual' }, 'mixagem_masterizacao': { icon: '🎚️', label: 'Mix/Master' }, 'garcom': { icon: '🤵', label: 'Garçom' }, 'outro': { icon: '⚙️', label: 'Outro' }
};

const fmtDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const getPeriodRange = (anchor: Date, scope: Scope, datas?: { de: string; ate: string }): { start: string; end: string } | null => {
    const y = anchor.getFullYear();
    const m = anchor.getMonth();
    if (scope === 'tudo') return null;
    if (scope === 'datas') {
        if (!datas || (!datas.de && !datas.ate)) return null;
        return { start: datas.de || '0000-01-01', end: datas.ate || '9999-12-31' };
    }
    if (scope === 'mes') return { start: fmtDate(new Date(y, m, 1)), end: fmtDate(new Date(y, m + 1, 0)) };
    if (scope === 'trimestre') return { start: fmtDate(new Date(y, m - 2, 1)), end: fmtDate(new Date(y, m + 1, 0)) };
    return { start: fmtDate(new Date(y, 0, 1)), end: fmtDate(new Date(y, 11, 31)) };
};

const dataBR = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString('pt-BR');

const getPeriodLabel = (anchor: Date, scope: Scope, datas?: { de: string; ate: string }): string => {
    const y = anchor.getFullYear();
    const m = anchor.getMonth();
    if (scope === 'tudo') return 'Todo o período';
    if (scope === 'datas') {
        if (datas?.de && datas?.ate) return `${dataBR(datas.de)} a ${dataBR(datas.ate)}`;
        if (datas?.de) return `A partir de ${dataBR(datas.de)}`;
        if (datas?.ate) return `Até ${dataBR(datas.ate)}`;
        return 'Todo o período';
    }
    if (scope === 'mes') return `${monthLong[m]} ${y}`;
    if (scope === 'ano') return `${y}`;
    const startDate = new Date(y, m - 2, 1);
    const sameYear = startDate.getFullYear() === y;
    return sameYear
        ? `${monthShort[startDate.getMonth()]} – ${monthShort[m]} ${y}`
        : `${monthShort[startDate.getMonth()]} ${startDate.getFullYear()} – ${monthShort[m]} ${y}`;
};

const shiftAnchor = (anchor: Date, scope: Scope, direction: 1 | -1): Date => {
    const y = anchor.getFullYear();
    const m = anchor.getMonth();
    if (scope === 'mes') return new Date(y, m + direction, 1);
    if (scope === 'trimestre') return new Date(y, m + direction * 3, 1);
    return new Date(y + direction, m, 1);
};

const getCategoriaDisplay = (freela: Freela): { icon: string; label: string } => {
    if (freela.categoria === 'outro' && freela.categoria_customizada) {
        return { icon: CategoriaInfo['outro'].icon, label: freela.categoria_customizada };
    }
    return CategoriaInfo[freela.categoria] || CategoriaInfo['outro'];
};

const ReportModal: React.FC<ReportModalProps> = ({ isOpen, onClose, freelas, currentDate, invoiceOps, abaInicial = 'relatorio' }) => {
    const [aba, setAba] = useState<'relatorio' | 'invoices'>(abaInicial);
    const [scope, setScope] = useState<Scope>('mes');
    const [anchor, setAnchor] = useState<Date>(currentDate);
    const [filters, setFilters] = useState<Filtros>(FILTROS_VAZIOS);
    const [showFilters, setShowFilters] = useState(false);
    const [datas, setDatas] = useState({ de: '', ate: '' });
    // 'relatorio' = com o contratante e o período dos filtros; 'aba' = a partir da lista de invoices
    const [showInvoice, setShowInvoice] = useState<false | 'relatorio' | 'aba'>(false);
    const [quadro, setQuadro] = useState<Quadro>('');
    const listaRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (isOpen) {
            setAnchor(currentDate);
            setScope('mes');
            setFilters(FILTROS_VAZIOS);
            setDatas({ de: '', ate: '' });
            setShowFilters(false);
            setShowInvoice(false);
            setQuadro('');
            setAba(abaInicial);
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    const periodLabel = getPeriodLabel(anchor, scope, datas);
    const activeFilterCount = Object.values(filters).filter(v => v !== '').length;

    // Opções de contratante e local vindas dos próprios freelas (nomes normalizados, sem duplicatas)
    const { opcoesContratante, opcoesLocal, opcoesSub } = useMemo(() => {
        const unicos = (valores: (string | null | undefined)[]) => {
            const mapa = new Map<string, string>();
            valores.forEach(v => { const k = nameKey(v); if (k && !mapa.has(k)) mapa.set(k, normalizeName(v)); });
            return [...mapa.values()].sort((a, b) => a.localeCompare(b, 'pt-BR'));
        };
        return {
            opcoesContratante: unicos(freelas.map(f => f.contratante)),
            opcoesLocal: unicos(freelas.map(f => f.local)),
            opcoesSub: unicos(freelas.map(f => f.sub?.nome)),
        };
    }, [freelas]);

    const applyFilters = (list: Freela[]) => {
        const busca = filters.busca.trim().toLocaleLowerCase('pt-BR');
        return list.filter(f =>
            (!filters.contratante || nameKey(f.contratante) === nameKey(filters.contratante))
            && (!filters.tipo || f.tipo_servico === filters.tipo)
            && (!filters.categoria || f.categoria === filters.categoria)
            && (!filters.status || f.status === filters.status)
            && (!filters.local || nameKey(f.local) === nameKey(filters.local))
            && (filters.mei === '' || (filters.mei === 'true' ? f.declara_mei : !f.declara_mei))
            && (!filters.sub || (filters.sub === SUB_EU ? !f.sub
                : filters.sub === SUB_QUALQUER ? !!f.sub
                : nameKey(f.sub?.nome) === nameKey(filters.sub)))
            && (!busca || `${f.descricao} ${f.observacoes || ''}`.toLocaleLowerCase('pt-BR').includes(busca))
        );
    };

    // Descrição legível dos filtros ativos (tela, PDF e Excel)
    const filtrosAtivos: { chave: keyof Filtros; texto: string }[] = [
        filters.contratante && { chave: 'contratante' as const, texto: `Contratante: ${filters.contratante}` },
        filters.tipo && { chave: 'tipo' as const, texto: `Tipo: ${rotuloTipoServico(filters.tipo)}` },
        filters.categoria && { chave: 'categoria' as const, texto: `Categoria: ${rotuloCategoria(filters.categoria)}` },
        filters.status && { chave: 'status' as const, texto: `Status: ${STATUS_LABEL[filters.status]}` },
        filters.local && { chave: 'local' as const, texto: `Local: ${filters.local}` },
        filters.mei && { chave: 'mei' as const, texto: filters.mei === 'true' ? 'MEI declarado' : 'MEI não declarado' },
        filters.sub && { chave: 'sub' as const, texto: filters.sub === SUB_EU ? 'Feitos por mim' : filters.sub === SUB_QUALQUER ? 'Com sub' : `Sub: ${filters.sub}` },
        filters.busca.trim() && { chave: 'busca' as const, texto: `Busca: "${filters.busca.trim()}"` },
    ].filter(Boolean) as { chave: keyof Filtros; texto: string }[];
    const descricaoFiltros = filtrosAtivos.map(f => f.texto).join(' | ');

    const inRange = (list: Freela[], range: { start: string; end: string } | null) =>
        range ? list.filter(f => f.data_evento >= range.start && f.data_evento <= range.end) : list;

    const { filteredFreelas, stats, prevStats, categorias, contratantes, subsPorNome } = useMemo(() => {
        const range = getPeriodRange(anchor, scope, datas);
        const filteredFreelas = applyFilters(inRange(freelas, range))
            .sort((a, b) => a.data_evento.localeCompare(b.data_evento));

        const calcStats = (list: Freela[]) => {
            const total = list.reduce((s, f) => s + f.valor, 0);
            const paid = list.filter(f => f.status === 'pago').reduce((s, f) => s + f.valor, 0);
            const late = list.filter(f => f.status === 'atrasada').reduce((s, f) => s + f.valor, 0);
            const mei = list.filter(f => f.declara_mei).reduce((s, f) => s + f.valor, 0);
            const comSub = list.filter(f => f.sub);
            const subs = comSub.reduce((s, f) => s + repasseSub(f), 0);
            const subsPagar = comSub.filter(f => !f.sub!.pago).reduce((s, f) => s + repasseSub(f), 0);
            const despesas = list.reduce((s, f) => s + totalDespesas(f), 0);
            return {
                despesas,
                despesasCount: list.filter(f => totalDespesas(f) > 0).length,
                temDescontos: comSub.length > 0 || despesas > 0,
                total, paid, late, mei,
                subs, subsPagar,
                subsCount: comSub.length,
                liquido: total - subs - despesas,
                receivable: total - paid,
                count: list.length,
                paidCount: list.filter(f => f.status === 'pago').length,
                lateCount: list.filter(f => f.status === 'atrasada').length,
                pendingCount: list.filter(f => f.status !== 'pago').length,
                meiCount: list.filter(f => f.declara_mei).length,
                avg: list.length > 0 ? total / list.length : 0,
                paidPercent: total > 0 ? Math.round((paid / total) * 100) : 0,
            };
        };

        const stats = calcStats(filteredFreelas);

        let prevStats: ReturnType<typeof calcStats> | null = null;
        if (scope !== 'tudo' && scope !== 'datas') {
            const prevRange = getPeriodRange(shiftAnchor(anchor, scope, -1), scope);
            prevStats = calcStats(applyFilters(inRange(freelas, prevRange)));
        }

        const catMap: Record<string, { icon: string; label: string; total: number; count: number }> = {};
        filteredFreelas.forEach(f => {
            const { icon, label } = getCategoriaDisplay(f);
            const key = label;
            if (!catMap[key]) catMap[key] = { icon, label, total: 0, count: 0 };
            catMap[key].total += f.valor;
            catMap[key].count += 1;
        });
        const categorias = Object.values(catMap).sort((a, b) => b.total - a.total);

        const cliMap = new Map<string, { name: string; total: number; count: number }>();
        filteredFreelas.forEach(f => {
            const key = nameKey(f.contratante) || 'sem contratante';
            const entry = cliMap.get(key) || { name: normalizeName(f.contratante) || 'Sem contratante', total: 0, count: 0 };
            entry.total += f.valor;
            entry.count += 1;
            cliMap.set(key, entry);
        });
        const contratantes = [...cliMap.values()]
            .sort((a, b) => b.total - a.total)
            .slice(0, 5);

        const subMap = new Map<string, { name: string; total: number; count: number; aPagar: number }>();
        filteredFreelas.filter(f => f.sub).forEach(f => {
            const key = nameKey(f.sub!.nome);
            const entry = subMap.get(key) || { name: normalizeName(f.sub!.nome), total: 0, count: 0, aPagar: 0 };
            entry.total += repasseSub(f);
            entry.count += 1;
            if (!f.sub!.pago) entry.aPagar += repasseSub(f);
            subMap.set(key, entry);
        });
        const subsPorNome = [...subMap.values()].sort((a, b) => b.total - a.total);

        return { filteredFreelas, stats, prevStats, categorias, contratantes, subsPorNome };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [freelas, anchor, scope, filters, datas]);

    // A lista embaixo: os freelas do período com os filtros e, por cima, o quadro escolhido
    const { listaFreelas, listaSoma } = useMemo(() => {
        if (!quadro) return { listaFreelas: filteredFreelas, listaSoma: stats.total };
        const q = QUADROS[quadro];
        const lista = filteredFreelas.filter(f => q.filtra(f, stats.avg));
        if (q.ordena) lista.sort(q.ordena);
        return { listaFreelas: lista, listaSoma: lista.reduce((s, f) => s + q.soma(f), 0) };
    }, [filteredFreelas, quadro, stats.avg, stats.total]);

    // Tocar num quadro filtra a lista e desce até ela; tocar de novo volta a mostrar todos.
    // O TOTAL ACUMULADO mostra todos.
    const escolherQuadro = (q: Quadro) => {
        const novo: Quadro = q && quadro === q ? '' : q;
        setQuadro(novo);
        if (novo || !q) requestAnimationFrame(() => listaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    };
    const quadroAtivo = (...qs: Quadro[]) => quadro !== '' && qs.includes(quadro);
    const quadroApagado = (...qs: Quadro[]) => quadro !== '' && !qs.includes(quadro);

    const deltaPercent = prevStats && prevStats.total > 0
        ? Math.round(((stats.total - prevStats.total) / prevStats.total) * 100)
        : null;

    const handleFilterChange = (e: React.ChangeEvent<HTMLSelectElement | HTMLInputElement>) => {
        setFilters(prev => ({ ...prev, [e.target.name]: e.target.value }));
    };

    const sufixoArquivo = [periodLabel, filters.contratante].filter(Boolean).join(' ')
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

    // ---------- Export: CSV (Excel pt-BR: separador ; e decimal ,) ----------
    const csvNumber = (v: number) => v.toFixed(2).replace('.', ',');

    const handleExportCsv = () => {
        const esc = (s: string) => `"${(s || '').replace(/"/g, '""')}"`;
        const rows: string[][] = [
            ['Data', 'Descrição', 'Categoria', 'Tipo de Serviço', 'Contratante', 'Local', 'Status', 'MEI', 'Valor (R$)', 'Sub', 'Repasse ao sub (R$)', 'Sub pago', 'Despesas (R$)', 'Líquido (R$)'],
            ...filteredFreelas.map(f => [
                periodoFreelaTexto(f),
                esc(f.descricao),
                esc(getCategoriaDisplay(f).label),
                esc(rotuloTipoServico(f.tipo_servico)),
                esc(f.contratante || ''),
                esc(f.local || ''),
                f.status === 'pago' ? 'Pago' : f.status === 'atrasada' ? 'Atrasado' : 'Pendente',
                f.declara_mei ? 'Sim' : 'Não',
                csvNumber(f.valor),
                esc(f.sub?.nome || ''),
                f.sub ? csvNumber(repasseSub(f)) : '',
                f.sub ? (f.sub.pago ? 'Sim' : 'Não') : '',
                totalDespesas(f) > 0 ? csvNumber(totalDespesas(f)) : '',
                csvNumber(liquidoFreela(f)),
            ]),
            [],
            [`TOTAL ACUMULADO (${stats.count} freelas)`, '', '', '', '', '', '', '', csvNumber(stats.total)],
            ['Recebido', '', '', '', '', '', '', '', csvNumber(stats.paid)],
            ['A Receber', '', '', '', '', '', '', '', csvNumber(stats.receivable)],
            ['Atrasado', '', '', '', '', '', '', '', csvNumber(stats.late)],
            ['MEI Declarado', '', '', '', '', '', '', '', csvNumber(stats.mei)],
            ['Ticket Médio', '', '', '', '', '', '', '', csvNumber(stats.avg)],
            ...(stats.subsCount > 0 ? [
                [`Gasto com subs (${stats.subsCount} freelas)`, '', '', '', '', '', '', '', csvNumber(stats.subs)],
                ['A pagar aos subs', '', '', '', '', '', '', '', csvNumber(stats.subsPagar)],
            ] : []),
            ...(stats.despesas > 0 ? [[`Despesas dos freelas (${stats.despesasCount} freelas)`, '', '', '', '', '', '', '', csvNumber(stats.despesas)]] : []),
            ...(stats.temDescontos ? [['Lucro líquido (total - subs - despesas)', '', '', '', '', '', '', '', csvNumber(stats.liquido)]] : []),
            [],
            ['Período', esc(periodLabel)],
            ...(descricaoFiltros ? [['Filtros aplicados', esc(descricaoFiltros)]] : []),
        ];
        const csv = '\uFEFF' + rows.map(r => r.join(';')).join('\r\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `relatorio-freelas-${sufixoArquivo}.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(url), 10000);
    };

    // ---------- Export: PDF / Impressão (via iframe, sem popup) ----------
    const handleExportPdf = () => {
        const statusLabel: Record<string, string> = { pago: 'Pago', pendente: 'Pendente', atrasada: 'Atrasado' };
        const temSubs = filteredFreelas.some(f => f.sub);
        const rowsHtml = filteredFreelas.map(f => `
            <tr>
                <td>${periodoFreelaTexto(f)}</td>
                <td>${escHtml(f.descricao)}${temSubs && f.sub ? `<div class="subl">Sub: ${escHtml(f.sub.nome)} &minus; ${formatCurrency(repasseSub(f))}${f.sub.pago ? ' (pago)' : ' (a pagar)'}</div>` : ''}</td>
                <td>${escHtml(getCategoriaDisplay(f).label)}</td>
                <td>${escHtml(f.contratante) || '-'}</td>
                <td class="st-${f.status}">${statusLabel[f.status] || f.status}</td>
                <td>${f.declara_mei ? 'Sim' : '-'}</td>
                <td class="num">${formatCurrency(f.valor)}</td>
            </tr>`).join('');

        const catsHtml = categorias.map(c => `
            <tr><td>${c.icon} ${escHtml(c.label)}</td><td>${c.count}</td><td class="num">${formatCurrency(c.total)}</td></tr>`).join('');

        const subsHtml = subsPorNome.map(c => `
            <tr><td>${escHtml(c.name)}</td><td>${c.count}</td><td class="num">${formatCurrency(c.aPagar)}</td><td class="num">${formatCurrency(c.total)}</td></tr>`).join('');

        const clisHtml = contratantes.map(c => `
            <tr><td>${escHtml(c.name)}</td><td>${c.count}</td><td class="num">${formatCurrency(c.total)}</td></tr>`).join('');

        const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>relatorio-freelas-${sufixoArquivo}</title>
<style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, 'Segoe UI', Roboto, sans-serif; padding: 24px; color: #1f2937; font-size: 12px; }
    h1 { font-size: 20px; margin-bottom: 2px; }
    .sub { color: #6b7280; margin-bottom: 8px; }
    .filtros { background: #f5f3ff; border: 1px solid #ddd6fe; border-radius: 6px; padding: 6px 10px; margin-bottom: 12px; color: #4c1d95; font-weight: 600; }
    h2 { font-size: 14px; margin: 18px 0 6px; border-bottom: 2px solid #e5e7eb; padding-bottom: 4px; }
    .kpis { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
    .kpi { border: 1px solid #e5e7eb; border-radius: 8px; padding: 8px 12px; min-width: 130px; }
    .kpi .l { font-size: 10px; text-transform: uppercase; color: #6b7280; }
    .kpi .v { font-size: 15px; font-weight: 700; }
    .kpi.hl { background: #ecfdf5; border-color: #6ee7b7; }
    table { width: 100%; border-collapse: collapse; margin-top: 6px; }
    th { text-align: left; font-size: 10px; text-transform: uppercase; color: #6b7280; border-bottom: 2px solid #e5e7eb; padding: 4px 6px; }
    td { padding: 5px 6px; border-bottom: 1px solid #f3f4f6; }
    .num { text-align: right; white-space: nowrap; font-weight: 600; }
    th.num-h { text-align: right; }
    .st-pago { color: #059669; font-weight: 600; }
    .st-pendente { color: #d97706; font-weight: 600; }
    .st-atrasada { color: #dc2626; font-weight: 600; }
    .subl { font-size: 10px; color: #0f766e; font-weight: 600; margin-top: 2px; }
    .kpi.sub { background: #f0fdfa; border-color: #5eead4; }
    tfoot td { border-top: 2px solid #1f2937; font-weight: 700; font-size: 13px; }
    @media print { body { padding: 8px; } }
</style></head><body>
    <h1>Relatório de Freelas${filters.contratante ? ` — ${escHtml(filters.contratante)}` : ''} — ${escHtml(periodLabel)}</h1>
    <div class="sub">Gerado em ${new Date().toLocaleDateString('pt-BR')} às ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</div>
    ${descricaoFiltros ? `<div class="filtros">Filtros: ${escHtml(descricaoFiltros)}</div>` : ''}

    <h2>Resumo do Período</h2>
    <div class="kpis">
        <div class="kpi hl"><div class="l">Total Acumulado</div><div class="v">${formatCurrency(stats.total)}</div><div class="l">${stats.count} freela${stats.count !== 1 ? 's' : ''}</div></div>
        <div class="kpi"><div class="l">Recebido</div><div class="v">${formatCurrency(stats.paid)}</div><div class="l">${stats.paidCount} pago${stats.paidCount !== 1 ? 's' : ''} (${stats.paidPercent}%)</div></div>
        <div class="kpi"><div class="l">A Receber</div><div class="v">${formatCurrency(stats.receivable)}</div><div class="l">${stats.pendingCount} pendente${stats.pendingCount !== 1 ? 's' : ''}</div></div>
        <div class="kpi"><div class="l">Atrasado</div><div class="v">${formatCurrency(stats.late)}</div><div class="l">${stats.lateCount} freela${stats.lateCount !== 1 ? 's' : ''}</div></div>
        <div class="kpi"><div class="l">MEI Declarado</div><div class="v">${formatCurrency(stats.mei)}</div><div class="l">${stats.meiCount} freela${stats.meiCount !== 1 ? 's' : ''}</div></div>
        <div class="kpi"><div class="l">Ticket Médio</div><div class="v">${formatCurrency(stats.avg)}</div></div>
        ${stats.subsCount > 0 ? `
        <div class="kpi sub"><div class="l">Gasto com Subs</div><div class="v">${formatCurrency(stats.subs)}</div><div class="l">${stats.subsCount} freela${stats.subsCount !== 1 ? 's' : ''} &bull; ${formatCurrency(stats.subsPagar)} a pagar</div></div>
` : ''}
        ${stats.despesas > 0 ? `<div class="kpi sub"><div class="l">Despesas</div><div class="v">${formatCurrency(stats.despesas)}</div><div class="l">${stats.despesasCount} freela${stats.despesasCount !== 1 ? 's' : ''}</div></div>` : ''}
        ${stats.temDescontos ? `<div class="kpi hl"><div class="l">Lucro Líquido</div><div class="v">${formatCurrency(stats.liquido)}</div><div class="l">total &minus; subs &minus; despesas</div></div>` : ''}
    </div>

    ${categorias.length > 0 ? `<h2>Por Categoria</h2>
    <table><thead><tr><th>Categoria</th><th>Freelas</th><th class="num-h">Valor</th></tr></thead><tbody>${catsHtml}</tbody></table>` : ''}

    ${subsPorNome.length > 0 ? `<h2>Repasses a Subs</h2>
    <table><thead><tr><th>Sub</th><th>Freelas</th><th class="num-h">A pagar</th><th class="num-h">Total repassado</th></tr></thead><tbody>${subsHtml}</tbody></table>` : ''}

    ${contratantes.length > 0 ? `<h2>Por Contratante (Top 5)</h2>
    <table><thead><tr><th>Contratante</th><th>Freelas</th><th class="num-h">Valor</th></tr></thead><tbody>${clisHtml}</tbody></table>` : ''}

    <h2>Lista de Freelas</h2>
    <table>
        <thead><tr><th>Data</th><th>Descrição</th><th>Categoria</th><th>Contratante</th><th>Status</th><th>MEI</th><th class="num-h">Valor</th></tr></thead>
        <tbody>${rowsHtml || '<tr><td colspan="7">Nenhum freela no período.</td></tr>'}</tbody>
        <tfoot><tr><td colspan="6">TOTAL ACUMULADO — ${stats.count} freela${stats.count !== 1 ? 's' : ''}</td><td class="num">${formatCurrency(stats.total)}</td></tr>
        ${stats.subsCount > 0 ? `<tr><td colspan="6">Gasto com subs</td><td class="num">&minus; ${formatCurrency(stats.subs)}</td></tr>` : ''}
        ${stats.despesas > 0 ? `<tr><td colspan="6">Despesas dos freelas</td><td class="num">&minus; ${formatCurrency(stats.despesas)}</td></tr>` : ''}
        ${stats.temDescontos ? `<tr><td colspan="6">LUCRO LÍQUIDO</td><td class="num">${formatCurrency(stats.liquido)}</td></tr>` : ''}</tfoot>
    </table>
</body></html>`;

        const iframe = document.createElement('iframe');
        iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
        document.body.appendChild(iframe);
        iframe.onload = () => {
            setTimeout(() => {
                iframe.contentWindow?.focus();
                iframe.contentWindow?.print();
                setTimeout(() => document.body.removeChild(iframe), 60000);
            }, 200);
        };
        iframe.srcdoc = html;
    };

    const scopes: { id: Scope; label: string; dica: string }[] = [
        { id: 'mes', label: 'Mês', dica: 'Mostra os freelas de um mês. Use as setas para trocar de mês.' },
        { id: 'trimestre', label: '3 Meses', dica: 'Mostra os freelas de um trimestre.' },
        { id: 'ano', label: 'Ano', dica: 'Mostra os freelas do ano inteiro.' },
        { id: 'tudo', label: 'Tudo', dica: 'Mostra todos os freelas, de qualquer data.' },
        { id: 'datas', label: 'Datas', dica: 'Você escolhe o dia inicial e o final do período.' },
    ];

    const maxCat = categorias.length > 0 ? categorias[0].total : 0;
    const maxCli = contratantes.length > 0 ? contratantes[0].total : 0;

    return (
        <BaseModal isOpen={isOpen} onClose={onClose} title="Relatório & Gestão" titleIcon="📊" maxWidth="sm:max-w-xl" applyPhoneAspectRatio={false}>
            <div className="p-4 space-y-4 bg-gray-50">
                {/* Abas */}
                {invoiceOps && (
                    <div className="grid grid-cols-2 gap-1 bg-white p-1 rounded-xl shadow-sm">
                        <button
                            onClick={() => setAba('relatorio')}
                            data-dica="Números do período: quanto entrou, quanto falta receber e a lista dos freelas."
                            className={`py-2 rounded-lg text-sm font-bold transition-colors ${aba === 'relatorio' ? 'bg-purple-600 text-white shadow' : 'text-gray-600'}`}
                        >
                            📊 Relatório
                        </button>
                        <button
                            onClick={() => setAba('invoices')}
                            data-dica="Cobranças em PDF enviadas aos contratantes: criar, dar baixa e tirar 2ª via."
                            className={`py-2 rounded-lg text-sm font-bold transition-colors ${aba === 'invoices' ? 'bg-purple-600 text-white shadow' : 'text-gray-600'}`}
                        >
                            🧾 Invoices{invoiceOps.lista.length > 0 ? ` (${invoiceOps.lista.length})` : ''}
                        </button>
                    </div>
                )}

                {aba === 'invoices' && invoiceOps ? (
                    <InvoicesTab freelas={freelas} ops={invoiceOps} onNova={() => setShowInvoice('aba')} />
                ) : (<>

                {/* Seletor de período */}
                <div className="bg-white rounded-xl shadow-sm p-2 space-y-2">
                    <div className="grid grid-cols-5 gap-1">
                        {scopes.map(s => (
                            <button
                                key={s.id}
                                onClick={() => setScope(s.id)}
                                data-dica={s.dica}
                                className={`py-2 rounded-lg text-xs font-bold transition-colors ${scope === s.id ? 'bg-purple-600 text-white shadow' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
                            >
                                {s.label}
                            </button>
                        ))}
                    </div>
                    {scope === 'datas' && (
                        <div className="grid grid-cols-2 gap-2 px-1 pb-1">
                            <div>
                                <label htmlFor="relDe" data-dica="Primeiro dia do período do relatório." className="block text-[11px] font-medium text-gray-600 mb-0.5">De</label>
                                <input id="relDe" type="date" value={datas.de} onChange={(e) => setDatas(d => ({ ...d, de: e.target.value }))} className="w-full px-2 py-2 border-2 border-gray-300 rounded-lg text-sm" />
                            </div>
                            <div>
                                <label htmlFor="relAte" data-dica="Último dia do período do relatório." className="block text-[11px] font-medium text-gray-600 mb-0.5">Até</label>
                                <input id="relAte" type="date" value={datas.ate} min={datas.de || undefined} onChange={(e) => setDatas(d => ({ ...d, ate: e.target.value }))} className="w-full px-2 py-2 border-2 border-gray-300 rounded-lg text-sm" />
                            </div>
                        </div>
                    )}
                    {scope !== 'tudo' && scope !== 'datas' && (
                        <div className="flex items-center justify-between">
                            <button onClick={() => setAnchor(a => shiftAnchor(a, scope, -1))} data-dica="Volta para o período anterior." className="p-2 rounded-lg hover:bg-gray-100 text-gray-600" aria-label="Período anterior">
                                <svg width="18" height="18" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M12.707 5.293a1 1 0 010 1.414L9.414 10l3.293 3.293a1 1 0 01-1.414 1.414l-4-4a1 1 0 010-1.414l4-4a1 1 0 011.414 0z" clipRule="evenodd" /></svg>
                            </button>
                            <span className="font-bold text-gray-800 text-sm" data-dica="O período que o relatório está mostrando.">{periodLabel}</span>
                            <button onClick={() => setAnchor(a => shiftAnchor(a, scope, 1))} data-dica="Avança para o período seguinte." className="p-2 rounded-lg hover:bg-gray-100 text-gray-600" aria-label="Próximo período">
                                <svg width="18" height="18" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clipRule="evenodd" /></svg>
                            </button>
                        </div>
                    )}
                </div>

                {/* Filtros */}
                <div className="bg-white rounded-xl shadow-sm overflow-hidden">
                    <button onClick={() => setShowFilters(v => !v)} data-dica={showFilters ? 'Esconde os filtros.' : 'Abre os filtros para ver só um contratante, um tipo de serviço, um status e outros.'} className="w-full flex items-center justify-between p-3 text-sm font-bold text-gray-800">
                        <span className="flex items-center gap-2 text-left">
                            🔍 Filtrar por contratante, serviço, status...
                            {activeFilterCount > 0 && <span className="bg-purple-600 text-white text-[10px] px-2 py-0.5 rounded-full">{activeFilterCount}</span>}
                        </span>
                        <span className={`transition-transform ${showFilters ? 'rotate-180' : ''}`}>▼</span>
                    </button>
                    {filtrosAtivos.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 px-3 pb-3">
                            {filtrosAtivos.map(f => (
                                <button
                                    key={f.chave}
                                    onClick={() => setFilters(prev => ({ ...prev, [f.chave]: '' }))}
                                    className="flex items-center gap-1 bg-purple-100 text-purple-800 text-xs font-semibold px-2 py-1 rounded-full"
                                    aria-label={`Remover filtro ${f.texto}`}
                                    data-dica="Filtro ligado. Toque para tirar só este."
                                >
                                    {f.texto} <span className="text-purple-500">✕</span>
                                </button>
                            ))}
                            <button onClick={() => setFilters(FILTROS_VAZIOS)} data-dica="Tira todos os filtros de uma vez." className="text-xs font-semibold text-gray-500 underline px-1">Limpar tudo</button>
                        </div>
                    )}
                    {showFilters && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 pt-0">
                            <FilterSelect name="contratante" value={filters.contratante} onChange={handleFilterChange} label="Contratante" options={{ '': 'Todos', ...Object.fromEntries(opcoesContratante.map(c => [c, c])) }} />
                            <FilterSelect name="tipo" value={filters.tipo} onChange={handleFilterChange} label="Tipo de Serviço" options={{ '': 'Todos', ...Object.fromEntries(Object.values(TipoServico).map(v => [v, rotuloTipoServico(v)])) }} />
                            <FilterSelect name="categoria" value={filters.categoria} onChange={handleFilterChange} label="Categoria / Função" options={{ '': 'Todas', ...Object.fromEntries(Object.values(Categoria).map(v => [v, rotuloCategoria(v)])) }} />
                            <FilterSelect name="status" value={filters.status} onChange={handleFilterChange} label="Status do pagamento" options={{ '': 'Todos', ...STATUS_LABEL }} />
                            <FilterSelect name="local" value={filters.local} onChange={handleFilterChange} label="Local" options={{ '': 'Todos', ...Object.fromEntries(opcoesLocal.map(l => [l, l])) }} />
                            <FilterSelect name="mei" value={filters.mei} onChange={handleFilterChange} label="MEI" options={{ '': 'Todos', 'true': 'Declarado', 'false': 'Não Declarado' }} />
                            <FilterSelect
                                name="sub"
                                value={filters.sub}
                                onChange={handleFilterChange}
                                label="Quem executou"
                                options={{ '': 'Todos', [SUB_EU]: 'Eu mesmo', [SUB_QUALQUER]: 'Com sub (qualquer)', ...Object.fromEntries(opcoesSub.map(n => [n, `Sub: ${n}`])) }}
                            />
                            <div className="sm:col-span-2">
                                <label htmlFor="relBusca" data-dica="Mostra só os freelas que têm esta palavra na descrição ou nas observações." className="block text-xs font-medium text-gray-700 mb-1">Buscar na descrição / observações</label>
                                <input id="relBusca" name="busca" value={filters.busca} onChange={handleFilterChange} placeholder="Ex: pagode, casamento..." className="w-full px-3 py-2 border-2 border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 text-sm" />
                            </div>
                        </div>
                    )}
                </div>

                {/* KPIs */}
                <div className="grid grid-cols-2 gap-3">
                    <div className={`col-span-2 bg-gradient-to-br from-emerald-500 to-green-600 text-white p-2 rounded-xl shadow-lg transition-opacity ${quadroApagado('recebido', 'subs', 'despesas', 'liquido') ? 'opacity-60' : ''}`}>
                        <button type="button" onClick={() => escolherQuadro('')} data-dica="Soma de todos os freelas do período, pagos ou não. Toque para a lista abaixo voltar a mostrar todos." className="w-full text-left p-2 rounded-lg active:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-white" aria-label="Ver todos os freelas na lista">
                            <div className="flex items-start justify-between">
                                <div>
                                    <div className="text-xs font-semibold uppercase opacity-90">Total Acumulado</div>
                                    <div className="text-3xl font-black mt-1">{formatCurrency(stats.total)}</div>
                                    <div className="text-xs mt-1 opacity-90">{stats.count} freela{stats.count !== 1 ? 's' : ''} no período</div>
                                </div>
                                {deltaPercent !== null && (
                                    <span data-dica="Quanto o total subiu ou caiu em relação ao período anterior do mesmo tamanho." className={`text-xs font-bold px-2 py-1 rounded-full ${deltaPercent >= 0 ? 'bg-white/25' : 'bg-black/20'}`}>
                                        {deltaPercent >= 0 ? '▲' : '▼'} {Math.abs(deltaPercent)}% vs anterior
                                    </span>
                                )}
                            </div>
                        </button>
                        <button
                            type="button"
                            onClick={() => escolherQuadro('recebido')}
                            data-dica="Quanto do total já foi pago a você. Toque para a lista mostrar só os pagos."
                            aria-pressed={quadro === 'recebido'}
                            className={`w-full text-left p-2 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-white ${quadro === 'recebido' ? 'bg-white/20 ring-2 ring-white' : 'active:bg-white/10'}`}
                        >
                            <div className="flex justify-between text-[11px] font-semibold mb-1 opacity-90">
                                <span>Recebido: {formatCurrency(stats.paid)}{quadro === 'recebido' && ' ✓'}</span>
                                <span>{stats.paidPercent}%</span>
                            </div>
                            <div className="h-2 bg-black/20 rounded-full overflow-hidden">
                                <div className="h-full bg-white rounded-full transition-all duration-500" style={{ width: `${stats.paidPercent}%` }}></div>
                            </div>
                        </button>
                        {stats.temDescontos && (
                            <div className="mt-1 pt-1 border-t border-white/30 flex flex-wrap justify-between gap-2 text-xs font-semibold">
                                {stats.despesas > 0 && (
                                    <button type="button" onClick={() => escolherQuadro('despesas')} aria-pressed={quadro === 'despesas'} data-dica="Soma dos gastos lançados nos freelas (transporte, alimentação...). Toque para ver só os freelas com despesa." className={`p-2 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-white ${quadro === 'despesas' ? 'bg-white/20 ring-2 ring-white' : 'active:bg-white/10'}`}>
                                        🧾 Despesas: − {formatCurrency(stats.despesas)}
                                    </button>
                                )}
                                {stats.subsCount > 0 && <button type="button" onClick={() => escolherQuadro('subs')} aria-pressed={quadro === 'subs'} data-dica="Quanto você repassa a quem foi no seu lugar. Toque para ver só os freelas com sub." className={`p-2 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-white ${quadro === 'subs' ? 'bg-white/20 ring-2 ring-white' : 'active:bg-white/10'}`}>
                                    🔁 Subs: − {formatCurrency(stats.subs)}
                                </button>}
                                <button type="button" onClick={() => escolherQuadro('liquido')} aria-pressed={quadro === 'liquido'} data-dica="O que sobra para você depois de pagar os subs e as despesas. Toque para ver o líquido de cada freela." className={`p-2 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-white ${quadro === 'liquido' ? 'bg-white/20 ring-2 ring-white' : 'active:bg-white/10'}`}>
                                    Líquido: {formatCurrency(stats.liquido)}
                                </button>
                            </div>
                        )}
                    </div>

                    <MiniKpi label="A Receber" dica="Soma dos freelas ainda não pagos e dentro do prazo. Toque para a lista mostrar só eles." value={formatCurrency(stats.receivable)} sub={`${stats.pendingCount} pendente${stats.pendingCount !== 1 ? 's' : ''}`} color="from-yellow-400 to-amber-500" ativo={quadroAtivo('receber')} apagado={quadroApagado('receber')} onClick={() => escolherQuadro('receber')} />
                    <MiniKpi label="Atrasado" dica="Soma dos freelas que passaram do vencimento sem pagamento. Toque para ver só eles." value={formatCurrency(stats.late)} sub={`${stats.lateCount} freela${stats.lateCount !== 1 ? 's' : ''}`} color="from-red-400 to-rose-500" ativo={quadroAtivo('atrasado')} apagado={quadroApagado('atrasado')} onClick={() => escolherQuadro('atrasado')} />
                    <MiniKpi label="MEI Declarado" dica="Soma dos freelas marcados como declarados no MEI. Toque para ver só eles." value={formatCurrency(stats.mei)} sub={`${stats.meiCount} freela${stats.meiCount !== 1 ? 's' : ''}`} color="from-cyan-400 to-sky-500" ativo={quadroAtivo('mei')} apagado={quadroApagado('mei')} onClick={() => escolherQuadro('mei')} />
                    <MiniKpi label="Ticket Médio" dica="Valor médio por freela no período. Toque para ver os que ficaram acima da média." value={formatCurrency(stats.avg)} sub={quadro === 'ticket' ? 'acima da média' : 'por freela'} color="from-violet-400 to-purple-500" ativo={quadroAtivo('ticket')} apagado={quadroApagado('ticket')} onClick={() => escolherQuadro('ticket')} />
                    {stats.temDescontos && (
                        <>
                            {stats.despesas > 0 && <MiniKpi label="Despesas" dica="Gastos lançados nos freelas do período, como transporte e alimentação." value={formatCurrency(stats.despesas)} sub={`${stats.despesasCount} freela${stats.despesasCount !== 1 ? 's' : ''}`} color="from-rose-500 to-pink-600" ativo={quadroAtivo('despesas')} apagado={quadroApagado('despesas')} onClick={() => escolherQuadro('despesas')} />}
                            {stats.subsCount > 0 && <MiniKpi label="Gasto com Subs" dica="Quanto você repassa aos subs no período, com o que ainda falta pagar a eles." value={formatCurrency(stats.subs)} sub={`${formatCurrency(stats.subsPagar)} a pagar`} color="from-teal-500 to-cyan-600" ativo={quadroAtivo('subs')} apagado={quadroApagado('subs')} onClick={() => escolherQuadro('subs')} />}
                            <MiniKpi label="Lucro Líquido" dica="Total do período menos os repasses aos subs e as despesas." value={formatCurrency(stats.liquido)} sub="total − subs − despesas" color="from-emerald-600 to-teal-700" ativo={quadroAtivo('liquido')} apagado={quadroApagado('liquido')} onClick={() => escolherQuadro('liquido')} />
                        </>
                    )}
                    <p className="col-span-2 text-center text-[11px] text-gray-500 -mt-1">
                        {quadro
                            ? <>Lista: <b className="text-gray-700">{QUADROS[quadro].titulo}</b> · toque de novo no quadro para ver todos</>
                            : '👆 Toque num quadro para ver os freelas dele na lista'}
                    </p>
                </div>

                {/* Exportação */}
                <div className="grid grid-cols-2 gap-3">
                    <button onClick={handleExportCsv} data-dica="Baixa a lista deste período numa planilha que abre no Excel ou no Google Planilhas." className="bg-green-700 text-white py-3 rounded-xl hover:bg-green-800 transition font-semibold text-sm flex items-center justify-center gap-2 shadow">
                        <span>📊</span> Exportar Excel
                    </button>
                    <button onClick={handleExportPdf} data-dica="Monta o relatório deste período em PDF, para imprimir ou guardar." className="bg-blue-600 text-white py-3 rounded-xl hover:bg-blue-700 transition font-semibold text-sm flex items-center justify-center gap-2 shadow">
                        <span>📄</span> Exportar PDF
                    </button>
                    <button onClick={() => setShowInvoice('relatorio')} data-dica="Monta a cobrança em PDF dos freelas deste período, com vencimento e QR Code do PIX." className="col-span-2 bg-gradient-to-r from-purple-600 to-indigo-600 text-white py-3 rounded-xl hover:opacity-90 transition font-semibold text-sm flex items-center justify-center gap-2 shadow">
                        <span>🧾</span> Nova invoice{filters.contratante ? ` para ${filters.contratante}` : ''}
                    </button>
                </div>

                {/* Por Categoria */}
                {categorias.length > 0 && (
                    <div className="bg-white rounded-xl shadow-sm p-4">
                        <h4 className="text-sm font-bold text-gray-900 mb-3" data-dica="Quanto cada função (som, luz, vídeo...) rendeu no período.">🏷️ Por Categoria</h4>
                        <div className="space-y-3">
                            {categorias.map(c => (
                                <BreakdownRow key={c.label} icon={c.icon} label={c.label} count={c.count} total={c.total} max={maxCat} barColor="bg-purple-500" />
                            ))}
                        </div>
                    </div>
                )}

                {/* Repasses a subs */}
                {subsPorNome.length > 0 && (
                    <div className="bg-white rounded-xl shadow-sm p-4">
                        <h4 className="text-sm font-bold text-gray-900 mb-3" data-dica="Quanto você repassou ou ainda deve a cada pessoa que foi no seu lugar.">🔁 Repasses a Subs</h4>
                        <div className="space-y-3">
                            {subsPorNome.map(c => (
                                <BreakdownRow
                                    key={c.name}
                                    label={c.name}
                                    count={c.count}
                                    total={c.total}
                                    max={subsPorNome[0].total}
                                    barColor="bg-teal-500"
                                    nota={c.aPagar > 0 ? `${formatCurrency(c.aPagar)} a pagar` : 'tudo pago'}
                                />
                            ))}
                        </div>
                    </div>
                )}

                {/* Por Contratante */}
                {contratantes.length > 0 && (
                    <div className="bg-white rounded-xl shadow-sm p-4">
                        <h4 className="text-sm font-bold text-gray-900 mb-3" data-dica="Os cinco contratantes que mais renderam no período.">👥 Por Contratante (Top 5)</h4>
                        <div className="space-y-3">
                            {contratantes.map(c => (
                                <BreakdownRow key={c.name} label={c.name} count={c.count} total={c.total} max={maxCli} barColor="bg-sky-500" />
                            ))}
                        </div>
                    </div>
                )}

                {/* Lista */}
                <div ref={listaRef} className="bg-white rounded-xl shadow-sm p-4 scroll-mt-2">
                    <div className="flex items-center justify-between gap-2 mb-3">
                        <h4 className="text-sm font-bold text-gray-900" data-dica="Os freelas do período, já com os filtros e o quadro escolhido acima.">📋 Lista de Freelas</h4>
                        <span className="text-xs text-gray-500 font-medium whitespace-nowrap">{listaFreelas.length} freela{listaFreelas.length !== 1 ? 's' : ''}</span>
                    </div>
                    {quadro && (
                        <div className="flex items-center gap-2 mb-3">
                            <button
                                type="button"
                                onClick={() => setQuadro('')}
                                data-dica="A lista está mostrando só este quadro. Toque para voltar a ver todos."
                                className="flex items-center gap-1 bg-gray-900 text-white text-xs font-semibold px-3 py-1.5 rounded-full"
                                aria-label={`Tirar o filtro ${QUADROS[quadro].titulo}`}
                            >
                                {QUADROS[quadro].titulo}{QUADROS[quadro].ordena ? ' · maior primeiro' : ''} <span className="opacity-70">✕</span>
                            </button>
                            <span className="text-[11px] text-gray-500">de {filteredFreelas.length} no período</span>
                        </div>
                    )}
                    {listaFreelas.length > 0 ? (
                        <div className="space-y-3">
                            {listaFreelas.map(f => <ReportFreelaCard key={f.id} freela={f} mostrarLiquido={quadro === 'liquido'} />)}
                        </div>
                    ) : (
                        <p className="text-center py-8 text-gray-500 text-sm">
                            {quadro ? `Nenhum freela em "${QUADROS[quadro].titulo}" no período.` : 'Nenhum freela encontrado no período com os filtros aplicados.'}
                        </p>
                    )}
                    {listaFreelas.length > 0 && (
                        <div className="mt-4 pt-3 border-t-2 border-gray-200 flex items-center justify-between">
                            <span className="text-sm font-bold text-gray-700">{quadro ? QUADROS[quadro].titulo : 'Total acumulado'} ({listaFreelas.length})</span>
                            <span className="text-lg font-black text-gray-900">{formatCurrency(listaSoma)}</span>
                        </div>
                    )}
                </div>
                </>)}
            </div>
            {showInvoice && ReactDOM.createPortal(
                <InvoiceModal
                    isOpen={true}
                    onClose={() => setShowInvoice(false)}
                    freelas={freelas}
                    contratanteInicial={showInvoice === 'relatorio' ? (filters.contratante || contratantes[0]?.name) : undefined}
                    periodoInicial={showInvoice === 'relatorio' ? getPeriodRange(anchor, scope, datas) : null}
                    invoiceOps={invoiceOps}
                />,
                document.getElementById('modal-root') || document.body
            )}
        </BaseModal>
    );
};

const MiniKpi: React.FC<{ label: string; value: string; sub: string; color: string; dica?: string; ativo?: boolean; apagado?: boolean; onClick?: () => void }> = ({ label, value, sub, color, dica, ativo, apagado, onClick }) => (
    <button
        type="button"
        onClick={onClick}
        data-dica={dica}
        aria-pressed={!!ativo}
        className={`relative w-full text-left bg-gradient-to-br ${color} text-white p-3 rounded-xl shadow transition-all active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-900 ${ativo ? 'ring-[3px] ring-gray-900 ring-offset-2 ring-offset-gray-50' : ''} ${apagado ? 'opacity-60' : ''}`}
    >
        <div className="text-[10px] font-semibold uppercase opacity-90 pr-6">{label}</div>
        <div className="text-lg font-bold mt-0.5 truncate">{value}</div>
        <div className="text-[10px] mt-0.5 opacity-90">{sub}</div>
        {ativo && <span className="absolute top-2 right-2 w-5 h-5 rounded-full bg-white text-gray-900 text-[11px] font-black flex items-center justify-center" aria-hidden="true">✓</span>}
    </button>
);

const BreakdownRow: React.FC<{ icon?: string; label: string; count: number; total: number; max: number; barColor: string; nota?: string }> = ({ icon, label, count, total, max, barColor, nota }) => (
    <div>
        <div className="flex items-center justify-between text-sm mb-1">
            <span className="font-semibold text-gray-800 truncate pr-2">{icon ? `${icon} ` : ''}{label} <span className="text-gray-400 font-normal">({count})</span></span>
            <span className="font-bold text-gray-900 whitespace-nowrap">{formatCurrency(total)}</span>
        </div>
        {nota && <div className="text-[11px] text-gray-500 -mt-0.5 mb-1">{nota}</div>}
        <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
            <div className={`h-full ${barColor} rounded-full transition-all duration-500`} style={{ width: `${max > 0 ? Math.max(4, Math.round((total / max) * 100)) : 0}%` }}></div>
        </div>
    </div>
);

const FilterSelect: React.FC<{ name: string, value: string, onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void, label: string, options: Record<string, string> }> = ({ name, value, onChange, label, options }) => (
    <div data-dica={`Filtra a lista por ${label.toLowerCase()}. Em Todos, não filtra.`}>
        <label className="block text-xs font-medium text-gray-700 mb-1">{label}</label>
        <select name={name} value={value} onChange={onChange} className="w-full px-3 py-2 border-2 border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 text-sm">
            {Object.entries(options).map(([val, text]) => <option key={val} value={val}>{text}</option>)}
        </select>
    </div>
);

const ReportFreelaCard: React.FC<{ freela: Freela; mostrarLiquido?: boolean }> = ({ freela, mostrarLiquido }) => {
    const statusInfo: Record<string, { border: string, badge: string, text: string }> = {
        pago: { border: 'border-l-green-500', badge: 'bg-green-100 text-green-800', text: 'Pago' },
        pendente: { border: 'border-l-yellow-400', badge: 'bg-yellow-100 text-yellow-800', text: 'Pendente' },
        atrasada: { border: 'border-l-red-500', badge: 'bg-red-100 text-red-800', text: 'Atrasado' }
    };
    const info = statusInfo[freela.status] || statusInfo.pendente;

    return (
        <div className={`bg-white rounded-lg p-3 shadow-sm border border-gray-100 border-l-4 ${info.border} flex items-start justify-between gap-3`}>
            <div className="flex-1 min-w-0">
                <p className="font-semibold text-gray-800 truncate text-sm" data-dica={freela.descricao}>{freela.descricao}</p>
                <div className="flex items-center gap-2 mt-1.5 flex-wrap text-xs">
                    <span className={`px-2 py-0.5 font-semibold rounded-full capitalize ${info.badge}`} data-dica="Situação do pagamento deste freela.">{info.text}</span>
                    <span className="text-gray-500">{freela.entrega ? `📦 entrega ${periodoFreelaTexto(freela)}${freela.entrega.entregue ? ' ✓' : ''}` : periodoFreelaTexto(freela)}</span>
                    {freela.contratante && <span className="text-gray-500 truncate max-w-[110px]">• {freela.contratante}</span>}
                </div>
                {freela.sub && (
                    <p className="text-xs font-semibold text-teal-700 mt-1 truncate">
                        🔁 Sub: {freela.sub.nome} • − {formatCurrency(repasseSub(freela))}{freela.sub.pago ? ' (pago)' : ' (a pagar)'}
                    </p>
                )}
            </div>
            <div className="flex-shrink-0 text-right">
                <p className="font-bold text-gray-900">{formatCurrency(freela.valor)}</p>
                {totalDespesas(freela) > 0 && (
                    <p className="text-[11px] font-semibold text-rose-700 whitespace-nowrap">🧾 − {formatCurrency(totalDespesas(freela))}</p>
                )}
                {mostrarLiquido && (freela.sub || totalDespesas(freela) > 0) && (
                    <p className="text-[11px] font-bold text-emerald-700 whitespace-nowrap">líquido {formatCurrency(liquidoFreela(freela))}</p>
                )}
                {freela.declara_mei && (
                    <span className="text-[10px] font-semibold bg-blue-100 text-blue-800 px-1.5 py-0.5 rounded-full">MEI</span>
                )}
            </div>
        </div>
    );
};

export default ReportModal;
