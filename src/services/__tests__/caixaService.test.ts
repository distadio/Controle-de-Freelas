import { describe, expect, it } from 'vitest';
import { Freela } from '../../types';
import { CustoFixo, GastoAvulso, custoNoMes, equilibrio, mediaPorFreela, normalizarCusto, projecao, resumoDoMes, somarMeses, totalFixos } from '../caixaService';

const freela = (extra: Partial<Freela>): Freela => ({
    id: 'f1', descricao: 'Show', valor: 1000, data_evento: '2026-12-05', tipo_servico: 'show', categoria: 'som',
    status: 'pendente', declara_mei: false, created_at: '', updated_at: '', ...extra,
});
const custo = (extra: Partial<CustoFixo>): CustoFixo => ({ id: 'c1', nome: 'Internet', valor: 120, periodo: 'mensal', inicio: '2026-01', updated_at: '', ...extra });
const custos = [custo({}), custo({ id: 'c2', nome: 'Seguro', valor: 1200, periodo: 'anual' }), custo({ id: 'c3', nome: 'Curso', valor: 200, inicio: '2026-03', fim: '2026-06' })];
const gastos: GastoAvulso[] = [{ id: 'g1', descricao: 'Cabo', valor: 80, data: '2026-12-10', updated_at: '' }, { id: 'g2', descricao: 'Mesa', valor: 500, data: '2026-11-10', updated_at: '' }];

describe('custos fixos', () => {
    it('soma meses passando pela virada do ano', () => {
        expect(somarMeses('2026-11', 3)).toBe('2027-02');
        expect(somarMeses('2026-02', -6)).toBe('2025-08');
    });
    it('o anual pesa 1/12 e o cancelado para de contar', () => {
        expect(custoNoMes(custos[1], '2026-12')).toBe(100);
        expect(custoNoMes(custos[2], '2026-06')).toBe(200);
        expect(custoNoMes(custos[2], '2026-07')).toBe(0);
        expect(custoNoMes(custos[2], '2026-02')).toBe(0);
        expect(totalFixos(custos, '2026-12')).toBe(220);
        expect(totalFixos(custos, '2026-04')).toBe(420);
    });
    it('não aceita custo sem nome ou sem valor', () => {
        expect(normalizarCusto({ nome: '  ', valor: 10 }, '2026-12')).toBeNull();
        expect(normalizarCusto({ nome: 'Luz', valor: 0 }, '2026-12')).toBeNull();
        expect(normalizarCusto({ nome: '  Luz   do estúdio ', valor: 99.999, dia: 40 }, '2026-12', 'agora')).toMatchObject({ nome: 'Luz do estúdio', valor: 100, dia: null, inicio: '2026-12', periodo: 'mensal', updated_at: 'agora' });
    });
});

describe('caixa do mês', () => {
    const freelas = [
        freela({ id: 'a', status: 'pago', data_pagamento: '2026-12-08' }), // entrou em dezembro
        freela({ id: 'b', valor: 800, data_evento: '2026-11-28', status: 'pago', data_pagamento: '2026-12-02' }), // evento de novembro, pago em dezembro
        freela({ id: 'c', valor: 600, data_evento: '2026-12-20', data_vencimento: '2027-01-10' }), // vence em janeiro
        freela({ id: 'd', valor: 500, data_evento: '2026-12-12', valor_recebido: 200, recebido_em: '2026-12-13', despesas: [{ descricao: 'Uber', valor: 50 }] }),
        freela({ id: 'e', valor: 400, data_evento: '2026-12-15', status: 'pago', data_pagamento: '2026-12-15', sub: { nome: 'Zé', integral: false, valor: 300, pago: true, data_pagamento: '2026-12-16' } }),
    ];
    const r = resumoDoMes(freelas, custos, gastos, '2026-12');

    it('conta o dinheiro pelo dia em que entrou', () => {
        expect(r.entrou).toBe(1000 + 800 + 200 + 400);
        expect(r.aReceber).toBe(300); // o resto do parcial; o de janeiro fica fora
    });
    it('junta as saídas: subs, despesas dos freelas, fixos e avulsos do mês', () => {
        expect(r).toMatchObject({ subs: 300, despesasFreelas: 50, fixos: 220, avulsos: 80, saiu: 650 });
        expect(r.saldo).toBe(2400 - 650);
        expect(r.previsto).toBe(2400 - 650 + 300);
    });
    it('projeta os meses seguintes com o que já está combinado', () => {
        const p = projecao(freelas, custos, gastos, '2027-01', 2);
        expect(p[0]).toEqual({ mes: '2027-01', entra: 600, sai: 220, saldo: 380 });
        expect(p[1]).toEqual({ mes: '2027-02', entra: 0, sai: 220, saldo: -220 });
    });
    it('calcula a média líquida por freela dos últimos meses', () => {
        // a 1000, b 800, c 600, d 450 (500 - 50), e 100 (400 - 300)
        expect(mediaPorFreela(freelas, '2026-12')).toEqual({ media: 590, quantos: 5 });
        expect(mediaPorFreela([], '2026-12')).toEqual({ media: 0, quantos: 0 });
    });
    it('ponto de equilíbrio: custos mais a retirada, e quantos freelas pagam o mês', () => {
        const e = equilibrio(r, 3000, 590);
        expect(e.necessario).toBe(220 + 80 + 3000);
        expect(e.coberto).toBe(2400 + 300 - 300 - 50);
        expect(e.falta).toBe(950);
        expect(e.percentual).toBe(71);
        expect(e.freelas).toBe(6);
        expect(e.faltamFreelas).toBe(2);
    });
    it('sem custos e sem meta o mês já está coberto; sem histórico não chuta número de freelas', () => {
        const vazio = equilibrio(resumoDoMes([], [], [], '2026-12'), 0, 0);
        expect(vazio).toMatchObject({ necessario: 0, falta: 0, percentual: 100, freelas: null, faltamFreelas: null });
    });
});
