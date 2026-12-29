import { Freela } from '../types';
import { BaixaInvoice, InvoiceRegistro, totalInvoice } from './invoiceService';
import { desfazerBaixa, recebidoDe } from './recebimentoService';

// O que liga as invoices aos freelas: desfazer o que uma invoice recebeu (ao cancelar ou excluir)
// e garantir que um freela esteja em uma invoice só.

const centavos = (v: number): number => Math.round(v * 100) / 100;

// Tira dos freelas tudo o que entrou por esta invoice: as baixas parciais (da última para a primeira)
// e a baixa integral. Sem isso, a invoice sumia e o freela ficava pendente com o valor já "recebido".
export const desfazerRecebimentos = (inv: InvoiceRegistro, freelas: Freela[], agora: string = new Date().toISOString()): Freela[] => {
    let r = freelas;
    [...(inv.baixas || [])].reverse().forEach(b => { r = desfazerBaixa(r, b.por_freela, b.quitados, agora); });
    const ids = new Set(inv.paga_em ? inv.pagos_pela_invoice || [] : []);
    if (ids.size === 0) return r;
    return r.map(f => (ids.has(f.id) && f.status === 'pago' && f.data_pagamento === inv.paga_em
        ? { ...f, status: 'pendente', data_pagamento: null, valor_recebido: null, recebido_em: null, updated_at: agora }
        : f));
};

// Quanto deixa de constar como recebido se a invoice for cancelada ou excluída
export const recebidoPelaInvoice = (inv: InvoiceRegistro, freelas: Freela[]): number => {
    const soma = (l: Freela[]) => l.reduce((s, f) => s + recebidoDe(f), 0);
    return Math.max(0, centavos(soma(freelas) - soma(desfazerRecebimentos(inv, freelas))));
};

// ---- Um freela, uma invoice

// Freela -> invoices em que ele está hoje (as canceladas não contam)
export const invoicesPorFreela = (lista: InvoiceRegistro[]): Map<string, InvoiceRegistro[]> => {
    const mapa = new Map<string, InvoiceRegistro[]>();
    lista.filter(i => !i.cancelada).forEach(i => i.itens.forEach(f => {
        const outras = mapa.get(f.id) || [];
        if (!outras.includes(i)) mapa.set(f.id, [...outras, i]);
    }));
    return mapa;
};

// Tira os freelas da invoice `deId`. O que já tinha entrado por eles vai junto para a invoice `paraId`:
// o dinheiro não se perde e continua podendo ser desfeito. Se não sobrar nenhum serviço, a invoice é cancelada.
export const moverFreelas = (lista: InvoiceRegistro[], ids: string[], deId: string, paraId: string, agora: string = new Date().toISOString()): InvoiceRegistro[] => {
    const de = lista.find(i => i.id === deId);
    const para = lista.find(i => i.id === paraId);
    if (!de || !para || de.id === para.id) return lista;
    const saem = new Set(ids.filter(id => de.itens.some(f => f.id === id) && para.itens.some(f => f.id === id)));
    if (saem.size === 0) return lista;

    const levadas: BaixaInvoice[] = [];
    const ficam: BaixaInvoice[] = [];
    (de.baixas || []).forEach(b => {
        const partes = Object.entries(b.por_freela);
        const separar = (vai: boolean): BaixaInvoice => {
            const por_freela = Object.fromEntries(partes.filter(([id]) => saem.has(id) === vai));
            return { ...b, por_freela, valor: centavos(Object.values(por_freela).reduce((s, v) => s + v, 0)), quitados: b.quitados.filter(id => saem.has(id) === vai) };
        };
        const vai = separar(true);
        const fica = separar(false);
        if (vai.valor > 0) levadas.push({ ...vai, id: `${b.id}_${paraId}` });
        if (fica.valor > 0) ficam.push(fica);
    });
    // Pagos pela baixa integral: na outra invoice viram uma baixa com a mesma data
    const pagos = de.paga_em ? (de.pagos_pela_invoice || []).filter(id => saem.has(id)) : [];
    if (de.paga_em && pagos.length > 0) {
        const por_freela = Object.fromEntries(pagos.map(id => [id, de.itens.find(f => f.id === id)!.valor]));
        levadas.push({ id: `pago_${de.id}_${paraId}`, data: de.paga_em, valor: centavos(Object.values(por_freela).reduce((s, v) => s + v, 0)), por_freela, quitados: pagos });
    }

    const itens = de.itens.filter(f => !saem.has(f.id));
    return lista.map(i => {
        if (i.id === de.id) {
            const base = { ...i, baixas: ficam, pagos_pela_invoice: (i.pagos_pela_invoice || []).filter(id => !saem.has(id)), updated_at: agora };
            // Sem nenhum serviço: cancelada, guardando o retrato do que ela cobrava
            return itens.length === 0 ? { ...base, cancelada: true, paga_em: null } : { ...base, itens, total: totalInvoice(itens) };
        }
        if (i.id === para.id && levadas.length > 0) {
            const baixas = [...(i.baixas || []), ...levadas].sort((a, b) => a.data.localeCompare(b.data));
            return { ...i, baixas, updated_at: agora };
        }
        return i;
    });
};
