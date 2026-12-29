import { Freela } from '../types';
import { nameKey, normalizeName } from './textService';
import { daysBetween } from './bloqueioService';
import { recebidoDe, aReceberDe } from './recebimentoService';

// Ficha do contratante: tudo o que o app já sabe sobre cada um, calculado dos freelas lançados.
// Nada disso sai do aparelho.

export interface FichaContratante {
    chave: string; // nome sem diferença de maiúsculas e espaços
    nome: string;
    freelas: Freela[]; // do mais recente para o mais antigo
    total: number;
    recebido: number;
    aberto: number; // a receber (inclui o atrasado)
    atrasado: number;
    ticket: number;
    ultimo: string | null; // data do último freela já realizado
    proximo: string | null; // data do próximo freela marcado
    diasParaPagar: number | null; // média de dias entre o evento e o pagamento
    pagosComAtraso: number; // quantos foram pagos depois do vencimento
    pagos: number;
}

// Anotações do usuário sobre o contratante (guardadas à parte dos dados de cobrança da invoice)
export interface NotasContratante {
    whatsapp?: string;
    notas?: string;
    membro?: { id: number; nome: string } | null; // perfil deste contratante na Rede de contatos (vínculo fixo)
}

export const CHAVE_NOTAS_CONTRATANTES = 'controle_freelas_contratantes_ficha';

export const fichasDeContratantes = (freelas: Freela[], hoje: string): FichaContratante[] => {
    const grupos = new Map<string, Freela[]>();
    freelas.forEach(f => {
        const k = nameKey(f.contratante);
        if (!k) return;
        grupos.set(k, [...(grupos.get(k) || []), f]);
    });
    return [...grupos.entries()].map(([chave, lista]) => {
        const ordenados = [...lista].sort((a, b) => b.data_evento.localeCompare(a.data_evento));
        const pagos = ordenados.filter(f => f.status === 'pago');
        const comData = pagos.filter(f => f.data_pagamento);
        const total = ordenados.reduce((s, f) => s + f.valor, 0);
        const recebido = ordenados.reduce((s, f) => s + recebidoDe(f), 0);
        const futuros = ordenados.filter(f => f.data_evento >= hoje);
        return {
            chave,
            // A grafia mais recente é a que aparece
            nome: normalizeName(ordenados[0].contratante),
            freelas: ordenados,
            total,
            recebido,
            aberto: total - recebido,
            atrasado: ordenados.filter(f => f.status === 'atrasada').reduce((s, f) => s + aReceberDe(f), 0),
            ticket: total / ordenados.length,
            ultimo: ordenados.find(f => f.data_evento < hoje)?.data_evento || null,
            proximo: futuros.length > 0 ? futuros[futuros.length - 1].data_evento : null,
            diasParaPagar: comData.length > 0
                ? Math.round(comData.reduce((s, f) => s + Math.max(0, daysBetween(f.data_fim || f.data_evento, f.data_pagamento!)), 0) / comData.length)
                : null,
            pagosComAtraso: comData.filter(f => f.data_vencimento && f.data_pagamento! > f.data_vencimento).length,
            pagos: pagos.length,
        };
    }).sort((a, b) => b.aberto - a.aberto || b.total - a.total || a.nome.localeCompare(b.nome, 'pt-BR'));
};

// Frase curta sobre como o contratante costuma pagar
export const habitoDePagamento = (f: FichaContratante): string | null => {
    if (f.diasParaPagar === null) return null;
    const prazo = f.diasParaPagar === 0 ? 'no dia do evento' : `${f.diasParaPagar} dia${f.diasParaPagar > 1 ? 's' : ''} depois do evento`;
    const atraso = f.pagosComAtraso === 0
        ? 'sempre dentro do vencimento'
        : `${f.pagosComAtraso} de ${f.pagos} pago${f.pagos > 1 ? 's' : ''} depois do vencimento`;
    return `Costuma pagar ${prazo}, ${atraso}.`;
};

// ---- A receber por mês e baixa por contratante (sem precisar de invoice)

export interface DevedorDoMes { chave: string; nome: string; aberto: number; atrasado: number; freelas: number }
export interface MesAReceber { mes: string; total: number; atrasado: number; devedores: DevedorDoMes[] } // mes = 'YYYY-MM' do evento

// Quem deve em cada mês (pelo mês do evento), do mês mais antigo para o mais novo.
// Só entram freelas com contratante preenchido e valor em aberto.
export const aReceberPorMes = (fichas: FichaContratante[]): MesAReceber[] => {
    const meses = new Map<string, Map<string, DevedorDoMes>>();
    fichas.forEach(ficha => ficha.freelas.forEach(f => {
        const falta = aReceberDe(f);
        if (falta <= 0.004) return;
        const mes = f.data_evento.slice(0, 7);
        const doMes = meses.get(mes) || new Map<string, DevedorDoMes>();
        const d = doMes.get(ficha.chave) || { chave: ficha.chave, nome: ficha.nome, aberto: 0, atrasado: 0, freelas: 0 };
        d.aberto += falta;
        if (f.status === 'atrasada') d.atrasado += falta;
        d.freelas += 1;
        doMes.set(ficha.chave, d);
        meses.set(mes, doMes);
    }));
    return [...meses.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([mes, doMes]) => {
        const devedores = [...doMes.values()].sort((a, b) => b.aberto - a.aberto || a.nome.localeCompare(b.nome, 'pt-BR'));
        return { mes, devedores, total: devedores.reduce((s, d) => s + d.aberto, 0), atrasado: devedores.reduce((s, d) => s + d.atrasado, 0) };
    });
};

// O que um contratante deve, mês a mês (mês do evento), do mais antigo para o mais novo
export const abertoPorMes = (ficha: FichaContratante): { mes: string; aberto: number; freelas: number }[] => {
    const meses = new Map<string, { mes: string; aberto: number; freelas: number }>();
    ficha.freelas.forEach(f => {
        const falta = aReceberDe(f);
        if (falta <= 0.004) return;
        const mes = f.data_evento.slice(0, 7);
        const m = meses.get(mes) || { mes, aberto: 0, freelas: 0 };
        m.aberto += falta;
        m.freelas += 1;
        meses.set(mes, m);
    });
    return [...meses.values()].sort((a, b) => a.mes.localeCompare(b.mes));
};

// Freelas em aberto de um contratante; com `mes`, só os daquele mês
export const freelasEmAberto = (ficha: FichaContratante, mes?: string | null): Freela[] =>
    ficha.freelas.filter(f => aReceberDe(f) > 0.004 && (!mes || f.data_evento.startsWith(mes)));

// Registro de uma baixa feita direto no contratante: guarda o que ela pôs em cada freela,
// para poder ser desfeita depois.
export interface BaixaContratante {
    id: string;
    chave: string; // contratante
    nome: string;
    data: string; // YYYY-MM-DD em que o dinheiro entrou
    valor: number; // total distribuído
    mes?: string | null; // 'YYYY-MM' quando a baixa foi só de um mês
    por_freela: Record<string, number>;
    quitados: string[];
    updated_at: string;
}

export const CHAVE_BAIXAS_CONTRATANTES = 'controle_freelas_baixas_contratantes';

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const nomeDoMes = (mes: string): string => `${MESES[parseInt(mes.slice(5, 7), 10) - 1] || mes} de ${mes.slice(0, 4)}`;
