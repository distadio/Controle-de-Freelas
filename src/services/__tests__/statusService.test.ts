import { describe, expect, it } from 'vitest';
import { Freela } from '../../types';
import { comStatusAtual, hojeLocal } from '../statusService';

const freela = (extra: Partial<Freela>): Freela => ({
    id: 'f1', descricao: 'Show', valor: 100, data_evento: '2026-11-10', tipo_servico: 'show', categoria: 'som',
    status: 'pendente', declara_mei: false, created_at: '', updated_at: '', ...extra,
});

describe('hojeLocal', () => {
    it('usa o dia do aparelho, mesmo tarde da noite (toISOString daria o dia seguinte no Brasil)', () => {
        expect(hojeLocal(new Date(2026, 10, 29, 23, 30))).toBe('2026-11-29');
        expect(hojeLocal(new Date(2026, 0, 5, 0, 1))).toBe('2026-01-05');
    });
});

describe('comStatusAtual', () => {
    const hoje = '2026-11-29';
    it('marca como atrasada quando o vencimento já passou', () => {
        expect(comStatusAtual(freela({ data_vencimento: '2026-11-28' }), hoje).status).toBe('atrasada');
    });
    it('vence hoje ainda é pendente', () => {
        expect(comStatusAtual(freela({ data_vencimento: '2026-11-29' }), hoje).status).toBe('pendente');
    });
    it('volta a pendente quando o vencimento foi empurrado para frente', () => {
        expect(comStatusAtual(freela({ status: 'atrasada', data_vencimento: '2026-12-10' }), hoje).status).toBe('pendente');
    });
    it('não mexe em pago nem em quem não tem vencimento', () => {
        const pago = freela({ status: 'pago', data_vencimento: '2026-01-01' });
        const semVenc = freela({ status: 'pendente', data_vencimento: null });
        expect(comStatusAtual(pago, hoje)).toBe(pago);
        expect(comStatusAtual(semVenc, hoje)).toBe(semVenc);
    });
    it('devolve o mesmo objeto quando nada muda', () => {
        const f = freela({ data_vencimento: '2026-12-01' });
        expect(comStatusAtual(f, hoje)).toBe(f);
    });
});
