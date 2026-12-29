import { describe, expect, it } from 'vitest';
import { Freela } from '../../types';
import { LEMBRETES_PADRAO, diasDaSemana, lembretesDoDia, lembretesNovos, vencimentoDoDas } from '../lembreteService';
import { fichasDeContratantes, habitoDePagamento } from '../contratanteService';

const f = (extra: Partial<Freela>): Freela => ({
    id: 'f1', descricao: 'Show', valor: 500, data_evento: '2026-12-01', tipo_servico: 'show', categoria: 'som',
    status: 'pendente', declara_mei: false, created_at: '', updated_at: '', ...extra,
});
const HOJE = '2026-11-30';
const AGORA = new Date('2026-11-30T12:00:00');

describe('lembretes do dia', () => {
    it('avisa do freela de amanhã e do vencimento de hoje', () => {
        const lista = lembretesDoDia([
            f({ id: 'a', horario_inicio: '20:00', local: 'Clube' }),
            f({ id: 'b', data_evento: '2026-11-10', data_vencimento: HOJE }),
            f({ id: 'c', data_evento: '2026-11-10', data_vencimento: HOJE, status: 'pago' }),
            f({ id: 'd', data_evento: '2026-12-20' }),
        ], HOJE, LEMBRETES_PADRAO, AGORA);
        expect(lista.map(l => l.id)).toEqual(['freela:a:amanha', 'venc:b:2026-11-30']);
        expect(lista[0].titulo).toBe('Amanhã às 20:00: Show');
    });
    it('freela com sub não gera aviso de presença; entrega próxima gera', () => {
        const lista = lembretesDoDia([
            f({ id: 'a', sub: { nome: 'Zé', integral: true, valor: 500, pago: false } }),
            f({ id: 'e', data_evento: '2026-12-02', entrega: { entregue: false } }),
        ], HOJE, LEMBRETES_PADRAO, AGORA);
        expect(lista.map(l => l.tipo)).toEqual(['entrega']);
    });
    it('DAS: só para quem declara MEI e perto do dia 20 (ou do dia útil seguinte)', () => {
        expect(vencimentoDoDas('2026-11-05')).toBe('2026-11-20'); // sexta
        expect(vencimentoDoDas('2026-12-05')).toBe('2026-12-21'); // dia 20 é domingo
        const mei = [f({ data_evento: '2026-10-01', declara_mei: true })];
        expect(lembretesDoDia(mei, '2026-11-17', LEMBRETES_PADRAO, AGORA).map(l => l.id)).toEqual(['das:2026-11-20']);
        expect(lembretesDoDia(mei, '2026-11-10', LEMBRETES_PADRAO, AGORA)).toEqual([]);
        expect(lembretesDoDia([f({ data_evento: '2026-10-01' })], '2026-11-17', LEMBRETES_PADRAO, AGORA)).toEqual([]);
    });
    it('respeita o que foi desligado e não repete o que já avisou', () => {
        const dados = [f({ id: 'a' })];
        expect(lembretesDoDia(dados, HOJE, { ...LEMBRETES_PADRAO, freela: false }, AGORA)).toEqual([]);
        const lista = lembretesDoDia(dados, HOJE, LEMBRETES_PADRAO, AGORA);
        expect(lembretesNovos(lista, ['freela:a:amanha'])).toEqual([]);
        expect(lembretesNovos(lista, [])).toHaveLength(1);
    });
});

describe('minha semana', () => {
    it('distribui freelas, entregas e vencimentos pelos dias', () => {
        const dias = diasDaSemana(HOJE, [
            f({ id: 'a' }),
            f({ id: 'fest', data_evento: '2026-12-03', data_fim: '2026-12-04' }),
            f({ id: 'e', data_evento: '2026-12-02', entrega: { entregue: false } }),
            f({ id: 'v', data_evento: '2026-11-01', data_vencimento: '2026-12-05' }),
        ], [{ id: 'b', tipo: 'ferias', data_inicio: '2026-12-06', data_fim: '2026-12-06', created_at: '' }], []);
        expect(dias).toHaveLength(7);
        expect(dias[0].livre).toBe(true);
        expect(dias[1].freelas.map(x => x.id)).toEqual(['a']);
        expect(dias[2].entregas.map(x => x.id)).toEqual(['e']);
        expect(dias[3].freelas.map(x => x.id)).toEqual(['fest']);
        expect(dias[4].freelas.map(x => x.id)).toEqual(['fest']);
        expect(dias[5].vencimentos.map(x => x.id)).toEqual(['v']);
        expect(dias[5].livre).toBe(true);
        expect(dias[6].bloqueio?.id).toBe('b');
    });
});

describe('ficha do contratante', () => {
    it('junta grafias diferentes e calcula totais e hábito de pagamento', () => {
        const fichas = fichasDeContratantes([
            f({ id: 'a', contratante: 'Casa X', data_evento: '2026-10-01', status: 'pago', data_pagamento: '2026-10-11', data_vencimento: '2026-10-15' }),
            f({ id: 'b', contratante: 'casa  x', data_evento: '2026-11-01', status: 'pago', data_pagamento: '2026-11-21', data_vencimento: '2026-11-10' }),
            f({ id: 'c', contratante: 'Casa X', data_evento: '2026-12-10', valor: 300 }),
            f({ id: 'd', contratante: 'Outro', data_evento: '2026-11-05', status: 'atrasada', valor: 900 }),
            f({ id: 'e', contratante: '' }),
        ], HOJE);
        expect(fichas.map(x => x.nome)).toEqual(['Outro', 'Casa X']);
        const casa = fichas[1];
        expect(casa.freelas).toHaveLength(3);
        expect(casa.total).toBe(1300);
        expect(casa.recebido).toBe(1000);
        expect(casa.aberto).toBe(300);
        expect(casa.ultimo).toBe('2026-11-01');
        expect(casa.proximo).toBe('2026-12-10');
        expect(casa.diasParaPagar).toBe(15);
        expect(habitoDePagamento(casa)).toBe('Costuma pagar 15 dias depois do evento, 1 de 2 pagos depois do vencimento.');
        expect(fichas[0].atrasado).toBe(900);
        expect(habitoDePagamento(fichas[0])).toBeNull();
    });
});

describe('lembretes com hora marcada (app das lojas)', () => {
    const agora = new Date('2026-11-30T12:00:00');
    it('agenda a véspera às 18h e o dia às 9h, só no futuro e dentro do prazo', async () => {
        const { lembretesAgendaveis } = await import('../lembreteService');
        const lista = lembretesAgendaveis([
            f({ id: 'a', data_evento: '2026-12-02', horario_inicio: '20:00', local: 'Clube' }),
            f({ id: 'hoje', data_evento: '2026-11-30' }),
            f({ id: 'longe', data_evento: '2027-03-01' }),
            f({ id: 'v', data_evento: '2026-11-01', data_vencimento: '2026-12-05', valor: 300 }),
        ], agora);
        expect(lista.map(l => [l.titulo, l.quando.getHours(), l.quando.getDate()])).toEqual([
            ['Amanhã às 20:00: Show', 18, 1],
            ['Hoje às 20:00: Show', 9, 2],
            ['Pagamento vence hoje: R$ 300,00', 9, 5],
        ]);
        expect(new Set(lista.map(l => l.id)).size).toBe(lista.length);
        expect(lista.every(l => Number.isInteger(l.id) && l.id > 0)).toBe(true);
    });
    it('respeita o que foi desligado e inclui o DAS de quem declara MEI', async () => {
        const { lembretesAgendaveis, LEMBRETES_PADRAO: P } = await import('../lembreteService');
        const dados = [f({ id: 'a', data_evento: '2026-12-02', declara_mei: true })];
        expect(lembretesAgendaveis(dados, agora, { ...P, freela: false, das: false })).toEqual([]);
        const comDas = lembretesAgendaveis(dados, agora, { ...P, freela: false });
        expect(comDas.map(l => l.titulo)).toContain('O DAS do MEI vence hoje');
    });
});

// ---- Baixa por contratante (sem invoice)
import { aReceberPorMes, abertoPorMes, freelasEmAberto } from '../contratanteService';
import { aplicarBaixa, desfazerBaixa, quitarPorAntiguidade, recebidoDe } from '../recebimentoService';

describe('baixa por contratante', () => {
    const f = (id: string, contratante: string, valor: number, data: string, extra: Record<string, unknown> = {}) => ({
        id, descricao: id, valor, data_evento: data, tipo_servico: 'show', categoria: 'som', status: 'pendente', declara_mei: false,
        contratante, created_at: data, updated_at: data, ...extra,
    }) as any;
    const freelas = [
        f('a', 'Casa Lume', 1000, '2026-10-05'),
        f('b', 'Casa Lume', 500, '2026-11-10', { status: 'atrasada' }),
        f('c', 'casa lume ', 800, '2026-11-20'),
        f('d', 'Agência Foco', 700, '2026-11-02'),
        f('e', 'Casa Lume', 900, '2026-09-01', { status: 'pago', data_pagamento: '2026-09-10' }),
    ];
    const fichas = fichasDeContratantes(freelas, '2026-12-01');
    const lume = fichas.find(x => x.chave.startsWith('casa'))!;

    it('mostra quem deve em cada mês e o total do mês', () => {
        const meses = aReceberPorMes(fichas);
        expect(meses.map(m => m.mes)).toEqual(['2026-10', '2026-11']);
        expect(meses[0].total).toBe(1000);
        expect(meses[1].total).toBe(2000);
        expect(meses[1].devedores.map(d => d.aberto)).toEqual([1300, 700]);
        expect(meses[1].atrasado).toBe(500);
        expect(meses.reduce((s, m) => s + m.total, 0)).toBe(fichas.reduce((s, x) => s + x.aberto, 0));
    });

    it('lista o aberto do contratante mês a mês', () => {
        expect(abertoPorMes(lume)).toEqual([{ mes: '2026-10', aberto: 1000, freelas: 1 }, { mes: '2026-11', aberto: 1300, freelas: 2 }]);
        expect(freelasEmAberto(lume, '2026-11').map(x => x.id).sort()).toEqual(['b', 'c']);
    });

    it('quita do mais antigo para o mais novo e deixa só o último em parte', () => {
        const abertos = freelasEmAberto(lume);
        expect(quitarPorAntiguidade(abertos, 1700)).toEqual({ a: 1000, b: 500, c: 200 });
        const r = aplicarBaixa(freelas, abertos.map(x => x.id), 1700, '2026-12-01', 'agora', quitarPorAntiguidade);
        expect(r.aplicado).toBe(1700);
        expect(r.quitados).toEqual(['a', 'b']);
        const por = Object.fromEntries(r.freelas.map(x => [x.id, x]));
        expect(por.a.status).toBe('pago');
        expect(por.a.data_pagamento).toBe('2026-12-01');
        expect(por.b.status).toBe('pago');
        expect(por.c.status).toBe('pendente');
        expect(recebidoDe(por.c)).toBe(200);
        expect(por.d).toBe(freelas[3]); // outro contratante: intocado
    });

    it('nunca aplica mais do que está em aberto e a baixa de um mês não mexe nos outros', () => {
        const doMes = freelasEmAberto(lume, '2026-11');
        const r = aplicarBaixa(freelas, doMes.map(x => x.id), 5000, '2026-12-01', 'agora', quitarPorAntiguidade);
        expect(r.aplicado).toBe(1300);
        expect(r.freelas.find(x => x.id === 'a')!.status).toBe('pendente');
    });

    it('desfazer devolve tudo como estava', () => {
        const abertos = freelasEmAberto(lume);
        const r = aplicarBaixa(freelas, abertos.map(x => x.id), 1700, '2026-12-01', 'agora', quitarPorAntiguidade);
        const volta = desfazerBaixa(r.freelas, r.porFreela, r.quitados, 'depois');
        volta.forEach((x, i) => {
            expect(recebidoDe(x)).toBe(recebidoDe(freelas[i]));
            expect(x.status === 'pago').toBe(freelas[i].status === 'pago');
        });
    });
});
