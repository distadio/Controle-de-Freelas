import { describe, expect, it } from 'vitest';
import { aplicarFavorito, favoritoDe, guardarFavorito, resumoFavorito } from '../favoritoService';

const freela = {
    id: 'f1', descricao: 'Papel principal', valor: 800, data_evento: '2026-12-05', data_vencimento: '2026-12-12',
    horario_inicio: '20:00', horario_fim: '23:00', tipo_servico: 'teatro', categoria: 'performance', local: 'Sartori',
    contratante: 'Teatro Sartori', declara_mei: true, status: 'pago', data_pagamento: '2026-12-12', valor_recebido: 800,
    google_calendar_event_id: 'g1', despesas: [{ descricao: 'Transporte', valor: 30 }],
    sub: { nome: 'Zé', integral: false, valor: 300, pago: true, data_pagamento: '2026-12-06' }, created_at: 'x', updated_at: 'y',
};

describe('favoritos', () => {
    it('guarda só o que se repete', () => {
        const fav = favoritoDe(freela, ' Sábado no  Sartori ', 'fav1', 'agora');
        expect(fav.nome).toBe('Sábado no Sartori');
        expect(fav.diasParaVencer).toBe(7);
        expect(fav.dados).not.toHaveProperty('id');
        expect(fav.dados).not.toHaveProperty('status');
        expect(fav.dados).not.toHaveProperty('data_evento');
        expect(fav.dados).not.toHaveProperty('data_pagamento');
        expect(fav.dados).not.toHaveProperty('valor_recebido');
        expect(fav.dados).not.toHaveProperty('google_calendar_event_id');
        expect(fav.dados.sub).toEqual({ nome: 'Zé', integral: false, valor: 300, pago: false, data_pagamento: null });
        expect(resumoFavorito(fav).replace(/\u00a0/g, ' ')).toBe('Sartori • 20:00–23:00 • R$ 800,00');
    });
    it('preenche o formulário na data escolhida, com o vencimento no mesmo prazo', () => {
        const dados = aplicarFavorito(favoritoDe(freela, 'Sartori'), '2026-12-19');
        expect(dados.data_evento).toBe('2026-12-19');
        expect(dados.data_vencimento).toBe('2026-12-26');
        expect(dados.descricao).toBe('Papel principal');
        expect(dados.local).toBe('Sartori');
        expect(dados.despesas).toEqual([{ descricao: 'Transporte', valor: 30 }]);
    });
    it('sem nome usa a descrição; sem vencimento, vence no dia', () => {
        const fav = favoritoDe({ descricao: 'Show', valor: 100, data_evento: '2026-12-05' }, '');
        expect(fav.nome).toBe('Show');
        expect(aplicarFavorito(fav, '2026-12-10').data_vencimento).toBe('2026-12-10');
    });
    it('salva por cima ou como novo, sem repetir nome', () => {
        const a = favoritoDe(freela, 'Sartori', 'a');
        let lista = guardarFavorito([], a);
        lista = guardarFavorito(lista, { ...a, dados: { ...a.dados, valor: 900 } });
        expect(lista).toHaveLength(1);
        expect(lista[0].dados.valor).toBe(900);
        lista = guardarFavorito(lista, favoritoDe(freela, 'sartori', 'b'));
        expect(lista.map(f => f.nome)).toEqual(['Sartori', 'sartori (2)']);
    });
});
