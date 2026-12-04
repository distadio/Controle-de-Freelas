import { describe, expect, it } from 'vitest';
import { Freela } from '../../types';
import { AREAS, CONTEUDOS, limparDrt, textoDrt, ehFuncaoNova, funcoesNovas, normalizarFuncao, normalizarPerfil, perfilVazio, sugerirAreas, areaPorId } from '../perfilService';

const freela = (categoria: string, i: number): Freela => ({
    id: `f${i}`, descricao: 'x', valor: 1, data_evento: '2026-01-01', tipo_servico: 'show', categoria,
    status: 'pago', declara_mei: false, created_at: '', updated_at: '',
});

describe('áreas de atuação', () => {
    it('são 12, com ids únicos e funções', () => {
        expect(AREAS).toHaveLength(12);
        expect(new Set(AREAS.map(a => a.id)).size).toBe(12);
        AREAS.forEach(a => expect(a.funcoes.length).toBeGreaterThan(0));
    });

    it('sugere as áreas pelas categorias dos freelas, da mais usada para a menos', () => {
        const freelas = ['som', 'som', 'mixagem_masterizacao', 'iluminacao', 'outro'].map(freela);
        const s = sugerirAreas(freelas);
        expect(s.map(x => [x.area.id, x.count])).toEqual([['audio', 3], ['iluminacao', 1]]);
    });

    it('reconhece a função da lista mesmo com outra grafia', () => {
        const audio = areaPorId('audio')!;
        expect(normalizarFuncao(audio, '  técnico de  PA ')).toBe('Técnico de PA');
        expect(normalizarFuncao(audio, ' Microfonista   de teatro ')).toBe('Microfonista de teatro');
        expect(ehFuncaoNova(audio, 'TÉCNICO DE MONITOR')).toBe(false);
        expect(ehFuncaoNova(audio, 'Microfonista de teatro')).toBe(true);
    });

    it('lista as funções que o usuário acrescentou (base do relatório periódico)', () => {
        const p = { ...perfilVazio(), areas: ['audio', 'palco'], funcoes: { audio: ['Técnico de PA', 'Microfonista de teatro'], palco: ['Rigger'] } };
        expect(funcoesNovas(p)).toEqual([{ area: 'audio', nome: 'Microfonista de teatro' }]);
    });

    it('normaliza o perfil: tira área desconhecida, função repetida e função de área não marcada', () => {
        const p = normalizarPerfil({
            ...perfilVazio(),
            tipos: [],
            nome: '  Ana   Lima ',
            areas: ['audio', 'nao_existe'],
            funcoes: { audio: ['Técnico de PA', 'técnico de pa', ''], iluminacao: ['Iluminador'] },
            conteudos: ['cursos', 'inventado'],
        });
        expect(p.tipos).toEqual(['freela']);
        expect(p.nome).toBe('Ana Lima');
        expect(p.areas).toEqual(['audio']);
        expect(p.funcoes).toEqual({ audio: ['Técnico de PA'] });
        expect(p.conteudos).toEqual(['cursos']);
        expect(p.updated_at).not.toBe('');
    });

    it('o perfil novo recebe todos os tipos de conteúdo', () => {
        expect(perfilVazio().conteudos).toEqual(CONTEUDOS.map(c => c.id));
    });
});

describe('registro profissional (DRT/SRTE)', () => {
    it('limpa o número e monta o texto com o estado', () => {
        expect(limparDrt(' 12.345 / sp ')).toBe('12.345/SP');
        expect(textoDrt({ drt: '12345', drt_uf: 'SP' })).toBe('DRT/SRTE 12345/SP');
        expect(textoDrt({ numero: '12345/SP', uf: 'SP' })).toBe('DRT/SRTE 12345/SP');
        expect(textoDrt({ drt: '' })).toBe('');
    });

    it('sem número, o estado e a categoria saem', () => {
        const p = normalizarPerfil({ ...perfilVazio(), areas: ['audio'], drt: '  ', drt_uf: 'SP', drt_categoria: 'tecnico' });
        expect([p.drt, p.drt_uf, p.drt_categoria]).toEqual(['', '', '']);
        const q = normalizarPerfil({ ...perfilVazio(), areas: ['audio'], drt: '9876', drt_uf: 'XX', drt_categoria: 'radialista' });
        expect([q.drt, q.drt_uf, q.drt_categoria]).toEqual(['9876', '', 'radialista']);
    });
});
