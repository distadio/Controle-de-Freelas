import { describe, expect, it } from 'vitest';
import { Categoria, TipoServico } from '../../types';
import { rotuloCategoria, rotuloTipoServico } from '../rotuloService';

describe('rótulos', () => {
    it('têm acento', () => {
        expect(rotuloCategoria('iluminacao')).toBe('Iluminação');
        expect(rotuloCategoria('seguranca_patrimonial')).toBe('Segurança Patrimonial');
        expect(rotuloTipoServico('studio')).toBe('Estúdio');
    });
    it('usam o texto do usuário em "outro"', () => {
        expect(rotuloCategoria('outro', 'Roadie')).toBe('Roadie');
        expect(rotuloCategoria('outro', '  ')).toBe('Outro');
    });
    it('cobrem todas as categorias e tipos do app (nenhum cai no texto genérico sem acento)', () => {
        Object.values(Categoria).forEach(c => expect(rotuloCategoria(c)).not.toMatch(/_/));
        Object.values(TipoServico).forEach(t => expect(rotuloTipoServico(t)).not.toMatch(/_/));
        expect(rotuloCategoria('edicao_audiovisual')).toBe('Edição Audiovisual');
    });
    it('arrumam um valor desconhecido em vez de quebrar', () => {
        expect(rotuloCategoria('tecnico_de_palco')).toBe('Tecnico De Palco');
        expect(rotuloTipoServico(null)).toBe('');
    });
});
