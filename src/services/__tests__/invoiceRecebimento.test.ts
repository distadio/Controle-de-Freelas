import { describe, expect, it } from 'vitest';
import { Freela } from '../../types';
import { InvoiceRegistro, mensagemDeEnvio, saldoInvoice, situacaoInvoice } from '../invoiceService';
import { aReceberDe, aoReabrir, aplicarBaixa, desfazerBaixa } from '../recebimentoService';
import { desfazerRecebimentos, invoicesPorFreela, moverFreelas, recebidoPelaInvoice } from '../invoiceRecebimentoService';
import { mesclarLista } from '../sincService';

const f = (id: string, valor: number, extra: Partial<Freela> = {}): Freela => ({
    id, descricao: id, valor, data_evento: '2026-11-01', tipo_servico: 'show', categoria: 'som',
    status: 'pendente', declara_mei: false, created_at: '', updated_at: '', ...extra,
});
const inv = (id: string, itens: Freela[], extra: Partial<InvoiceRegistro> = {}): InvoiceRegistro => ({
    id, numero: id, emissao: '2026-11-10', vencimento: '2026-12-10', contratante: 'Produtora', itens,
    total: itens.reduce((s, x) => s + x.valor, 0), prestador: { nome: 'Carlos' }, pix: null, created_at: '2026-11-10T00:00:00Z', ...extra,
});
// Dá uma baixa parcial como o app faz: muda os freelas e anota na invoice
const baixa = (i: InvoiceRegistro, freelas: Freela[], valor: number, data: string, id: string) => {
    const r = aplicarBaixa(freelas, i.itens.map(x => x.id), valor, data);
    return { freelas: r.freelas, inv: { ...i, baixas: [...(i.baixas || []), { id, data, valor: r.aplicado, por_freela: r.porFreela, quitados: r.quitados }] } };
};
const resumo = (l: Freela[]) => l.map(x => [x.status, aReceberDe(x), x.valor_recebido ?? null, x.data_pagamento ?? null]);

describe('cancelar ou excluir uma invoice que já recebeu', () => {
    const lista = [f('a', 1000), f('b', 500), f('c', 300)];
    it('baixa parcial: os freelas voltam a ter o valor inteiro a receber', () => {
        const um = baixa(inv('X', [lista[0], lista[1]]), lista, 600, '2026-12-01', 'b1');
        expect(aReceberDe(um.freelas[0])).toBe(600);
        expect(recebidoPelaInvoice(um.inv, um.freelas)).toBe(600);
        expect(resumo(desfazerRecebimentos(um.inv, um.freelas))).toEqual([['pendente', 1000, null, null], ['pendente', 500, null, null], ['pendente', 300, null, null]]);
    });
    it('quitada em duas partes: volta tudo, em ordem inversa', () => {
        const um = baixa(inv('X', [lista[0], lista[1]]), lista, 600, '2026-12-01', 'b1');
        const dois = baixa(um.inv, um.freelas, 900, '2026-12-05', 'b2');
        expect(dois.freelas.slice(0, 2).every(x => x.status === 'pago')).toBe(true);
        expect(resumo(desfazerRecebimentos(dois.inv, dois.freelas)).slice(0, 2)).toEqual([['pendente', 1000, null, null], ['pendente', 500, null, null]]);
    });
    it('baixa integral: desfaz só o que a invoice marcou', () => {
        const pagos = [f('a', 1000, { status: 'pago', data_pagamento: '2026-12-01' }), f('b', 500, { status: 'pago', data_pagamento: '2026-11-20' })];
        const x = inv('X', pagos, { paga_em: '2026-12-01', pagos_pela_invoice: ['a'] });
        expect(resumo(desfazerRecebimentos(x, pagos))).toEqual([['pendente', 1000, null, null], ['pago', 0, null, '2026-11-20']]);
    });
    it('sem recebimento nada muda', () => {
        expect(resumo(desfazerRecebimentos(inv('X', lista), lista))).toEqual(resumo(lista));
        expect(recebidoPelaInvoice(inv('X', lista), lista)).toBe(0);
    });
    it('parte recebida fora da invoice continua contando', () => {
        const com = [f('a', 1000, { valor_recebido: 100, recebido_em: '2026-11-20' })];
        const um = baixa(inv('X', com), com, 400, '2026-12-01', 'b1');
        expect(aReceberDe(desfazerRecebimentos(um.inv, um.freelas)[0])).toBe(900);
    });
    it('freela marcado como pago depois da baixa: segue pago, e reaberto não guarda a parte antiga', () => {
        const um = baixa(inv('X', [lista[0]]), [lista[0]], 400, '2026-12-01', 'b1');
        const pago = [{ ...um.freelas[0], status: 'pago', data_pagamento: '2026-12-03' }];
        const volta = desfazerBaixa(pago, um.inv.baixas![0].por_freela, []);
        expect(resumo(volta)).toEqual([['pago', 0, null, '2026-12-03']]);
        expect(aReceberDe({ ...volta[0], status: 'pendente' })).toBe(1000);
    });
    it('pago que volta a pendente não fica com o valor inteiro como recebido', () => {
        const antes = f('a', 1000, { status: 'pago', valor_recebido: 1000 });
        expect(aReceberDe(aoReabrir(antes, { ...antes, status: 'pendente' }))).toBe(1000);
        const parcial = f('a', 1000, { valor_recebido: 300 });
        expect(aoReabrir(parcial, { ...parcial, local: 'x' }).valor_recebido).toBe(300);
    });
});

describe('um freela em uma invoice só', () => {
    const a = f('a', 1000); const b = f('b', 500); const c = f('c', 300);
    it('acha as invoices de cada freela e ignora as canceladas', () => {
        const m = invoicesPorFreela([inv('X', [a, b]), inv('Y', [b, c]), inv('Z', [a], { cancelada: true })]);
        expect([...m].map(([id, l]) => [id, l.map(i => i.id)])).toEqual([['a', ['X']], ['b', ['X', 'Y']], ['c', ['Y']]]);
    });
    it('sai de uma, o total baixa, e a parte recebida vai junto para a outra', () => {
        const um = baixa(inv('X', [a, b]), [a, b, c], 600, '2026-12-01', 'b1'); // a 400, b 200
        const l = moverFreelas([um.inv, inv('Y', [b, c])], ['b'], 'X', 'Y', 'agora');
        expect([l[0].itens.map(i => i.id), l[0].total, l[0].baixas!.map(x => [x.valor, x.por_freela])]).toEqual([['a'], 1000, [[400, { a: 400 }]]]);
        expect(l[1].baixas!.map(x => [x.data, x.valor, x.por_freela])).toEqual([['2026-12-01', 200, { b: 200 }]]);
        expect(saldoInvoice(l[0], um.freelas)).toEqual({ recebido: 400, falta: 600 });
        expect(saldoInvoice(l[1], um.freelas)).toEqual({ recebido: 200, falta: 600 });
        // Cada invoice desfaz só a sua parte
        expect(desfazerRecebimentos(l[1], um.freelas).map(aReceberDe)).toEqual([600, 500, 300]);
        expect(l.every(i => i.updated_at === 'agora')).toBe(true);
    });
    it('sem nenhum serviço a invoice é cancelada e não guarda recebimento', () => {
        const um = baixa(inv('X', [a]), [a, b], 400, '2026-12-01', 'b1');
        const l = moverFreelas([um.inv, inv('Y', [a, b])], ['a'], 'X', 'Y');
        expect([l[0].cancelada, l[0].itens.length, l[0].baixas]).toEqual([true, 1, []]);
        expect(recebidoPelaInvoice(l[0], um.freelas)).toBe(0);
        expect(situacaoInvoice(l[1], um.freelas, '2026-12-02').situacao).toBe('parcial');
    });
    it('pago pela baixa integral vira baixa na outra, com a mesma data, e dá para desfazer', () => {
        const pagos = [f('a', 1000, { status: 'pago', data_pagamento: '2026-12-01' }), f('b', 500, { status: 'pago', data_pagamento: '2026-12-01' }), c];
        const l = moverFreelas([inv('X', [a, b], { paga_em: '2026-12-01', pagos_pela_invoice: ['a', 'b'] }), inv('Y', [b, c])], ['b'], 'X', 'Y');
        expect([l[0].paga_em, l[0].pagos_pela_invoice, l[0].total]).toEqual(['2026-12-01', ['a'], 1000]);
        expect(l[1].baixas!.map(x => [x.data, x.valor, x.quitados])).toEqual([['2026-12-01', 500, ['b']]]);
        expect(desfazerRecebimentos(l[1], pagos).map(x => x.status)).toEqual(['pago', 'pendente', 'pendente']);
    });
    it('não mexe quando o freela não está nas duas', () => {
        const l = [inv('X', [a]), inv('Y', [b])];
        expect(moverFreelas(l, ['a'], 'X', 'Y')).toBe(l);
        expect(moverFreelas(l, ['a'], 'X', 'nada')).toBe(l);
    });
    it('ao sincronizar vale a invoice alterada por último', () => {
        const velha = inv('X', [a]); const nova = { ...velha, paga_em: '2026-12-01', updated_at: '2026-12-01T10:00:00Z' };
        const quando = (i: InvoiceRegistro) => i.updated_at || i.created_at || '';
        expect(mesclarLista([velha], [nova], {}, quando)[0].paga_em).toBe('2026-12-01');
        expect(mesclarLista([nova], [velha], {}, quando)[0].paga_em).toBe('2026-12-01');
    });
    it('a mensagem de envio diz o saldo quando uma parte já entrou', () => {
        const d = { numero: '1', emissao: '2026-12-01', vencimento: '2026-12-10', prestador: { nome: 'C' }, contratante: 'P', itens: [a] };
        expect(mensagemDeEnvio({ ...d, recebido: 400 }).replace(/\u00a0/g, ' ')).toContain('Total: R$ 1.000,00, já recebido R$ 400,00, saldo de R$ 600,00');
        expect(mensagemDeEnvio(d)).not.toContain('saldo');
    });
});
