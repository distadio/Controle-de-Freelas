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
