import { describe, expect, it } from 'vitest';
import { Compromisso, Freela } from '../../types';
import { addDays, compromissoCobre, daysBetween, eachDate, freelaCobre, isMultiDay } from '../bloqueioService';
import { crc16, gerarPixCopiaECola, normalizarChavePix, validarChavePix } from '../pixService';
import { liquidoFreela, repasseSub, whatsappNumero } from '../subService';

const freela = (extra: Partial<Freela>): Freela => ({
    id: 'f1', descricao: 'Show', valor: 1000, data_evento: '2026-11-20', tipo_servico: 'show', categoria: 'som',
    status: 'pendente', declara_mei: false, created_at: '', updated_at: '', ...extra,
});

describe('datas da agenda', () => {
    it('soma dias atravessando mês, ano e horário de verão', () => {
        expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
        expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
        expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
        expect(daysBetween('2026-11-20', '2026-11-22')).toBe(2);
        expect(eachDate('2026-11-29', '2026-12-01')).toEqual(['2026-11-29', '2026-11-30', '2026-12-01']);
    });
    it('festival cobre todos os dias do período; freela comum, só o dia', () => {
        const festival = freela({ data_fim: '2026-11-22' });
        expect(isMultiDay(festival)).toBe(true);
        expect(freelaCobre(festival, '2026-11-21')).toBe(true);
        expect(freelaCobre(festival, '2026-11-23')).toBe(false);
        expect(freelaCobre(freela({}), '2026-11-21')).toBe(false);
    });
    it('compromisso do Mural marca todos os dias do curso', () => {
        const c: Compromisso = { id: 'c', titulo: 'Curso', data: '2026-12-12', data_fim: '2026-12-13', origem: 'mural', created_at: '' };
        expect(compromissoCobre(c, '2026-12-13')).toBe(true);
        expect(compromissoCobre(c, '2026-12-14')).toBe(false);
        expect(compromissoCobre({ ...c, data_fim: null }, '2026-12-13')).toBe(false);
    });
});

describe('sub', () => {
    it('repasse integral acompanha o valor; parcial usa o valor combinado', () => {
        const integral = freela({ sub: { nome: 'Rafa', integral: true, valor: 0, pago: false } });
        const parcial = freela({ sub: { nome: 'Rafa', integral: false, valor: 400, pago: false } });
        expect(repasseSub(integral)).toBe(1000);
        expect(liquidoFreela(integral)).toBe(0);
        expect(liquidoFreela(parcial)).toBe(600);
        expect(repasseSub(freela({}))).toBe(0);
    });
    it('monta o número do WhatsApp com ou sem +55', () => {
        expect(whatsappNumero('(11) 98888-7777')).toBe('5511988887777');
        expect(whatsappNumero('+55 11 98888-7777')).toBe('5511988887777');
        expect(whatsappNumero('1234')).toBeNull();
    });
});

describe('PIX copia e cola', () => {
    it('calcula o CRC16 do padrão (vetor de teste conhecido)', () => {
        expect(crc16('123456789')).toBe('29B1');
    });
    it('gera um código que fecha com o próprio CRC e leva chave, valor, nome e cidade sem acento', () => {
        const codigo = gerarPixCopiaECola({ chave: normalizarChavePix('telefone', '(11) 99999-9999'), nome: 'João Conceição', cidade: 'São Paulo', valor: 1234.5, txid: '2026-0001' });
        expect(codigo).toContain('+5511999999999');
        expect(codigo).toContain('54071234.50');
        expect(codigo).toContain('Joao Conceicao');
        expect(codigo).toContain('Sao Paulo');
        expect(crc16(codigo.slice(0, -4))).toBe(codigo.slice(-4));
    });
    it('valida as chaves', () => {
        expect(validarChavePix('cpf_cnpj', '123.456.789-09')).toBeNull();
        expect(validarChavePix('cpf_cnpj', '123')).not.toBeNull();
        expect(validarChavePix('email', 'a@b.com')).toBeNull();
        expect(validarChavePix('telefone', '99999')).not.toBeNull();
    });
});

describe('repetição mensal e despesas', () => {
    it('addMonths mantém o dia e respeita o fim do mês', async () => {
        const { addMonths } = await import('../bloqueioService');
        expect(addMonths('2026-01-15', 1)).toBe('2026-02-15');
        expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
        expect(addMonths('2026-11-30', 3)).toBe('2027-02-28');
        expect(addMonths('2026-12-10', 1)).toBe('2027-01-10');
    });
    it('despesas descontam só do líquido', async () => {
        const { liquidoFreela, totalDespesas, normalizarDespesas } = await import('../subService');
        const f = { valor: 500, despesas: [{ descricao: 'Transporte', valor: 40 }, { descricao: 'Alimentação', valor: 25.5 }] } as any;
        expect(totalDespesas(f)).toBe(65.5);
        expect(liquidoFreela(f)).toBe(434.5);
        expect(liquidoFreela({ valor: 500 } as any)).toBe(500);
        expect(normalizarDespesas([{ descricao: ' ', valor: 10 }, { descricao: 'x', valor: 0 }])).toEqual([{ descricao: 'Despesa', valor: 10 }]);
        expect(normalizarDespesas([])).toBeNull();
    });
});
