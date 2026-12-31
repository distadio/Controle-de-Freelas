import { afterEach, describe, expect, it, vi } from 'vitest';
import { criarGapiDireto } from '../gapiIphone';
import { falhaDaAgenda, isAuthError, sincronizarAgenda, findOrCreateCalendar, getCloudBackup, uploadBackup } from '../googleService';

// O que o app de iPhone usa no lugar da biblioteca do Google (gapi), que não abre em capacitor://

const responder = (...respostas: { status?: number; corpo?: unknown }[]) => {
    const fila = [...respostas];
    const espiao = vi.fn(async (_url: URL | string, _opcoes?: RequestInit) => {
        const { status = 200, corpo } = fila.shift() || {};
        return new Response(status === 204 ? null : typeof corpo === 'string' ? corpo : JSON.stringify(corpo ?? {}), { status });
    });
    vi.stubGlobal('fetch', espiao);
    return espiao;
};
const pedido = (espiao: ReturnType<typeof responder>, i = 0) => {
    const [url, o] = espiao.mock.calls[i];
    return { url: String(url), metodo: o?.method, cabecalhos: o?.headers as Record<string, string>, corpo: o?.body as string | undefined };
};
const comGapi = () => {
    const gapi = criarGapiDireto();
    gapi.client.setToken({ access_token: 'chave' });
    vi.stubGlobal('window', { gapi });
    const guardado: Record<string, string> = {};
    vi.stubGlobal('localStorage', { getItem: (k: string) => guardado[k] ?? null, setItem: (k: string, v: string) => { guardado[k] = v; }, removeItem: (k: string) => { delete guardado[k]; } });
    return gapi;
};

afterEach(() => { vi.unstubAllGlobals(); });

describe('Google direto no iPhone', () => {
    it('manda a chave da pessoa e devolve no formato da gapi', async () => {
        const f = responder({ corpo: { files: [{ id: '1', name: 'a' }] } });
        const r = await comGapi().client.drive.files.list({ q: "name='a' and trashed=false", fields: 'files(id, name)' });
        expect(r.result.files[0].id).toBe('1');
        const p = pedido(f);
        expect(p.url).toBe('https://www.googleapis.com/drive/v3/files?q=name%3D%27a%27+and+trashed%3Dfalse&fields=files%28id%2C+name%29');
        expect(p.cabecalhos.Authorization).toBe('Bearer chave');
    });

    it('erro do Google e falta de rede chegam como o app espera', async () => {
        const gapi = comGapi();
        responder({ status: 401, corpo: { error: { code: 401 } } });
        const vencido = await gapi.client.calendar.calendars.get({ calendarId: 'x' }).catch((e: unknown) => e);
        expect(isAuthError(vencido)).toBe(true);
        expect(falhaDaAgenda(vencido)).toBe('login');
        responder({ status: 403, corpo: { error: { code: 403, errors: [{ reason: 'rateLimitExceeded' }] } } });
        expect(falhaDaAgenda(await gapi.client.calendar.calendars.get({ calendarId: 'x' }).catch((e: unknown) => e))).toBe('muitos');
        vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Load failed'); }));
        expect(falhaDaAgenda(await gapi.client.calendar.calendars.get({ calendarId: 'x' }).catch((e: unknown) => e))).toBe('rede');
    });

    it('guarda e lê o backup no Drive', async () => {
        comGapi();
        const envio = responder({ corpo: { files: [{ id: 'arq', name: 'controle-freelas-backup.json' }] } }, { corpo: { id: 'arq' } });
        await uploadBackup([]);
        const p = pedido(envio, 1);
        expect([p.metodo, p.url]).toEqual(['PATCH', 'https://www.googleapis.com/upload/drive/v3/files/arq?uploadType=multipart']);
        expect(p.cabecalhos['Content-Type']).toMatch(/^multipart\/related; boundary=/);
        expect(p.corpo).toContain('"data":[]');
        responder({ corpo: { files: [{ id: 'arq', name: 'controle-freelas-backup.json' }] } }, { corpo: { data: [], timestamp: 't' } });
        expect((await getCloudBackup())?.timestamp).toBe('t');
    });

    it('cria a agenda e manda os compromissos', async () => {
        comGapi();
        const f = responder({ corpo: { id: 'minha@agenda' } }, { corpo: { id: 'ev1' } }, { status: 404, corpo: { error: { code: 404 } } }, { corpo: { id: 'ev2' } });
        const agenda = await findOrCreateCalendar();
        const r = await sincronizarAgenda(agenda, [], [
            { id: 'c1', titulo: 'Curso', data: '2027-01-20' } as any,
            { id: 'c2', titulo: 'Oficina', data: '2027-01-21', google_calendar_event_id: 'sumiu' } as any,
        ]);
        expect(r).toMatchObject({ enviados: 2, falharam: [], compromissos: { c1: 'ev1', c2: 'ev2' } });
        expect(f.mock.calls.map((_, i) => `${pedido(f, i).metodo} ${pedido(f, i).url.replace('https://www.googleapis.com/calendar/v3/calendars', '')}`)).toEqual([
            'POST ', 'POST /minha%40agenda/events', 'PUT /minha%40agenda/events/sumiu', 'POST /minha%40agenda/events',
        ]);
        expect(JSON.parse(pedido(f, 1).corpo!).summary).toContain('Curso');
    });

    it('apagar um evento (resposta vazia) não dá erro', async () => {
        const gapi = comGapi();
        responder({ status: 204 });
        expect((await gapi.client.calendar.events.delete({ calendarId: 'a', eventId: 'b' })).status).toBe(204);
    });
});
