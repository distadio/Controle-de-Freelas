// No iPhone a biblioteca de APIs do Google (gapi) se recusa a abrir: o app roda em capacitor://localhost
// e ela só aceita endereços http. As chamadas que o app usa são poucas, então aqui elas vão direto para o
// Google, com os mesmos nomes e o mesmo formato de resposta (ver googleService.ts).

type Parametros = Record<string, string | undefined>;
interface Pedido { path: string; method?: string; params?: Parametros; headers?: Record<string, string>; body?: unknown }
export interface RespostaGoogle { status: number; statusText: string; body: string; result: any }

const RAIZ = 'https://www.googleapis.com';

export const criarGapiDireto = () => {
    let token: { access_token: string } | null = null;

    // Como a gapi: resolve com { result, body, status } e, em erro, rejeita com o mesmo formato (status 0 = sem rede)
    const request = async ({ path, method = 'GET', params = {}, headers = {}, body }: Pedido): Promise<RespostaGoogle> => {
        const url = new URL(path, RAIZ);
        Object.entries(params).forEach(([nome, valor]) => { if (valor !== undefined) url.searchParams.set(nome, valor); });
        const texto = body === undefined || typeof body === 'string' ? body : JSON.stringify(body);
        let r: Response;
        try {
            r = await fetch(url, {
                method,
                headers: {
                    ...(token ? { Authorization: `Bearer ${token.access_token}` } : {}),
                    ...(texto !== undefined && typeof body !== 'string' ? { 'Content-Type': 'application/json' } : {}),
                    ...headers,
                },
                body: texto,
                cache: 'no-store',
            });
        } catch (erro) {
            throw { status: 0, statusText: String(erro), body: '', result: null };
        }
        const conteudo = await r.text();
        let result: any = null;
        try { result = conteudo ? JSON.parse(conteudo) : null; } catch { /* não é JSON: fica só no body */ }
        const resposta = { status: r.status, statusText: r.statusText, body: conteudo, result };
        if (!r.ok) throw resposta;
        return resposta;
    };

    const parte = encodeURIComponent;
    const eventos = (calendarId: string, eventId?: string) => `/calendar/v3/calendars/${parte(calendarId)}/events${eventId ? `/${parte(eventId)}` : ''}`;

    return {
        load: (_nome: string, opcoes: { callback: () => void }) => opcoes.callback(),
        client: {
            init: async () => { /* nada a carregar */ },
            getToken: () => token,
            setToken: (novo: { access_token: string } | null) => { token = novo; },
            request,
            drive: {
                files: {
                    list: (params: Parametros) => request({ path: '/drive/v3/files', params }),
                    get: ({ fileId, ...params }: Parametros & { fileId: string }) => request({ path: `/drive/v3/files/${parte(fileId)}`, params }),
                },
            },
            calendar: {
                calendars: {
                    get: ({ calendarId }: { calendarId: string }) => request({ path: `/calendar/v3/calendars/${parte(calendarId)}` }),
                    insert: (agenda: object) => request({ path: '/calendar/v3/calendars', method: 'POST', body: agenda }),
                },
                events: {
                    insert: ({ calendarId, resource }: { calendarId: string; resource: object }) => request({ path: eventos(calendarId), method: 'POST', body: resource }),
                    update: ({ calendarId, eventId, resource }: { calendarId: string; eventId: string; resource: object }) => request({ path: eventos(calendarId, eventId), method: 'PUT', body: resource }),
                    delete: ({ calendarId, eventId }: { calendarId: string; eventId: string }) => request({ path: eventos(calendarId, eventId), method: 'DELETE' }),
                },
            },
        },
    };
};
