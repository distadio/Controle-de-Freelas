import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Compromisso, Freela } from '../../types';
import { falhaDaAgenda, findOrCreateCalendar, sincronizarAgenda } from '../googleService';
import { lerExtras, mesclarExtras } from '../sincService';

const CHAVE = 'freela_calendar_id';
const erro = (code: number, reason = '') => ({ status: code, result: { error: { code, errors: [{ reason }] } } });
const f = (id: string, extra: Partial<Freela> = {}): Freela => ({
    id, descricao: id, valor: 100, data_evento: '2026-12-10', tipo_servico: 'show', categoria: 'som',
    status: 'pendente', declara_mei: false, created_at: '', updated_at: '', ...extra,
});

// Google de mentira: responde como o de verdade com a permissão calendar.app.created
let agendas: Record<string, Record<string, any>>;
let falhar: ((metodo: string, p: any) => any) | null;
let n = 0;
beforeEach(() => {
    agendas = {}; falhar = null; n = 0;
    const guardado: Record<string, string> = {};
    vi.stubGlobal('localStorage', { getItem: (k: string) => guardado[k] ?? null, setItem: (k: string, v: string) => { guardado[k] = v; }, removeItem: (k: string) => { delete guardado[k]; } });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const responder = (metodo: string, fazer: (p: any) => any) => async (p: any) => {
        const e = falhar?.(metodo, p);
        if (e) throw e;
        return { result: fazer(p) };
    };
    const da = (id: string) => { if (!agendas[id]) throw erro(404, 'notFound'); return agendas[id]; };
    vi.stubGlobal('window', { gapi: { client: { calendar: {
        calendarList: { list: async () => { throw erro(403, 'insufficientPermissions'); } },
        calendars: {
            get: responder('get', p => (da(p.calendarId), { id: p.calendarId })),
            insert: responder('criar', () => { const id = `agenda${++n}`; agendas[id] = {}; return { id }; }),
        },
        events: {
            insert: responder('inserir', p => { const id = `ev${++n}`; da(p.calendarId)[id] = p.resource; return { id }; }),
            update: responder('atualizar', p => { const a = da(p.calendarId); if (!a[p.eventId]) throw erro(404, 'notFound'); a[p.eventId] = p.resource; return { id: p.eventId }; }),
        },
    } } } });
});

describe('agenda do Google', () => {
    it('aparelho novo: cria a agenda sem pedir a lista de agendas, que a permissão não cobre', async () => {
        const id = await findOrCreateCalendar(null);
        expect(Object.keys(agendas)).toEqual([id]);
        expect(await findOrCreateCalendar(null)).toBe(id);
        expect(Object.keys(agendas)).toHaveLength(1);
    });
    it('outro aparelho usa a agenda que veio do backup', async () => {
        agendas.doBackup = {}; agendas.daqui = {};
        localStorage.setItem(CHAVE, 'daqui');
        expect(await findOrCreateCalendar('doBackup')).toBe('doBackup');
        expect(localStorage.getItem(CHAVE)).toBe('doBackup');
    });
    it('agenda apagada: cria outra; login vencido ou sem internet: não cria', async () => {
        localStorage.setItem(CHAVE, 'apagada');
        expect(await findOrCreateCalendar(null)).toBe('agenda1');
        for (const e of [erro(401), erro(403, 'insufficientPermissions'), new Error('Failed to fetch')]) {
            falhar = m => (m === 'get' ? e : null);
            await expect(findOrCreateCalendar(null)).rejects.toBe(e);
        }
        expect(Object.keys(agendas)).toEqual(['agenda1']);
    });
    it('sincronizar duas vezes atualiza, não duplica', async () => {
        agendas.a = {};
        const curso: Compromisso = { id: 'c', titulo: 'Curso', data: '2026-12-11', origem: 'mural', created_at: '' };
        const um = await sincronizarAgenda('a', [f('x'), f('y')], [curso]);
        expect([um.enviados, um.motivo, Object.keys(agendas.a).length]).toEqual([3, null, 3]);
        const dois = await sincronizarAgenda('a', [f('x', { google_calendar_event_id: um.freelas.x }), f('y', { google_calendar_event_id: um.freelas.y })], [{ ...curso, google_calendar_event_id: um.compromissos.c }]);
        expect([dois.enviados, dois.freelas, dois.compromissos, Object.keys(agendas.a).length]).toEqual([3, {}, {}, 3]);
    });
    it('evento que não existe mais é criado de novo', async () => {
        agendas.a = {};
        const r = await sincronizarAgenda('a', [f('x', { google_calendar_event_id: 'de-outra-agenda' })], []);
        expect(r.motivo).toBeNull();
        expect(Object.keys(agendas.a)).toEqual([r.freelas.x]);
    });
    it('se a internet cai no meio, o que já foi fica anotado e o resto não é tentado', async () => {
        agendas.a = {};
        let vezes = 0;
        falhar = m => (m === 'inserir' && ++vezes === 3 ? new Error('Failed to fetch') : null);
        const r = await sincronizarAgenda('a', [f('1'), f('2'), f('3'), f('4')], []);
        expect([Object.keys(r.freelas), r.enviados, r.falharam, r.motivo, vezes]).toEqual([['1', '2'], 2, ['3'], 'rede', 3]);
    });
    it('um evento recusado não impede os outros', async () => {
        agendas.a = {};
        falhar = (m, p) => (m === 'inserir' && p.resource.summary === '2' ? erro(400, 'invalid') : null);
        const r = await sincronizarAgenda('a', [f('1'), f('2'), f('3')], []);
        expect([Object.keys(r.freelas), r.falharam, r.motivo]).toEqual([['1', '3'], ['2'], 'outra']);
    });
    it('quando o Google pede calma, espera e repete', async () => {
        vi.useFakeTimers();
        agendas.a = {};
        let vezes = 0;
        falhar = m => (m === 'inserir' && ++vezes <= 2 ? erro(403, 'rateLimitExceeded') : null);
        const p = sincronizarAgenda('a', [f('1')], []);
        await vi.runAllTimersAsync();
        expect((await p).enviados).toBe(1);
        vi.useRealTimers();
    });
    it('traduz as respostas do Google', () => {
        expect([erro(401), erro(403, 'insufficientPermissions'), erro(403, 'userRateLimitExceeded'), erro(404), erro(410), erro(503), erro(400), new Error('x')].map(falhaDaAgenda))
            .toEqual(['login', 'permissao', 'muitos', 'sumiu', 'sumiu', 'rede', 'outra', 'rede']);
    });
    it('a agenda de cada conta viaja no backup, e vale a da nuvem', () => {
        expect(mesclarExtras({ agendasGoogle: { 'a@x': 'local', 'b@x': 'b' } }, { agendasGoogle: { 'a@x': 'nuvem' } }).agendasGoogle).toEqual({ 'a@x': 'nuvem', 'b@x': 'b' });
        expect(lerExtras({ agendasGoogle: { 'a@x': 'id', ruim: 3 } })?.agendasGoogle).toEqual({ 'a@x': 'id' });
    });
});
