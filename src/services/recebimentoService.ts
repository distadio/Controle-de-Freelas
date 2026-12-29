import { Freela } from '../types';

// Recebimento em partes. Um freela pode ter recebido só uma parte do cachê (valor_recebido):
// ele continua pendente (ou atrasado) até o total entrar, e os totais do app contam a parte
// recebida como "recebido" e o resto como "a receber".

const centavos = (v: number): number => Math.round(v * 100);

// Quanto deste freela já entrou
export const recebidoDe = (f: Freela): number =>
    (f.status === 'pago' ? f.valor : Math.min(f.valor, Math.max(0, f.valor_recebido || 0)));

// Quanto ainda falta entrar
export const aReceberDe = (f: Freela): number => Math.max(0, f.valor - recebidoDe(f));

export const temParcial = (f: Freela): boolean => f.status !== 'pago' && recebidoDe(f) > 0;

// Divide um valor recebido entre os freelas em aberto, na proporção do que falta em cada um.
// Trabalha em centavos; a sobra do arredondamento vai, centavo a centavo, para os que têm mais a receber.
// Devolve id -> valor aplicado (nunca mais do que falta em cada um).
export const ratear = (freelas: Freela[], valor: number): Record<string, number> => {
    const abertos = freelas.map(f => ({ id: f.id, falta: centavos(aReceberDe(f)) })).filter(x => x.falta > 0);
    const totalFalta = abertos.reduce((s, x) => s + x.falta, 0);
    const disponivel = Math.min(centavos(valor), totalFalta);
    if (disponivel <= 0 || totalFalta <= 0) return {};
    const partes = abertos.map(x => ({ ...x, parte: Math.floor((disponivel * x.falta) / totalFalta) }));
    let sobra = disponivel - partes.reduce((s, x) => s + x.parte, 0);
    const porFalta = [...partes].sort((a, b) => (b.falta - b.parte) - (a.falta - a.parte));
    for (let i = 0; sobra > 0; i = (i + 1) % porFalta.length) {
        if (porFalta[i].parte < porFalta[i].falta) { porFalta[i].parte += 1; sobra -= 1; }
    }
    return Object.fromEntries(partes.filter(x => x.parte > 0).map(x => [x.id, x.parte / 100]));
};

// Usa um valor recebido para quitar os freelas em aberto do mais antigo para o mais novo: o mais
// antigo é quitado por inteiro antes de passar ao seguinte, e só o último pode ficar com uma parte.
// É a baixa "por contratante": a pessoa informa quanto entrou e o app descobre o que isso pagou.
export const quitarPorAntiguidade = (freelas: Freela[], valor: number): Record<string, number> => {
    let resta = centavos(valor);
    const partes: Record<string, number> = {};
    [...freelas]
        .sort((a, b) => a.data_evento.localeCompare(b.data_evento) || a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id))
        .forEach(f => {
            const falta = centavos(aReceberDe(f));
            if (resta <= 0 || falta <= 0) return;
            const parte = Math.min(falta, resta);
            partes[f.id] = parte / 100;
            resta -= parte;
        });
    return partes;
};

// Freela que estava pago e volta a pendente: o "já recebido" do valor inteiro não pode sobrar,
// senão ele fica pendente sem nada a receber.
export const aoReabrir = (antes: Freela | undefined, depois: Freela): Freela =>
    (antes?.status === 'pago' && depois.status !== 'pago' && (depois.valor_recebido || 0) >= depois.valor - 0.004
        ? { ...depois, valor_recebido: null, recebido_em: null }
        : depois);

export interface BaixaAplicada {
    freelas: Freela[];
    porFreela: Record<string, number>; // quanto entrou em cada freela nesta baixa
    quitados: string[]; // freelas que ficaram pagos com esta baixa
    aplicado: number; // total realmente distribuído
}

// Aplica uma baixa parcial aos freelas indicados (os de uma invoice), na data informada
export const aplicarBaixa = (todos: Freela[], ids: string[], valor: number, data: string, agora: string = new Date().toISOString(), dividir: (freelas: Freela[], valor: number) => Record<string, number> = ratear): BaixaAplicada => {
    const alvo = new Set(ids);
    const porFreela = dividir(todos.filter(f => alvo.has(f.id)), valor);
    const quitados: string[] = [];
    const freelas = todos.map(f => {
        const parte = porFreela[f.id];
        if (!parte) return f;
        const recebido = Math.round((recebidoDe(f) + parte) * 100) / 100;
        if (recebido >= f.valor - 0.004) {
            quitados.push(f.id);
            return { ...f, status: 'pago', data_pagamento: data, valor_recebido: f.valor, recebido_em: data, updated_at: agora };
        }
        return { ...f, valor_recebido: recebido, recebido_em: data, updated_at: agora };
    });
    return { freelas, porFreela, quitados, aplicado: Math.round(Object.values(porFreela).reduce((s, v) => s + v, 0) * 100) / 100 };
};

// Desfaz uma baixa: tira de cada freela o que ela pôs. Quem tinha sido quitado por ela volta a pendente
// (o app recalcula "atrasado" pelo vencimento logo em seguida).
export const desfazerBaixa = (todos: Freela[], porFreela: Record<string, number>, quitados: string[], agora: string = new Date().toISOString()): Freela[] =>
    todos.map(f => {
        const parte = porFreela[f.id];
        if (!parte) return f;
        const foiQuitado = quitados.includes(f.id);
        // Marcado como pago por outro caminho depois da baixa: segue pago, mas a parte anotada sai
        // (senão ela reapareceria como "recebida" se o freela voltasse a pendente)
        if (f.status === 'pago' && !foiQuitado) {
            if (!f.valor_recebido) return f;
            const anotado = Math.max(0, Math.round((f.valor_recebido - parte) * 100) / 100);
            return { ...f, valor_recebido: anotado > 0 ? anotado : null, updated_at: agora };
        }
        const base = f.status === 'pago' ? f.valor : (f.valor_recebido || 0);
        const resto = Math.max(0, Math.round((base - parte) * 100) / 100);
        return {
            ...f,
            status: f.status === 'pago' ? 'pendente' : f.status,
            data_pagamento: f.status === 'pago' ? null : f.data_pagamento,
            valor_recebido: resto > 0 ? resto : null,
            recebido_em: resto > 0 ? f.recebido_em : null,
            updated_at: agora,
        };
    });
