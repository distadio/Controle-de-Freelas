import { Freela, CloudBackupInfo, Bloqueio, Compromisso } from '../types';
import type { Perfil } from './perfilService';
import type { InvoiceRegistro } from './invoiceService';
import { addDays, isMultiDay } from './bloqueioService';
import { rotuloCategoria, rotuloTipoServico } from './rotuloService';
import { lerExtras } from './sincService';
import { ehIphone, ehNativo } from './nativoService';
import { criarGapiDireto } from './gapiIphone';

declare global {
    interface Window {
        gapi: any;
        google: any;
    }
}

// ✅ CLIENT ID DO PROJETO "CONTROLE DE FREELAS"
const CLIENT_ID = '542665329030-t7djtrtqqctm9soleiqg6nbiipvng7sr.apps.googleusercontent.com';

function getCheckedApiKey(): string {
    const apiKey = process.env.API_KEY;
    if (!apiKey) {
        throw new Error("VITE_GOOGLE_API_KEY is not defined. Please check your environment variables or GitHub Secrets.");
    }
    return apiKey;
}

const SCOPES = 'https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/calendar.app.created https://www.googleapis.com/auth/userinfo.profile https://www.googleapis.com/auth/userinfo.email';
const DISCOVERY_DOCS = [
    "https://www.googleapis.com/discovery/v1/apis/drive/v3/rest",
    "https://www.googleapis.com/discovery/v1/apis/calendar/v3/rest"
];

const BACKUP_FILENAME = 'controle-freelas-backup.json';
const CALENDAR_NAME = 'Controle de Freelas';
const CALENDAR_ID_STORAGE_KEY = 'freela_calendar_id';

let tokenClient: any = null;

// ---- Login lembrado neste aparelho
// O Google só entrega, a um app que roda no navegador, uma chave que vale cerca de 1 hora.
// Guardamos essa chave e o e-mail: enquanto ela vale, o app abre já conectado; depois disso,
// no primeiro toque na tela, pedimos outra ao Google sem a pessoa precisar escolher conta de novo.
const SESSAO_KEY = 'controle_freelas_google_sessao';
export const EVENTO_GOOGLE_CONECTADO = 'controle-freelas:google-conectado';
interface SessaoGoogle { access_token?: string; expira?: number; email?: string }

const lerSessao = (): SessaoGoogle => {
    try { return JSON.parse(localStorage.getItem(SESSAO_KEY) || '{}') || {}; } catch { return {}; }
};
const gravarSessao = (s: SessaoGoogle) => { try { localStorage.setItem(SESSAO_KEY, JSON.stringify(s)); } catch { /* sem espaço: vale só agora */ } };
export const esquecerSessaoGoogle = () => { try { localStorage.removeItem(SESSAO_KEY); } catch { /* nada a fazer */ } };
export const lembrarEmailGoogle = (email: string) => { if (email) gravarSessao({ ...lerSessao(), email }); };
export const emailGoogleLembrado = (): string | null => lerSessao().email || null;
// A chave guardada ainda vale? (com 2 minutos de folga)
export const tokenGoogleValido = (agora: number = Date.now()): string | null => {
    const s = lerSessao();
    return s.access_token && s.expira && s.expira > agora + 120000 ? s.access_token : null;
};

let renovando = false; // pedido automático: se falhar, não incomoda com aviso
let esperandoToken: ((token: string | null) => void) | null = null; // quem chamou pedirTokenCompleto
const entregarToken = (token: string | null) => { esperandoToken?.(token); esperandoToken = null; };

// Chave vencida de quem já estava conectado: renova no primeiro toque na tela (o navegador só
// deixa abrir a janela do Google a partir de um toque). A janela abre e fecha sozinha.
const armarRenovacao = (email: string) => {
    const renovar = () => {
        if (!tokenClient || window.gapi?.client?.getToken?.()) return;
        renovando = true;
        try {
            tokenClient.requestAccessToken({ prompt: '', login_hint: email });
        } catch {
            renovando = false;
        }
    };
    document.addEventListener('click', renovar, { capture: true, once: true });
};
let inicializacao: Promise<void> | null = null;
let authCallback: ((tokenResponse: any) => void) | null = null;

const GOOGLE_SCRIPTS = ['https://apis.google.com/js/api.js', 'https://accounts.google.com/gsi/client'];

// Os scripts do Google são carregados aqui (e não no index.html) para o app abrir
// normalmente sem internet: sem rede a carga falha em silêncio e é tentada de novo
// quando a conexão volta ou quando o usuário toca em "entrar".
const carregarScript = (src: string): Promise<void> => new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
        script.remove();
        reject(new Error(`Falha ao carregar ${src}`));
    };
    document.head.appendChild(script);
});

// No app das lojas o login é do aparelho (googleNativo): só a biblioteca das APIs é carregada
const googleCarregado = () => !!(window.gapi && (ehNativo() || window.google?.accounts?.oauth2));
const ESCOPOS_NATIVO = SCOPES.split(' ').filter(e => !e.includes('userinfo'));
const VALIDADE_NATIVA = 1800; // o aparelho não diz quanto falta para a chave vencer: renovamos a cada meia hora

// Faz o papel da janela do Google do navegador, com a mesma interface (requestAccessToken)
const clienteNativo = (aoResponder: (r: any) => void, aoFalhar: () => void) => ({
    requestAccessToken: () => {
        const automatico = renovando;
        import('./googleNativo')
            .then(m => m.entrarGoogleNativo(CLIENT_ID, ESCOPOS_NATIVO, automatico))
            .then(token => (token ? aoResponder({ access_token: token, expires_in: VALIDADE_NATIVA }) : aoFalhar()))
            .catch((erro) => {
                console.error('Login do Google no aparelho:', erro);
                aoFalhar();
                if (!automatico) alert('Não foi possível entrar com o Google. Tente de novo.');
            });
    },
});

const inicializar = async () => {
    if (ehIphone() && !window.gapi) window.gapi = criarGapiDireto(); // a biblioteca do Google não abre no iPhone
    if (!googleCarregado()) {
        await Promise.all(GOOGLE_SCRIPTS.slice(0, ehNativo() ? 1 : 2).map(carregarScript));
    }
    if (!googleCarregado()) throw new Error('Bibliotecas do Google indisponíveis');

    await new Promise<void>((resolve, reject) => {
        window.gapi.load('client', { callback: resolve, onerror: () => reject(new Error('Falha ao carregar o cliente do Google')) });
    });

    // No app das lojas as chamadas vão só com a chave da pessoa: a chave de API do site é
    // restrita ao endereço do site e seria recusada ali.
    await window.gapi.client.init(ehNativo() ? { discoveryDocs: DISCOVERY_DOCS } : {
        apiKey: getCheckedApiKey(),
        discoveryDocs: DISCOVERY_DOCS,
    });

    const aoResponder = (response: any) => {
            const automatico = renovando;
            renovando = false;
            if (response.access_token) {
                window.gapi.client.setToken({ access_token: response.access_token });
                gravarSessao({ ...lerSessao(), access_token: response.access_token, expira: Date.now() + (Number(response.expires_in) || 3600) * 1000 });
                authCallback?.(response);
                entregarToken(response.access_token);
            } else {
                console.error('Erro na autenticação do Google:', response);
                if (automatico) esquecerSessaoGoogle(); // não insiste: a pessoa entra de novo quando quiser
                authCallback?.(null);
                entregarToken(null);
                if (!automatico && response.error && response.error !== 'access_denied') {
                    alert('Não foi possível entrar com o Google. Tente de novo.');
                }
            }
    };
    // Janela fechada ou bloqueada: só volta ao estado "desconectado"
    const aoFalhar = () => {
        if (renovando) esquecerSessaoGoogle();
        renovando = false;
        authCallback?.(null);
        entregarToken(null);
    };
    tokenClient = ehNativo() ? clienteNativo(aoResponder, aoFalhar) : window.google.accounts.oauth2.initTokenClient({
        client_id: CLIENT_ID,
        scope: SCOPES,
        // Não herda permissões concedidas em versões antigas do app (ex: o escopo
        // "calendar" completo, que é sensível e dispara o aviso de app não verificado).
        include_granted_scopes: false,
        callback: aoResponder,
        error_callback: aoFalhar,
    });

    // Já estava conectado neste aparelho: retoma sem pedir nada, ou renova no primeiro toque
    const guardado = tokenGoogleValido();
    if (guardado) {
        window.gapi.client.setToken({ access_token: guardado });
        authCallback?.({ access_token: guardado });
    } else {
        const email = emailGoogleLembrado();
        if (email) armarRenovacao(email);
    }
};

// Pode ser chamada várias vezes: reaproveita a inicialização em andamento e,
// se ela falhou (sem internet), tenta de novo na próxima chamada.
export const initGoogleClient = (callback: (tokenResponse: any) => void): Promise<void> => {
    authCallback = callback;
    if (!inicializacao) {
        inicializacao = inicializar().catch((error) => {
            inicializacao = null;
            tokenClient = null;
            throw error;
        });
    }
    return inicializacao;
};

// O Google só mostra a tela de permissões quando ainda falta alguma; quem já autorizou passa direto
const pedirToken = (dicaEmail?: string | null) => {
    const email = dicaEmail || emailGoogleLembrado();
    tokenClient.requestAccessToken({ prompt: '', ...(email ? { login_hint: email } : {}) });
};

// Um login só para tudo: a mesma chave conecta o backup, a agenda e a conta do app.
// Se o aparelho já está conectado ao Google, devolve a chave guardada sem abrir janela nenhuma.
export const pedirTokenCompleto = async (dicaEmail?: string): Promise<string | null> => {
    try {
        if (!tokenClient) {
            if (!authCallback) throw new Error('login do Google ainda não preparado');
            await initGoogleClient(authCallback);
        }
    } catch {
        return pedirTokenIdentidade(dicaEmail); // sem o cliente completo: entra só na conta
    }
    const guardado = window.gapi?.client?.getToken?.() ? tokenGoogleValido() : null;
    if (guardado) return guardado;
    return new Promise<string | null>((resolve) => {
        entregarToken(null);
        esperandoToken = resolve;
        pedirToken(dicaEmail);
    });
};

// Retorna false quando não deu para abrir o login (sem internet)
export const signIn = async (): Promise<boolean> => {
    try {
        if (!tokenClient) {
            if (!authCallback) return false;
            await initGoogleClient(authCallback);
        }
        pedirToken();
        return true;
    } catch (error) {
        console.error('Erro ao iniciar o login do Google:', error);
        alert('Não foi possível conectar ao Google. Verifique sua internet e tente de novo.');
        return false;
    }
};

// Reserva para quando o cliente completo não carregou: pede ao Google um token que só diz QUEM
// é a pessoa (nome, e-mail, foto), sem acesso ao Drive nem à Agenda.
// Devolve null se a pessoa fechou a janela ou o Google não respondeu.
export const pedirTokenIdentidade = async (dicaEmail?: string): Promise<string | null> => {
    if (ehNativo()) {
        try {
            return await (await import('./googleNativo')).entrarGoogleNativo(CLIENT_ID, [], false);
        } catch {
            return null;
        }
    }
    if (!window.google?.accounts?.oauth2) {
        try {
            await carregarScript('https://accounts.google.com/gsi/client');
        } catch {
            return null;
        }
    }
    if (!window.google?.accounts?.oauth2) return null;
    return new Promise<string | null>((resolve) => {
        const cliente = window.google.accounts.oauth2.initTokenClient({
            client_id: CLIENT_ID,
            scope: 'openid email profile',
            include_granted_scopes: false,
            callback: (resposta: any) => resolve(resposta?.access_token || null),
            error_callback: () => resolve(null),
        });
        cliente.requestAccessToken({ prompt: '', ...(dicaEmail ? { login_hint: dicaEmail } : {}) });
    });
};

export const signOut = () => {
    const token = window.gapi?.client?.getToken?.() ?? null;
    if (ehNativo()) void import('./googleNativo').then(m => m.sairGoogleNativo(CLIENT_ID));
    if (token !== null) {
        window.google?.accounts?.oauth2?.revoke(token.access_token, () => {
            console.log("✅ Token revoked");
        });
        window.gapi.client.setToken(null);
        localStorage.removeItem(CALENDAR_ID_STORAGE_KEY);
    }
    esquecerSessaoGoogle(); // sair de verdade: o aparelho deixa de lembrar o login
};

// Lança em caso de erro (rede, sessão expirada): "não achei o arquivo" e "não consegui
// procurar" são coisas diferentes — tratar erro como "não existe" faria o app criar um
// arquivo duplicado ou sobrescrever a nuvem com os dados locais.
const getFileId = async (): Promise<string | null> => {
    const response = await window.gapi.client.drive.files.list({
        q: `name='${BACKUP_FILENAME}' and trashed=false`,
        fields: 'files(id, name)',
    });
    const file = response.result.files?.find((f: any) => f.name === BACKUP_FILENAME);
    return file ? file.id : null;
};

// Sessão do Google expirada ou revogada (o token de acesso dura cerca de 1 hora)
export const isAuthError = (error: any): boolean => {
    const code = error?.status ?? error?.result?.error?.code;
    return code === 401 || code === 403;
};

// O que vai no backup além de freelas, bloqueios e invoices
export interface BackupExtras {
    compromissos?: Compromisso[];
    perfil?: Perfil | null;
    excluidos?: Record<string, string>; // registro de exclusões (sincService)
    extras?: import('./sincService').ExtrasBackup; // favoritos e fichas de contratantes
}

export const uploadBackup = async (freelas: Freela[], bloqueios: Bloqueio[] = [], invoices: InvoiceRegistro[] = [], extras: BackupExtras = {}) => {
    try {
        const fileId = await getFileId();
        const fileContent = JSON.stringify({
            data: freelas,
            bloqueios,
            invoices,
            compromissos: extras.compromissos || [],
            perfil: extras.perfil || null,
            excluidos: extras.excluidos || {},
            extras: extras.extras || {},
            timestamp: new Date().toISOString()
        });
        
        const boundary = '-------314159265358979323846';
        const delimiter = "\r\n--" + boundary + "\r\n";
        const close_delim = "\r\n--" + boundary + "--";

        const metadata = {
            name: BACKUP_FILENAME,
            mimeType: 'application/json',
        };

        const multipartRequestBody =
            delimiter +
            'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
            JSON.stringify(metadata) +
            delimiter +
            'Content-Type: application/json\r\n\r\n' +
            fileContent +
            close_delim;

        const response = await window.gapi.client.request({
            path: `/upload/drive/v3/files${fileId ? `/${fileId}` : ''}`,
            method: fileId ? 'PATCH' : 'POST',
            params: { uploadType: 'multipart' },
            headers: {
                'Content-Type': 'multipart/related; boundary="' + boundary + '"',
            },
            body: multipartRequestBody,
        });

        console.log("✅ Backup uploaded successfully");
        return response.result;
    } catch (error) {
        console.error("❌ Error uploading backup:", error);
        throw error;
    }
};

// null = não existe backup na nuvem. Erros (rede, sessão expirada, arquivo ilegível) são lançados.
export const getCloudBackup = async (): Promise<{ data: Freela[]; bloqueios?: Bloqueio[]; invoices?: InvoiceRegistro[]; compromissos?: Compromisso[]; perfil?: Perfil; excluidos?: Record<string, string>; extras?: import('./sincService').ExtrasBackup; timestamp: string } | null> => {
    const fileId = await getFileId();
    if (!fileId) return null;

    const response = await window.gapi.client.drive.files.get({
        fileId: fileId,
        alt: 'media',
    });

    const backupObject = JSON.parse(response.body);
    if (!backupObject || !Array.isArray(backupObject.data)) {
        throw new Error('O arquivo de backup na nuvem não tem o formato esperado.');
    }
    return {
        data: backupObject.data as Freela[],
        bloqueios: Array.isArray(backupObject.bloqueios) ? backupObject.bloqueios as Bloqueio[] : undefined,
        invoices: Array.isArray(backupObject.invoices) ? backupObject.invoices as InvoiceRegistro[] : undefined,
        compromissos: Array.isArray(backupObject.compromissos) ? backupObject.compromissos as Compromisso[] : undefined,
        perfil: backupObject.perfil && Array.isArray(backupObject.perfil.areas) ? backupObject.perfil as Perfil : undefined,
        excluidos: backupObject.excluidos && typeof backupObject.excluidos === 'object' && !Array.isArray(backupObject.excluidos) ? backupObject.excluidos : undefined,
        extras: lerExtras(backupObject.extras),
        timestamp: backupObject.timestamp || '',
    };
};

export const getBackupMetadata = async (): Promise<CloudBackupInfo | null> => {
    try {
        const fileId = await getFileId();
        if (!fileId) return null;
        
        const response = await window.gapi.client.drive.files.get({
            fileId: fileId,
            fields: 'id,modifiedTime',
        });
        console.log("✅ Backup metadata retrieved");
        return response.result as CloudBackupInfo;
    } catch (error) {
        console.error("❌ Error getting backup metadata:", error);
        return null;
    }
};

// ---- Google Agenda

// O que o Google respondeu, em uma palavra, para o app decidir o que fazer e o que dizer
export type FalhaAgenda = 'login' | 'permissao' | 'muitos' | 'sumiu' | 'rede' | 'outra';
export const falhaDaAgenda = (error: any): FalhaAgenda => {
    const codigo = Number(error?.status ?? error?.result?.error?.code) || 0;
    const motivos = JSON.stringify(error?.result?.error || '');
    if (codigo === 401) return 'login';
    if (codigo === 429 || /rateLimitExceeded|userRateLimitExceeded|quotaExceeded/i.test(motivos)) return 'muitos';
    if (codigo === 403) return 'permissao';
    if (codigo === 404 || codigo === 410) return 'sumiu';
    if (codigo === 0 || codigo >= 500) return 'rede';
    return 'outra';
};

export const MENSAGEM_FALHA_AGENDA: Record<FalhaAgenda, string> = {
    login: 'O login do Google venceu. Entre de novo e repita a sincronização.',
    permissao: 'O Google não liberou a Agenda. Saia da conta, entre de novo e deixe marcada a permissão da Agenda.',
    muitos: 'O Google pediu para esperar um pouco. Tente de novo em alguns minutos.',
    sumiu: 'A agenda não foi encontrada. Tente de novo.',
    rede: 'Não foi possível falar com o Google. Confira a internet e tente de novo.',
    outra: 'O Google recusou um dos eventos.',
};

const esperar = (ms: number) => new Promise(r => setTimeout(r, ms));

// Repete quando o Google pede calma (muitos eventos de uma vez)
const comCalma = async <T,>(pedido: () => PromiseLike<T>, pausa = 1500): Promise<T> => {
    for (let vez = 0; ; vez++) {
        try {
            return await pedido();
        } catch (error) {
            if (vez >= 3 || falhaDaAgenda(error) !== 'muitos') throw error;
            await esperar(pausa * 2 ** vez);
        }
    }
};

// Acha a agenda "Controle de Freelas" da pessoa ou cria uma.
// A permissão do app (calendar.app.created) só alcança as agendas que ele criou e NÃO deixa listar as
// agendas da conta: a lista devolvia "sem permissão" e a sincronização parava ali. Por isso o app guarda
// o endereço da agenda; `lembrada` é o que veio do backup no Drive, para outro aparelho usar a mesma.
export const findOrCreateCalendar = async (lembrada?: string | null): Promise<string> => {
    const conhecidas = [...new Set([lembrada, localStorage.getItem(CALENDAR_ID_STORAGE_KEY)].filter((id): id is string => !!id))];
    for (const id of conhecidas) {
        try {
            await comCalma(() => window.gapi.client.calendar.calendars.get({ calendarId: id }));
            localStorage.setItem(CALENDAR_ID_STORAGE_KEY, id);
            return id;
        } catch (error) {
            // Só desiste desta agenda se ela não existe mais (apagada, ou de outra conta). Sem internet
            // ou com o login vencido, criar outra deixaria a pessoa com duas.
            if (falhaDaAgenda(error) !== 'sumiu') throw error;
        }
    }
    const criada = await comCalma<any>(() => window.gapi.client.calendar.calendars.insert({ summary: CALENDAR_NAME, timeZone: 'America/Sao_Paulo' }));
    localStorage.setItem(CALENDAR_ID_STORAGE_KEY, criada.result.id);
    return criada.result.id;
};

// Atualiza o evento que já existe; se ele não está nesta agenda (apagado, ou de uma agenda antiga), cria outro
const gravarEvento = async (calendarId: string, eventId: string | null | undefined, resource: object): Promise<string> => {
    const eventos = () => window.gapi.client.calendar.events;
    if (eventId) {
        try {
            return (await comCalma<any>(() => eventos().update({ calendarId, eventId, resource }))).result.id;
        } catch (error) {
            if (falhaDaAgenda(error) !== 'sumiu') throw error;
        }
    }
    return (await comCalma<any>(() => eventos().insert({ calendarId, resource }))).result.id;
};

export interface ResultadoAgenda {
    freelas: Record<string, string>; // id do freela -> id do evento (só os que mudaram)
    compromissos: Record<string, string>;
    enviados: number;
    falharam: string[]; // nomes dos que não foram
    motivo: FalhaAgenda | null; // o que parou ou recusou
}

// Envia tudo. O que já foi enviado é sempre devolvido, mesmo que o resto falhe: sem anotar esses
// eventos, a próxima sincronização criaria todos de novo, em dobro.
export const sincronizarAgenda = async (calendarId: string, freelas: Freela[], compromissos: Compromisso[]): Promise<ResultadoAgenda> => {
    const r: ResultadoAgenda = { freelas: {}, compromissos: {}, enviados: 0, falharam: [], motivo: null };
    const filas = [
        ...freelas.map(f => ({ nome: f.descricao, atual: f.google_calendar_event_id, enviar: () => syncFreelaToCalendar(calendarId, f), anotar: (id: string) => { r.freelas[f.id] = id; } })),
        ...compromissos.map(c => ({ nome: c.titulo, atual: c.google_calendar_event_id, enviar: () => syncCompromissoToCalendar(calendarId, c), anotar: (id: string) => { r.compromissos[c.id] = id; } })),
    ];
    for (const item of filas) {
        try {
            const id = await item.enviar();
            if (id && id !== item.atual) item.anotar(id);
            r.enviados++;
        } catch (error) {
            console.error('Google Agenda:', error);
            const falha = falhaDaAgenda(error);
            r.motivo = falha;
            r.falharam.push(item.nome);
            if (falha !== 'outra') break; // login, permissão, internet: os próximos falhariam igual
        }
    }
    return r;
};

export const syncFreelaToCalendar = async (calendarId: string, freela: Freela): Promise<string> => {
    const multiDay = isMultiDay(freela);
    const isAllDay = !freela.horario_inicio;
    const entrega = freela.entrega;
    let start, end;
    // Lembretes padrão: 1 dia e 2 horas antes
    let lembretes = [24 * 60, 120];

    if (entrega) {
        // Prazo de entrega: evento de 30 min terminando no horário limite,
        // ou de dia inteiro quando não há hora (lembretes às 9h, 3 dias e 1 dia antes)
        if (entrega.hora) {
            const limite = new Date(`${freela.data_evento}T${entrega.hora}:00`);
            const inicio = new Date(limite.getTime() - 30 * 60000);
            const fmt = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:00`;
            start = { 'dateTime': fmt(inicio), 'timeZone': 'America/Sao_Paulo' };
            end = { 'dateTime': fmt(limite), 'timeZone': 'America/Sao_Paulo' };
            lembretes = [3 * 24 * 60, 24 * 60, 180];
        } else {
            start = { 'date': freela.data_evento };
            end = { 'date': addDays(freela.data_evento, 1) };
            lembretes = [3 * 24 * 60 - 9 * 60, 24 * 60 - 9 * 60];
        }
        // Já entregue: sem lembretes
        if (entrega.entregue) lembretes = [];
    } else if (multiDay) {
        // Festival/cachê único: evento de dia inteiro cobrindo todo o período
        start = { 'date': freela.data_evento };
        end = { 'date': addDays(freela.data_fim!, 1) };
    } else if (isAllDay) {
        start = { 'date': freela.data_evento };
        end = { 'date': addDays(freela.data_evento, 1) };
    } else {
        const startTime = freela.horario_inicio!; // neste ramo o freela tem horário (isAllDay é falso)
        let endTime = freela.horario_fim;
        if (!endTime) {
            const d = new Date(`1970-01-01T${startTime}`);
            d.setHours(d.getHours() + 1);
            endTime = d.toTimeString().split(' ')[0].substring(0, 5);
        }
        let endDateStr = freela.data_evento;
        if (endTime <= startTime) {
            endDateStr = addDays(freela.data_evento, 1);
        }

        start = { 'dateTime': `${freela.data_evento}T${startTime}:00`, 'timeZone': 'America/Sao_Paulo' };
        end = { 'dateTime': `${endDateStr}T${endTime}:00`, 'timeZone': 'America/Sao_Paulo' };
    }
    
    const eventResource = {
        'summary': `${freela.sub ? `🔁 SUB ${freela.sub.nome} — ` : ''}${entrega ? (entrega.entregue ? '✅ ENTREGUE: ' : '📦 ENTREGA: ') : ''}${freela.descricao}`,
        'location': freela.local || '',
        'description': `${entrega ? `Prazo de entrega: ${freela.data_evento.split('-').reverse().join('/')}${entrega.hora ? ` até ${entrega.hora}` : ''}${entrega.entregue ? ' (entregue)' : ''}\n` : ''}${multiDay ? `Festival / cachê único${freela.horario_inicio ? `\nHorário diário: ${freela.horario_inicio}${freela.horario_fim ? ` às ${freela.horario_fim}` : ''}` : ''}\n` : ''}Contratante: ${freela.contratante || 'N/A'}\nTipo: ${rotuloTipoServico(freela.tipo_servico)}\nFunção: ${rotuloCategoria(freela.categoria, freela.categoria_customizada)}${freela.sub ? `\nSub no meu lugar: ${freela.sub.nome}${freela.sub.contato ? ` (${freela.sub.contato})` : ''}` : ''}\n\nObservações: ${freela.observacoes || ''}\n\nGerado por Controle de Freelas`,
        'start': start,
        'end': end,
        'reminders': {
            'useDefault': false,
            'overrides': lembretes.map(minutes => ({ 'method': 'popup', minutes })),
        },
    };

    return gravarEvento(calendarId, freela.google_calendar_event_id, eventResource);
};

// Monta o evento de um compromisso do Mural (curso, workshop): sem horário vira dia inteiro,
// com horário dura 2 horas; vários dias vira um evento de dia inteiro cobrindo o período.
export const eventoDoCompromisso = (c: Compromisso) => {
    const variosDias = !!c.data_fim && c.data_fim > c.data;
    let start, end;
    if (variosDias || !c.hora) {
        start = { date: c.data };
        end = { date: addDays(variosDias ? c.data_fim! : c.data, 1) };
    } else {
        const [h, m] = c.hora.split(':').map(Number);
        const fimMin = h * 60 + m + 120;
        const fimData = fimMin >= 24 * 60 ? addDays(c.data, 1) : c.data;
        const fimHora = `${String(Math.floor(fimMin / 60) % 24).padStart(2, '0')}:${String(fimMin % 60).padStart(2, '0')}`;
        start = { dateTime: `${c.data}T${c.hora}:00`, timeZone: 'America/Sao_Paulo' };
        end = { dateTime: `${fimData}T${fimHora}:00`, timeZone: 'America/Sao_Paulo' };
    }
    return {
        summary: `📌 ${c.titulo}`,
        location: c.local || '',
        description: `Compromisso adicionado pelo Mural do Freela (sem cachê).${variosDias && c.hora ? `\nHorário: ${c.hora}` : ''}\n\nGerado por Controle de Freelas`,
        start,
        end,
        reminders: { useDefault: false, overrides: [24 * 60, 120].map(minutes => ({ method: 'popup', minutes })) },
    };
};

export const syncCompromissoToCalendar = (calendarId: string, c: Compromisso): Promise<string> =>
    gravarEvento(calendarId, c.google_calendar_event_id, eventoDoCompromisso(c));

export const deleteCalendarEvent = async (calendarId: string, eventId: string) => {
    try {
        await window.gapi.client.calendar.events.delete({
            calendarId: calendarId,
            eventId: eventId,
        });
        console.log("✅ Event deleted from calendar");
    } catch (error) {
        console.error("❌ Error deleting event:", error);
        throw error;
    }
};