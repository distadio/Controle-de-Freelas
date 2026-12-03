import { Freela } from '../types';
import { recebidoDe, aReceberDe } from './recebimentoService';
import { liquidoFreela, repasseSub, totalDespesas } from './subService';

// Meu caixa: o que entra dos freelas contra o que custa manter o trabalho (assinaturas, internet,
// DAS, aluguel...). Tudo fica no aparelho e vai junto no backup, como os freelas.

export interface CustoFixo {
    id: string;
    nome: string;
    valor: number;
    periodo: 'mensal' | 'anual'; // o anual entra no mês como 1/12 (a reserva que precisa ser feita)
    dia?: number | null; // dia do mês em que costuma vencer (só para lembrar)
    inicio: string; // YYYY-MM: a partir de quando conta
    fim?: string | null; // YYYY-MM: último mês em que conta (cancelado)
    updated_at: string;
}

export interface GastoAvulso {
    id: string;
    descricao: string;
    valor: number;
    data: string; // YYYY-MM-DD
    updated_at: string;
}

export const CHAVE_CUSTOS_FIXOS = 'controle_freelas_custos_fixos';
export const CHAVE_GASTOS_AVULSOS = 'controle_freelas_gastos_avulsos';
export const CHAVE_META_CAIXA = 'controle_freelas_meta_caixa';

export const CUSTOS_COMUNS = ['Internet', 'Celular', 'DAS do MEI', 'Contador', 'Programas e assinaturas', 'Aluguel', 'Seguro de equipamento', 'Parcela de equipamento', 'Transporte', 'Plano de saúde'];

const centavos = (v: number): number => Math.round(v * 100) / 100;
export const mesDe = (data: string): string => data.slice(0, 7);
export const somarMeses = (mes: string, n: number): string => {
    const total = parseInt(mes.slice(0, 4)) * 12 + parseInt(mes.slice(5, 7)) - 1 + n;
    return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
};

// Quanto este custo pesa num mês (0 se ainda não tinha começado ou já foi cancelado)
export const custoNoMes = (c: CustoFixo, mes: string): number => {
    if (mes < c.inicio || (c.fim && mes > c.fim)) return 0;
    return centavos(c.periodo === 'anual' ? c.valor / 12 : c.valor);
};

export const totalFixos = (custos: CustoFixo[], mes: string): number => centavos(custos.reduce((s, c) => s + custoNoMes(c, mes), 0));
export const totalAvulsos = (gastos: GastoAvulso[], mes: string): number => centavos(gastos.filter(g => mesDe(g.data) === mes).reduce((s, g) => s + g.valor, 0));

export interface ResumoCaixa {
    entrou: number; // pagamentos recebidos no mês
    aReceber: number; // o que vence no mês e ainda não entrou
    subs: number; // repasses pagos a substitutos no mês
    despesasFreelas: number; // gastos lançados nos freelas do mês (transporte, alimentação...)
    fixos: number;
    avulsos: number;
    saiu: number;
    saldo: number; // entrou - saiu
    previsto: number; // saldo se tudo o que vence no mês entrar
}

// Caixa de um mês: conta o dinheiro pelo dia em que entrou ou saiu, não pelo dia do evento
export const resumoDoMes = (freelas: Freela[], custos: CustoFixo[], gastos: GastoAvulso[], mes: string): ResumoCaixa => {
    let entrou = 0, aReceber = 0, subs = 0, despesasFreelas = 0;
    freelas.forEach(f => {
        if (f.status === 'pago') {
            if (mesDe(f.data_pagamento || f.data_evento) === mes) entrou += f.valor;
        } else {
            if (recebidoDe(f) > 0 && mesDe(f.recebido_em || f.data_evento) === mes) entrou += recebidoDe(f);
            if (mesDe(f.data_vencimento || f.data_evento) === mes) aReceber += aReceberDe(f);
        }
        if (f.sub?.pago && mesDe(f.sub.data_pagamento || f.data_evento) === mes) subs += repasseSub(f);
        if (mesDe(f.data_evento) === mes) despesasFreelas += totalDespesas(f);
    });
    const fixos = totalFixos(custos, mes);
    const avulsos = totalAvulsos(gastos, mes);
    const saiu = centavos(subs + despesasFreelas + fixos + avulsos);
    const saldo = centavos(entrou - saiu);
    return { entrou: centavos(entrou), aReceber: centavos(aReceber), subs: centavos(subs), despesasFreelas: centavos(despesasFreelas), fixos, avulsos, saiu, saldo, previsto: centavos(saldo + aReceber) };
};

// Quanto sobra, em média, de cada freela feito nos últimos meses (já sem sub e despesas)
export const mediaPorFreela = (freelas: Freela[], mesAtual: string, meses = 6): { media: number; quantos: number } => {
    const desde = somarMeses(mesAtual, -meses);
    const usados = freelas.filter(f => mesDe(f.data_evento) >= desde && mesDe(f.data_evento) <= mesAtual).map(liquidoFreela).filter(v => v > 0);
    return { media: usados.length ? centavos(usados.reduce((s, v) => s + v, 0) / usados.length) : 0, quantos: usados.length };
};

export interface Equilibrio {
    necessario: number; // custos do mês + o que a pessoa quer tirar para si
    coberto: number; // quanto do necessário o mês já garante (recebido + a receber, sem subs e despesas dos freelas)
    falta: number;
    percentual: number; // 0 a 100
    freelas: number | null; // quantos freelas "médios" pagam o mês; null sem histórico
    faltamFreelas: number | null;
}

// Ponto de equilíbrio do mês: quanto precisa entrar para pagar os custos e a retirada desejada
export const equilibrio = (r: ResumoCaixa, meta: number, media: number): Equilibrio => {
    const necessario = centavos(r.fixos + r.avulsos + Math.max(0, meta || 0));
    const coberto = centavos(Math.max(0, r.entrou + r.aReceber - r.subs - r.despesasFreelas));
    const falta = centavos(Math.max(0, necessario - coberto));
    return {
        necessario, coberto, falta,
        percentual: necessario > 0 ? Math.min(100, Math.round((coberto / necessario) * 100)) : 100,
        freelas: media > 0 ? Math.ceil(necessario / media) : null,
        faltamFreelas: media > 0 ? Math.ceil(falta / media) : null,
    };
};

// Próximos meses: o que já está combinado para entrar contra os custos que já se sabe
export const projecao = (freelas: Freela[], custos: CustoFixo[], gastos: GastoAvulso[], mesInicial: string, quantos = 3) =>
    Array.from({ length: quantos }, (_, i) => {
        const mes = somarMeses(mesInicial, i);
        const r = resumoDoMes(freelas, custos, gastos, mes);
        const entra = centavos(r.entrou + r.aReceber);
        return { mes, entra, sai: r.saiu, saldo: centavos(entra - r.saiu) };
    });

// Entrada digitada com cuidado: sem nome ou sem valor não vira custo
export const normalizarCusto = (c: Partial<CustoFixo>, mesAtual: string, agora: string = new Date().toISOString()): CustoFixo | null => {
    const nome = (c.nome || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    if (!nome || !(c.valor && c.valor > 0)) return null;
    const dia = c.dia && c.dia >= 1 && c.dia <= 31 ? Math.floor(c.dia) : null;
    return { id: c.id || `cf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, nome, valor: centavos(c.valor), periodo: c.periodo === 'anual' ? 'anual' : 'mensal', dia, inicio: c.inicio || mesAtual, fim: c.fim || null, updated_at: agora };
};
