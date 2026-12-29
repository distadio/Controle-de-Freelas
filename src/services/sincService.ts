import { Freela, Bloqueio, Compromisso } from '../types';
import type { InvoiceRegistro } from './invoiceService';
import type { Perfil } from './perfilService';
import type { Favorito } from './favoritoService';
import type { BaixaContratante, NotasContratante } from './contratanteService';
import type { ClienteCobranca } from './invoiceService';
import type { CustoFixo, GastoAvulso } from './caixaService';

// Sincronização entre o aparelho e o Google Drive.
//
// Antes valia "quem tem mais freelas vence": apagar um freela num aparelho fazia a cópia da
// nuvem (com um a mais) ganhar e o freela voltava; e o que foi lançado só no outro lado se perdia.
// Agora os dois lados são JUNTADOS item a item: vale a versão mais recente de cada freela, e o que
// foi apagado fica anotado no "registro de exclusões" para não voltar.

// id -> quando foi excluído (ISO). O valor "r:ISO" quer dizer que o item voltou depois
// (desfazer, restaurar backup): ganha de uma exclusão mais antiga vinda de outro aparelho.
export type Excluidos = Record<string, string>;

const VOLTOU = 'r:';
const quandoDe = (v: string): string => (v.startsWith(VOLTOU) ? v.slice(VOLTOU.length) : v);
const DIAS_GUARDADOS = 365;

// Excluído de verdade? Um item alterado DEPOIS da exclusão (em outro aparelho) continua valendo.
export const estaExcluido = (ex: Excluidos, id: string, atualizadoEm?: string | null): boolean => {
    const v = ex[id];
    if (!v || v.startsWith(VOLTOU)) return false;
    return !atualizadoEm || v >= atualizadoEm;
};

type ComId = { id: string };

// Compara a lista de antes com a de depois e anota: o que saiu foi excluído; o que voltou, voltou.
export const aoSubstituir = (ex: Excluidos, antes: ComId[], depois: ComId[], agora: string = new Date().toISOString()): Excluidos => {
    const ficaram = new Set(depois.map(i => i.id));
    let novo = ex;
    const anotar = (id: string, valor: string) => {
        if (novo === ex) novo = { ...ex };
        novo[id] = valor;
    };
    antes.forEach(i => { if (i.id && !ficaram.has(i.id)) anotar(i.id, agora); });
    depois.forEach(i => { if (ex[i.id] && !ex[i.id].startsWith(VOLTOU)) anotar(i.id, VOLTOU + agora); });
    return novo;
};

// Junta os registros dos dois lados (vale a anotação mais recente de cada id) e esquece os muito antigos
export const mesclarExcluidos = (a: Excluidos = {}, b: Excluidos = {}, agora: Date = new Date()): Excluidos => {
    const limite = new Date(agora.getTime() - DIAS_GUARDADOS * 86400000).toISOString();
    const r: Excluidos = {};
    [a, b].forEach(lado => Object.entries(lado || {}).forEach(([id, v]) => {
        if (typeof v !== 'string' || quandoDe(v) < limite) return;
        if (!r[id] || quandoDe(v) > quandoDe(r[id])) r[id] = v;
    }));
    return r;
};

// União por id. Presente nos dois lados: vale o mais recente (quando há data de alteração); empate fica com o aparelho.
export const mesclarLista = <T extends ComId>(local: T[], nuvem: T[], ex: Excluidos, quando?: (item: T) => string): T[] => {
    const porId = new Map<string, T>();
    nuvem.forEach(i => { if (i && i.id) porId.set(i.id, i); });
    local.forEach(i => {
        if (!i || !i.id) return;
        const outro = porId.get(i.id);
        if (!outro || !quando || quando(i) >= quando(outro)) porId.set(i.id, i);
    });
    return [...porId.values()].filter(i => !estaExcluido(ex, i.id, quando ? quando(i) : null));
};

// O que acompanha os freelas no backup: favoritos e o que foi anotado sobre cada contratante
export interface ExtrasBackup {
    favoritos?: Favorito[];
    contratantes?: Record<string, NotasContratante>; // WhatsApp e anotações da ficha
    clientes?: Record<string, ClienteCobranca>; // CNPJ, responsável e contato usados na invoice
    custosFixos?: CustoFixo[]; // Meu caixa
    gastosAvulsos?: GastoAvulso[];
    metaCaixa?: number; // quanto a pessoa quer tirar por mês
    baixasContratantes?: BaixaContratante[]; // baixas dadas direto no contratante (para poder desfazer)
    agendasGoogle?: Record<string, string>; // e-mail -> agenda "Controle de Freelas" dessa conta
}

// Aceita só o que tem o formato certo (arquivo importado ou backup antigo podem não ter nada disso)
export const lerExtras = (bruto: unknown): ExtrasBackup | undefined => {
    if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return undefined;
    const b = bruto as Record<string, unknown>;
    const registro = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? v : undefined);
    const extras: ExtrasBackup = {};
    if (Array.isArray(b.favoritos)) extras.favoritos = (b.favoritos as Favorito[]).filter(f => f && typeof f.id === 'string' && typeof f.nome === 'string' && f.dados && typeof f.dados === 'object');
    if (registro(b.contratantes)) extras.contratantes = b.contratantes as Record<string, NotasContratante>;
    if (registro(b.agendasGoogle)) extras.agendasGoogle = Object.fromEntries(Object.entries(b.agendasGoogle as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === 'string'));
    if (registro(b.clientes)) extras.clientes = b.clientes as Record<string, ClienteCobranca>;
    const comValor = (i: { id?: unknown; valor?: unknown }) => !!i && typeof i.id === 'string' && typeof i.valor === 'number' && i.valor > 0;
    if (Array.isArray(b.custosFixos)) extras.custosFixos = (b.custosFixos as CustoFixo[]).filter(c => comValor(c) && typeof c.nome === 'string' && typeof c.inicio === 'string');
    if (Array.isArray(b.gastosAvulsos)) extras.gastosAvulsos = (b.gastosAvulsos as GastoAvulso[]).filter(g => comValor(g) && typeof g.descricao === 'string' && typeof g.data === 'string');
    if (typeof b.metaCaixa === 'number' && b.metaCaixa >= 0) extras.metaCaixa = b.metaCaixa;
    if (Array.isArray(b.baixasContratantes)) extras.baixasContratantes = (b.baixasContratantes as BaixaContratante[]).filter(x => comValor(x) && typeof x.chave === 'string' && typeof x.data === 'string' && !!x.por_freela && typeof x.por_freela === 'object' && Array.isArray(x.quitados));
    return Object.keys(extras).length > 0 ? extras : undefined;
};

// Favoritos: vale o alterado por último e o apagado não volta. Fichas: junta; no mesmo contratante vale a do aparelho.
export const mesclarExtras = (local: ExtrasBackup = {}, nuvem: ExtrasBackup = {}, ex: Excluidos = {}): ExtrasBackup => ({
    favoritos: mesclarLista(local.favoritos || [], nuvem.favoritos || [], ex, f => f.updated_at || ''),
    contratantes: { ...(nuvem.contratantes || {}), ...(local.contratantes || {}) },
    clientes: { ...(nuvem.clientes || {}), ...(local.clientes || {}) },
    custosFixos: mesclarLista(local.custosFixos || [], nuvem.custosFixos || [], ex, c => c.updated_at || ''),
    gastosAvulsos: mesclarLista(local.gastosAvulsos || [], nuvem.gastosAvulsos || [], ex, g => g.updated_at || ''),
    metaCaixa: local.metaCaixa || nuvem.metaCaixa || 0, // vale a do aparelho; sem ela, a da nuvem
    baixasContratantes: mesclarLista(local.baixasContratantes || [], nuvem.baixasContratantes || [], ex, b => b.updated_at || ''),
    agendasGoogle: { ...(local.agendasGoogle || {}), ...(nuvem.agendasGoogle || {}) }, // vale a da nuvem: todos os aparelhos na mesma agenda
});

export interface DadosSinc {
    freelas: Freela[];
    bloqueios: Bloqueio[];
    invoices: InvoiceRegistro[];
    compromissos: Compromisso[];
    perfil: Perfil | null;
    excluidos: Excluidos;
    extras?: ExtrasBackup;
}

const alteradoEm = (f: Freela): string => f.updated_at || f.created_at || '';

// Mesma coisa em qualquer ordem? (para saber se o aparelho ou a nuvem precisam ser atualizados)
const assinatura = (d: DadosSinc): string => {
    const ord = <T extends ComId>(l: T[]) => [...l].sort((a, b) => a.id.localeCompare(b.id));
    const chaves = (r: Record<string, unknown> = {}) => Object.keys(r).sort().map(k => [k, r[k]]);
    const e = d.extras || {};
    return JSON.stringify([ord(d.freelas), ord(d.bloqueios), ord(d.invoices), ord(d.compromissos), d.perfil,
        ord(e.favoritos || []), chaves(e.contratantes), chaves(e.clientes), ord(e.custosFixos || []), ord(e.gastosAvulsos || []), e.metaCaixa || 0, chaves(e.agendasGoogle), ord(e.baixasContratantes || [])]);
};

export interface ResultadoSinc {
    dados: DadosSinc;
    mudouNoAparelho: boolean; // o aparelho recebe algo da nuvem
    mudouNaNuvem: boolean; // a nuvem precisa receber algo do aparelho
    recebidos: number; // freelas novos ou mais recentes que vieram da nuvem
    removidos: number; // freelas que saíram do aparelho por terem sido excluídos em outro
}

export const mesclarDados = (local: DadosSinc, nuvem: DadosSinc, agora: Date = new Date()): ResultadoSinc => {
    const excluidos = mesclarExcluidos(local.excluidos, nuvem.excluidos, agora);
    let freelas = mesclarLista(local.freelas, nuvem.freelas, excluidos, alteradoEm);
    // Conflito de horário que apontava para um freela que não existe mais
    const ids = new Set(freelas.map(f => f.id));
    freelas = freelas.map(f => (f.conflictWith && !ids.has(f.conflictWith) ? { ...f, conflictWith: undefined } : f));

    const perfilTempo = (p: Perfil | null) => (p?.updated_at ? Date.parse(p.updated_at) || 0 : 0);
    const perfil = nuvem.perfil && (!local.perfil || perfilTempo(nuvem.perfil) > perfilTempo(local.perfil)) ? nuvem.perfil : local.perfil;

    const dados: DadosSinc = {
        freelas,
        bloqueios: mesclarLista(local.bloqueios, nuvem.bloqueios, excluidos),
        // Vale a invoice alterada por último: sem isso, um aparelho antigo desfazia a baixa feita no outro
        invoices: mesclarLista(local.invoices, nuvem.invoices, excluidos, i => i.updated_at || i.created_at || ''),
        compromissos: mesclarLista(local.compromissos, nuvem.compromissos, excluidos),
        perfil,
        excluidos,
        extras: mesclarExtras(local.extras, nuvem.extras, excluidos),
    };

    const locais = new Map(local.freelas.map(f => [f.id, f]));
    const finais = new Set(freelas.map(f => f.id));
    const assinaturaFinal = assinatura(dados);
    return {
        dados,
        mudouNoAparelho: assinaturaFinal !== assinatura(local),
        mudouNaNuvem: assinaturaFinal !== assinatura(nuvem) || JSON.stringify(excluidos) !== JSON.stringify(nuvem.excluidos || {}),
        recebidos: freelas.filter(f => { const l = locais.get(f.id); return !l || alteradoEm(f) > alteradoEm(l); }).length,
        removidos: local.freelas.filter(f => !finais.has(f.id)).length,
    };
};
