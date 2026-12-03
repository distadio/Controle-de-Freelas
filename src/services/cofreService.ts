// Cofre: segunda cópia dos dados do app, no IndexedDB do aparelho.
//
// O app guarda tudo no localStorage, que é simples mas tem dois riscos: enche (limite de
// poucos MB) e pode ser limpo pelo navegador. O cofre resolve os dois sem mudar o resto do app:
//  - toda gravação também vai para o cofre (que tem muito mais espaço);
//  - se o localStorage recusar a gravação, o dado fica no cofre e volta na próxima abertura;
//  - se o localStorage aparecer vazio e o cofre tiver dados, eles são devolvidos antes de o app abrir.

const BANCO = 'controle-freelas-cofre';
const TABELA = 'kv';
const PREFIXO = 'controle_freelas_';
// Fora do cofre: cópias grandes que se refazem sozinhas e a sessão da conta
const FORA = ['controle_freelas_backup_', 'controle_freelas_mural_cache', 'controle_freelas_conta_token', 'controle_freelas_google_sessao'];

interface Registro { k: string; v: string; falhou?: boolean }

export const vaiParaOCofre = (chave: string): boolean => chave.startsWith(PREFIXO) && !FORA.some(p => chave.startsWith(p));

let banco: Promise<IDBDatabase | null> | null = null;
const abrir = (): Promise<IDBDatabase | null> => {
    if (!banco) {
        banco = new Promise((resolve) => {
            try {
                if (typeof indexedDB === 'undefined') return resolve(null);
                const pedido = indexedDB.open(BANCO, 1);
                pedido.onupgradeneeded = () => { pedido.result.createObjectStore(TABELA, { keyPath: 'k' }); };
                pedido.onsuccess = () => resolve(pedido.result);
                pedido.onerror = () => resolve(null);
                pedido.onblocked = () => resolve(null);
            } catch {
                resolve(null); // navegação privada em alguns navegadores
            }
        });
    }
    return banco;
};

const gravarRegistro = async (r: Registro): Promise<boolean> => {
    const db = await abrir();
    if (!db) return false;
    return new Promise((resolve) => {
        try {
            const t = db.transaction(TABELA, 'readwrite');
            t.objectStore(TABELA).put(r);
            t.oncomplete = () => resolve(true);
            t.onerror = () => resolve(false);
            t.onabort = () => resolve(false);
        } catch {
            resolve(false);
        }
    });
};

const lerTudo = async (): Promise<Registro[]> => {
    const db = await abrir();
    if (!db) return [];
    return new Promise((resolve) => {
        try {
            const pedido = db.transaction(TABELA, 'readonly').objectStore(TABELA).getAll();
            pedido.onsuccess = () => resolve(pedido.result as Registro[]);
            pedido.onerror = () => resolve([]);
        } catch {
            resolve([]);
        }
    });
};

// Várias gravações seguidas da mesma chave viram uma só
const fila = new Map<string, { registro: Registro; timer: ReturnType<typeof setTimeout> }>();

// falhouLocal = o localStorage recusou: o cofre passa a ter a versão que vale. Devolve se o cofre guardou.
export const guardarNoCofre = (chave: string, texto: string, falhouLocal: boolean): Promise<boolean> => {
    if (!vaiParaOCofre(chave)) return Promise.resolve(false);
    const registro: Registro = { k: chave, v: texto, falhou: falhouLocal };
    if (falhouLocal) {
        const pendente = fila.get(chave);
        if (pendente) { clearTimeout(pendente.timer); fila.delete(chave); }
        return gravarRegistro(registro); // sem espera: é a única cópia
    }
    const pendente = fila.get(chave);
    if (pendente) clearTimeout(pendente.timer);
    fila.set(chave, { registro, timer: setTimeout(() => { fila.delete(chave); gravarRegistro(registro); }, 400) });
    return Promise.resolve(true);
};

// Valores que o cofre tinha e o localStorage não conseguiu receber de volta: o app lê daqui
const emMemoria = new Map<string, string>();
export const valorRestaurado = (chave: string): string | undefined => emMemoria.get(chave);

// Roda antes de o app abrir. Devolve quantas chaves foram recuperadas do cofre.
export const restaurarDoCofre = async (): Promise<number> => {
    let recuperadas = 0;
    try {
        const registros = await lerTudo();
        const noCofre = new Set<string>();
        registros.forEach(r => {
            if (!r || typeof r.k !== 'string' || typeof r.v !== 'string' || !vaiParaOCofre(r.k)) return;
            noCofre.add(r.k);
            const local = localStorage.getItem(r.k);
            if (local !== null && !(r.falhou && local !== r.v)) return; // o aparelho já tem a versão que vale
            recuperadas++;
            try {
                localStorage.setItem(r.k, r.v);
                if (r.falhou) gravarRegistro({ k: r.k, v: r.v, falhou: false });
            } catch {
                emMemoria.set(r.k, r.v); // ainda sem espaço: vale a cópia do cofre nesta sessão
            }
        });
        // Primeira vez (ou chave nova): leva para o cofre o que só existe no localStorage
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (!k || !vaiParaOCofre(k) || noCofre.has(k)) continue;
            const v = localStorage.getItem(k);
            if (v !== null) gravarRegistro({ k, v, falhou: false });
        }
    } catch (erro) {
        console.warn('Cofre indisponível:', erro);
    }
    return recuperadas;
};

// Pede ao navegador para não apagar os dados do app quando faltar espaço no aparelho
export const pedirArmazenamentoPersistente = (): void => {
    try {
        navigator.storage?.persist?.().catch(() => { /* o navegador decide */ });
    } catch { /* sem suporte */ }
};
