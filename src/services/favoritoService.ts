import { Freela } from '../types';
import { addDays, daysBetween } from './bloqueioService';
import { normalizeName, nameKey } from './textService';
import { brl } from './formatoService';

// Favoritos: freelas que se repetem (mesmo local, mesmo contratante, mesmo cachê) guardados como
// modelo. Ao escolher um favorito numa data, o formulário vem preenchido; a pessoa revisa e salva.

export interface Favorito {
    id: string;
    nome: string; // como aparece no botão, ex.: "Sábado no Sartori"
    dados: Partial<Freela>; // só o que se repete; nada de data, status ou pagamento
    diasParaVencer: number | null; // vencimento = data do freela + estes dias
    duracaoDias?: number | null; // festival / cachê único: quantos dias depois do início ele termina
    updated_at: string;
}

export const CHAVE_FAVORITOS = 'controle_freelas_favoritos';

// O que é copiado de um freela para o favorito
const CAMPOS: (keyof Freela)[] = [
    'descricao', 'valor', 'horario_inicio', 'horario_fim', 'tipo_servico', 'categoria', 'categoria_customizada',
    'local', 'contratante', 'observacoes', 'declara_mei',
];

export const favoritoDe = (f: Partial<Freela>, nome: string, id: string = `fav_${Date.now()}`, agora: string = new Date().toISOString()): Favorito => {
    const dados: Partial<Freela> = {};
    CAMPOS.forEach(c => { if (f[c] !== undefined && f[c] !== null && f[c] !== '') (dados as Record<string, unknown>)[c] = f[c]; });
    if (f.despesas && f.despesas.length > 0) dados.despesas = f.despesas.filter(d => d.valor > 0).map(d => ({ ...d }));
    // O sub vai no modelo, mas nunca como "já pago"
    if (f.sub?.nome) dados.sub = { ...f.sub, pago: false, data_pagamento: null };
    // Trabalho com prazo de entrega: guarda só a hora limite
    if (f.entrega) dados.entrega = { hora: f.entrega.hora || null, entregue: false, data_entregue: null };
    const dias = f.data_evento && f.data_vencimento ? daysBetween(f.data_evento, f.data_vencimento) : null;
    const duracao = f.data_evento && f.data_fim && f.data_fim > f.data_evento ? daysBetween(f.data_evento, f.data_fim) : null;
    return {
        id,
        nome: normalizeName(nome) || normalizeName(f.descricao) || 'Favorito',
        dados,
        diasParaVencer: dias !== null && dias >= 0 ? dias : null,
        duracaoDias: duracao,
        updated_at: agora,
    };
};

// Campos do formulário para um freela novo na data escolhida
export const aplicarFavorito = (fav: Favorito, data: string): Partial<Freela> => ({
    ...fav.dados,
    despesas: fav.dados.despesas ? fav.dados.despesas.map(d => ({ ...d })) : null,
    sub: fav.dados.sub ? { ...fav.dados.sub, pago: false, data_pagamento: null } : null,
    entrega: fav.dados.entrega ? { ...fav.dados.entrega, entregue: false, data_entregue: null } : null,
    data_evento: data,
    data_fim: data && fav.duracaoDias ? addDays(data, fav.duracaoDias) : null,
    data_vencimento: data ? addDays(data, fav.diasParaVencer ?? 0) : '',
});

// Grava por cima (mesmo id) ou acrescenta; nome repetido ganha um número para não confundir
export const guardarFavorito = (lista: Favorito[], novo: Favorito): Favorito[] => {
    if (lista.some(f => f.id === novo.id)) return lista.map(f => (f.id === novo.id ? novo : f));
    let nome = novo.nome;
    for (let n = 2; lista.some(f => nameKey(f.nome) === nameKey(nome)); n++) nome = `${novo.nome} (${n})`;
    return [...lista, { ...novo, nome }];
};

// Resumo de uma linha para o botão do favorito
export const resumoFavorito = (fav: Favorito): string => {
    const d = fav.dados;
    const valor = typeof d.valor === 'number' ? brl(d.valor) : '';
    const hora = d.horario_inicio ? `${d.horario_inicio}${d.horario_fim ? `–${d.horario_fim}` : ''}` : '';
    const dias = fav.duracaoDias ? `festival de ${fav.duracaoDias + 1} dias` : '';
    return [d.local, dias || hora, valor].filter(Boolean).join(' • ');
};
