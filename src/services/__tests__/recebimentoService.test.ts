import { describe, expect, it } from 'vitest';
import { Freela } from '../../types';
import { aReceberDe, aplicarBaixa, desfazerBaixa, ratear, recebidoDe } from '../recebimentoService';

const f = (id: string, valor: number, extra: Partial<Freela> = {}): Freela => ({
    id, descricao: id, valor, data_evento: '2026-11-01', tipo_servico: 'show', categoria: 'som',
    status: 'pendente', declara_mei: false, created_at: '', updated_at: '', ...extra,
});
const soma = (r: Record<string, number>) => Math.round(Object.values(r).reduce((s, v) => s + v, 0) * 100) / 100;

describe('recebido e a receber', () => {
    it('pago conta inteiro; parcial conta a parte', () => {
        expect(recebidoDe(f('a', 500, { status: 'pago' }))).toBe(500);
        expect(recebidoDe(f('a', 500, { valor_recebido: 200 }))).toBe(200);
        expect(aReceberDe(f('a', 500, { valor_recebido: 200 }))).toBe(300);
        expect(aReceberDe(f('a', 500))).toBe(500);
        expect(aReceberDe(f('a', 500, { valor_recebido: 900 }))).toBe(0);
    });
});

describe('ratear', () => {
    it('divide na proporção do que falta', () => {
        expect(ratear([f('a', 1000), f('b', 500), f('c', 500)], 1000)).toEqual({ a: 500, b: 250, c: 250 });
    });
    it('fecha a conta nos centavos', () => {
        const r = ratear([f('a', 100), f('b', 100), f('c', 100)], 100);
        expect(soma(r)).toBe(100);
        expect(Object.values(r).sort()).toEqual([33.33, 33.33, 33.34]);
    });
    it('ignora quem já está pago e considera o que já entrou', () => {
        const r = ratear([f('a', 1000, { status: 'pago' }), f('b', 600, { valor_recebido: 200 }), f('c', 400)], 400);
        expect(r).toEqual({ b: 200, c: 200 });
    });
    it('nunca aplica mais do que falta', () => {
        const r = ratear([f('a', 300), f('b', 200)], 9999);
        expect(r).toEqual({ a: 300, b: 200 });
        expect(ratear([f('a', 300)], 0)).toEqual({});
    });
});

describe('baixa parcial', () => {
    const lista = [f('a', 1000), f('b', 500), f('fora', 700)];
    it('anota a parte em cada freela e mantém pendente', () => {
        const r = aplicarBaixa(lista, ['a', 'b'], 600, '2026-12-01');
        expect(r.porFreela).toEqual({ a: 400, b: 200 });
        expect(r.quitados).toEqual([]);
        expect(r.freelas.map(x => [x.status, x.valor_recebido ?? null])).toEqual([['pendente', 400], ['pendente', 200], ['pendente', null]]);
    });
    it('a segunda baixa completa e marca como pago', () => {
        const um = aplicarBaixa(lista, ['a', 'b'], 600, '2026-12-01');
        const dois = aplicarBaixa(um.freelas, ['a', 'b'], 900, '2026-12-10');
        expect(dois.quitados.sort()).toEqual(['a', 'b']);
        expect(dois.freelas.slice(0, 2).map(x => [x.status, x.data_pagamento])).toEqual([['pago', '2026-12-10'], ['pago', '2026-12-10']]);
        expect(dois.aplicado).toBe(900);
    });
    it('desfazer devolve ao estado anterior', () => {
        const um = aplicarBaixa(lista, ['a', 'b'], 600, '2026-12-01');
        const dois = aplicarBaixa(um.freelas, ['a', 'b'], 900, '2026-12-10');
        const volta = desfazerBaixa(dois.freelas, dois.porFreela, dois.quitados);
        expect(volta.slice(0, 2).map(x => [x.status, x.valor_recebido, x.data_pagamento ?? null])).toEqual([['pendente', 400, null], ['pendente', 200, null]]);
        const zero = desfazerBaixa(volta, um.porFreela, um.quitados);
        expect(zero.slice(0, 2).map(x => x.valor_recebido)).toEqual([null, null]);
    });
});
