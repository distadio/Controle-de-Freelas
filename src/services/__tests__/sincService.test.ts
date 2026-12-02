import { describe, expect, it } from 'vitest';
import { Freela } from '../../types';
import { aoSubstituir, estaExcluido, lerExtras, mesclarDados, mesclarExcluidos, DadosSinc } from '../sincService';

const f = (id: string, updated = '2026-11-01T10:00:00.000Z', extra: Partial<Freela> = {}): Freela => ({
    id, descricao: id, valor: 100, data_evento: '2026-12-01', tipo_servico: 'show', categoria: 'som',
    status: 'pendente', declara_mei: false, created_at: '2026-11-01T10:00:00.000Z', updated_at: updated, ...extra,
});
const dados = (extra: Partial<DadosSinc> = {}): DadosSinc => ({
    freelas: [], bloqueios: [], invoices: [], compromissos: [], perfil: null, excluidos: {}, ...extra,
});
const AGORA = new Date('2026-11-30T12:00:00.000Z');

describe('registro de exclusões', () => {
    it('anota o que saiu e o que voltou', () => {
        const ex = aoSubstituir({}, [f('a'), f('b')], [f('a')], '2026-11-10T00:00:00.000Z');
        expect(ex).toEqual({ b: '2026-11-10T00:00:00.000Z' });
        expect(estaExcluido(ex, 'b')).toBe(true);
        const depois = aoSubstituir(ex, [f('a')], [f('a'), f('b')], '2026-11-11T00:00:00.000Z');
        expect(estaExcluido(depois, 'b')).toBe(false);
    });
    it('sem mudança devolve o mesmo objeto', () => {
        const ex = {};
        expect(aoSubstituir(ex, [f('a')], [f('a')])).toBe(ex);
    });
    it('item alterado depois da exclusão continua valendo', () => {
        const ex = { a: '2026-11-10T00:00:00.000Z' };
        expect(estaExcluido(ex, 'a', '2026-11-09T00:00:00.000Z')).toBe(true);
        expect(estaExcluido(ex, 'a', '2026-11-12T00:00:00.000Z')).toBe(false);
    });
    it('junta os dois lados pela anotação mais recente e esquece as antigas', () => {
        const r = mesclarExcluidos(
            { a: '2026-11-10T00:00:00.000Z', velho: '2024-01-01T00:00:00.000Z' },
            { a: 'r:2026-11-12T00:00:00.000Z', b: '2026-11-05T00:00:00.000Z' }, AGORA);
        expect(r).toEqual({ a: 'r:2026-11-12T00:00:00.000Z', b: '2026-11-05T00:00:00.000Z' });
    });
});

describe('mesclarDados', () => {
    it('junta o que foi lançado em cada lado', () => {
        const r = mesclarDados(dados({ freelas: [f('a')] }), dados({ freelas: [f('b')] }), AGORA);
        expect(r.dados.freelas.map(x => x.id).sort()).toEqual(['a', 'b']);
        expect(r.mudouNoAparelho).toBe(true);
        expect(r.mudouNaNuvem).toBe(true);
        expect(r.recebidos).toBe(1);
    });
    it('freela apagado no aparelho não volta da nuvem (mesmo a nuvem tendo mais)', () => {
        const r = mesclarDados(
            dados({ freelas: [f('a')], excluidos: { b: '2026-11-20T00:00:00.000Z' } }),
            dados({ freelas: [f('a'), f('b')] }), AGORA);
        expect(r.dados.freelas.map(x => x.id)).toEqual(['a']);
        expect(r.mudouNoAparelho).toBe(false);
        expect(r.mudouNaNuvem).toBe(true);
    });
    it('freela apagado em outro aparelho sai deste', () => {
        const r = mesclarDados(
            dados({ freelas: [f('a'), f('b')] }),
            dados({ freelas: [f('a')], excluidos: { b: '2026-11-20T00:00:00.000Z' } }), AGORA);
        expect(r.dados.freelas.map(x => x.id)).toEqual(['a']);
        expect(r.removidos).toBe(1);
    });
    it('no mesmo freela vale a alteração mais recente', () => {
        const r = mesclarDados(
            dados({ freelas: [f('a', '2026-11-02T00:00:00.000Z', { valor: 200 })] }),
            dados({ freelas: [f('a', '2026-11-05T00:00:00.000Z', { valor: 300 })] }), AGORA);
        expect(r.dados.freelas[0].valor).toBe(300);
        expect(r.recebidos).toBe(1);
    });
    it('lados iguais: nada a fazer', () => {
        const r = mesclarDados(dados({ freelas: [f('a'), f('b')] }), dados({ freelas: [f('b'), f('a')] }), AGORA);
        expect(r.mudouNoAparelho).toBe(false);
        expect(r.mudouNaNuvem).toBe(false);
    });
    it('desfaz conflito que apontava para freela excluído', () => {
        const r = mesclarDados(
            dados({ freelas: [f('a', undefined, { conflictWith: 'b' }), f('b')] }),
            dados({ excluidos: { b: '2026-11-20T00:00:00.000Z' } }), AGORA);
        expect(r.dados.freelas).toHaveLength(1);
        expect(r.dados.freelas[0].conflictWith).toBeUndefined();
    });
});

describe('favoritos e fichas de contratantes na sincronização', () => {
    const fav = (id: string, updated: string, valor: number) => ({ id, nome: id, dados: { valor }, diasParaVencer: 0, updated_at: updated });
    it('junta os dois lados; no mesmo favorito vale o alterado por último', () => {
        const r = mesclarDados(
            dados({ extras: { favoritos: [fav('a', '2026-12-01T10:00:00.000Z', 800)], contratantes: { 'casa x': { notas: 'local' } } } }),
            dados({ extras: { favoritos: [fav('a', '2026-12-02T10:00:00.000Z', 900), fav('b', '2026-11-01T10:00:00.000Z', 100)], contratantes: { 'casa x': { notas: 'nuvem' }, outro: { whatsapp: '11999990000' } }, clientes: { outro: { documento: '123' } } } }),
            AGORA);
        expect(r.dados.extras?.favoritos?.map(f => [f.id, f.dados.valor]).sort()).toEqual([['a', 900], ['b', 100]]);
        expect(r.dados.extras?.contratantes).toEqual({ 'casa x': { notas: 'local' }, outro: { whatsapp: '11999990000' } });
        expect(r.dados.extras?.clientes).toEqual({ outro: { documento: '123' } });
        expect(r.mudouNoAparelho).toBe(true);
        expect(r.mudouNaNuvem).toBe(true);
    });
    it('favorito apagado no aparelho não volta da nuvem', () => {
        const r = mesclarDados(
            dados({ excluidos: { b: '2026-11-20T00:00:00.000Z' } }),
            dados({ extras: { favoritos: [fav('b', '2026-11-01T10:00:00.000Z', 100)] } }), AGORA);
        expect(r.dados.extras?.favoritos).toEqual([]);
    });
    it('backup antigo, sem favoritos nem fichas, não apaga os do aparelho', () => {
        const local = dados({ freelas: [f('a')], extras: { favoritos: [fav('a1', '2026-12-01T10:00:00.000Z', 800)], contratantes: {}, clientes: {} } });
        const r = mesclarDados(local, dados({ freelas: [f('a')] }), AGORA);
        expect(r.dados.extras?.favoritos).toHaveLength(1);
        expect(r.mudouNoAparelho).toBe(false);
        expect(r.mudouNaNuvem).toBe(true);
    });
    it('lerExtras descarta o que não tem o formato esperado', () => {
        expect(lerExtras(undefined)).toBeUndefined();
        expect(lerExtras({ favoritos: 'x', contratantes: [] })).toBeUndefined();
        expect(lerExtras({ favoritos: [{ id: 'a', nome: 'A', dados: {} }, { nome: 'sem id' }] })?.favoritos).toHaveLength(1);
    });
});

describe('Meu caixa na sincronização', () => {
    const custo = (id: string, updated: string, valor: number) => ({ id, nome: id, valor, periodo: 'mensal' as const, inicio: '2026-01', updated_at: updated });
    it('junta custos e gastos; no mesmo custo vale o alterado por último; o apagado não volta', () => {
        const r = mesclarDados(
            dados({ extras: { custosFixos: [custo('net', '2026-12-02T10:00:00.000Z', 130)], metaCaixa: 0 }, excluidos: { velho: '2026-12-01T12:00:00.000Z' } }),
            dados({ extras: { custosFixos: [custo('net', '2026-12-01T10:00:00.000Z', 120), custo('velho', '2026-11-01T10:00:00.000Z', 50)], gastosAvulsos: [{ id: 'g', descricao: 'Cabo', valor: 80, data: '2026-12-01', updated_at: '' }], metaCaixa: 3000 } }),
            AGORA);
        expect(r.dados.extras?.custosFixos?.map(c => [c.id, c.valor])).toEqual([['net', 130]]);
        expect(r.dados.extras?.gastosAvulsos).toHaveLength(1);
        expect(r.dados.extras?.metaCaixa).toBe(3000);
    });
    it('lerExtras descarta custo sem valor e meta inválida', () => {
        const e = lerExtras({ custosFixos: [custo('a', '', 10), { id: 'b', nome: 'B', valor: 0, inicio: '2026-01' }, { nome: 'sem id', valor: 5 }], gastosAvulsos: 'x', metaCaixa: -1 });
        expect(e?.custosFixos?.map(c => c.id)).toEqual(['a']);
        expect(e?.gastosAvulsos).toBeUndefined();
        expect(e?.metaCaixa).toBeUndefined();
    });
});
