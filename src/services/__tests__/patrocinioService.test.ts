import { describe, expect, it } from 'vitest';
import {
    Patrocinador, apareceParaPerfil, escolherApoios, escolherOferecimento, filaDeRevezamento, lerLista,
    linkDoPatrocinador, noAr, normalizarPatrocinador, patrocinadoresDoUsuario, REGIOES_PATROCINIO, regiaoDaUf,
} from '../patrocinioService';

const p = (extra: Partial<Patrocinador>): Patrocinador => ({ id: 'marca', nome: 'Marca', cota: 'oferecimento', areas: 'todas', peso: 1, ...extra });
const som = { areas: ['audio'], uf: 'SP' };
const bar = { areas: ['bar_alimentacao'], uf: 'RJ' };

describe('quem vê cada patrocinador', () => {
    it('global aparece para todos, até para quem não preencheu o perfil', () => {
        expect(apareceParaPerfil(p({}), null)).toBe(true);
        expect(apareceParaPerfil(p({}), bar)).toBe(true);
    });
    it('de nicho só aparece para quem tem a área no perfil', () => {
        const audio = p({ areas: ['audio', 'iluminacao'] });
        expect(apareceParaPerfil(audio, som)).toBe(true);
        expect(apareceParaPerfil(audio, bar)).toBe(false);
        expect(apareceParaPerfil(audio, null)).toBe(false);
    });
    it('campanha regional exige o estado do perfil', () => {
        const paulista = p({ ufs: ['SP'] });
        expect(apareceParaPerfil(paulista, som)).toBe(true);
        expect(apareceParaPerfil(paulista, bar)).toBe(false);
        expect(apareceParaPerfil(paulista, { areas: ['audio'], uf: '' })).toBe(false);
    });
    it('campanha por região: o estado do perfil decide, e as 3 regiões juntas são Nacional', () => {
        const sudeste = p({ regioes: ['sudeste'] });
        expect(apareceParaPerfil(sudeste, som)).toBe(true); // SP
        expect(apareceParaPerfil(sudeste, { areas: ['audio'], uf: 'BA' })).toBe(false);
        expect(apareceParaPerfil(sudeste, { areas: ['audio'], uf: '' })).toBe(false);
        const norteNordeste = p({ regioes: ['norte_nordeste'] });
        expect(apareceParaPerfil(norteNordeste, { areas: ['audio'], uf: 'am' })).toBe(true);
        expect(apareceParaPerfil(p({ regioes: ['sul_centro_oeste'] }), { areas: ['audio'], uf: 'DF' })).toBe(true);
        const todas = normalizarPatrocinador({ id: 'x', nome: 'X', cota: 'apoio', areas: 'todas', regioes: ['sudeste', 'sul_centro_oeste', 'norte_nordeste', 'marte'] });
        expect(todas?.regioes).toBeUndefined();
        expect(normalizarPatrocinador({ id: 'y', nome: 'Y', cota: 'apoio', areas: 'todas', regioes: ['sudeste', 'marte', 'sudeste'] })?.regioes).toEqual(['sudeste']);
    });
    it('todo estado pertence a exatamente uma região', () => {
        const ufs = REGIOES_PATROCINIO.flatMap(r => [...r.ufs]);
        expect(ufs.length).toBe(27);
        expect(new Set(ufs).size).toBe(27);
        expect(regiaoDaUf('rj')).toBe('sudeste');
        expect(regiaoDaUf('XX')).toBeNull();
    });
    it('respeita o período da campanha, com os dois dias incluídos', () => {
        const campanha = p({ inicio: '2026-12-01', fim: '2026-12-31' });
        expect(noAr(campanha, '2026-11-30')).toBe(false);
        expect(noAr(campanha, '2026-12-01')).toBe(true);
        expect(noAr(campanha, '2026-12-31')).toBe(true);
        expect(noAr(campanha, '2027-01-01')).toBe(false);
        expect(patrocinadoresDoUsuario([campanha, p({ id: 'sempre' })], som, '2027-01-01').map(x => x.id)).toEqual(['sempre']);
    });
});

describe('revezamento', () => {
    it('divide as aberturas pelo peso, sem juntar as repetições', () => {
        const fila = filaDeRevezamento([p({ id: 'a', peso: 2 }), p({ id: 'b', peso: 1 })]).map(x => x.id);
        expect(fila).toHaveLength(3);
        expect(fila.filter(x => x === 'a')).toHaveLength(2);
        expect(fila.join('')).toBe('aba');
    });
    it('a cada abertura mostra o próximo, e dá a volta', () => {
        const lista = [p({ id: 'a' }), p({ id: 'b' }), p({ id: 'apoio', cota: 'apoio' })];
        expect([0, 1, 2, 3].map(r => escolherOferecimento(lista, r)?.id)).toEqual(['a', 'b', 'a', 'b']);
        expect(escolherOferecimento([p({ cota: 'apoio' })], 5)).toBeNull();
    });
    it('faixa de apoio põe o nicho na frente e gira quando passa do limite', () => {
        const apoios = ['g1', 'g2', 'g3', 'g4'].map(id => p({ id, cota: 'apoio' })).concat(p({ id: 'nicho', cota: 'apoio', areas: ['audio'] }));
        expect(escolherApoios(apoios.slice(0, 3), 9).map(x => x.id)).toEqual(['g1', 'g2', 'g3']);
        expect(escolherApoios(apoios, 0).map(x => x.id)).toEqual(['nicho', 'g1', 'g2', 'g3']);
        expect(escolherApoios(apoios, 2).map(x => x.id)).toEqual(['g2', 'g3', 'g4', 'nicho']);
    });
});

describe('arquivo de patrocinadores', () => {
    it('aceita o item bem formado e limpa os campos', () => {
        const item = normalizarPatrocinador({ id: 'Audio-Pro', nome: ' Áudio Pro ', cota: 'oferecimento', areas: ['audio'], ufs: ['sp', 'xx1'], link: 'https://audio.pro/loja', logo: 'audio-pro.png', cor: '#0EA5E9', peso: 99, fim: '2026-12-31' });
        expect(item).toMatchObject({ id: 'audio-pro', nome: 'Áudio Pro', cota: 'oferecimento', areas: ['audio'], ufs: ['SP'], logo: 'audio-pro.png', peso: 10, fim: '2026-12-31' });
    });
    it('recusa item sem nome, sem área ou com id estranho; tira link e imagem perigosos', () => {
        expect(normalizarPatrocinador({ id: 'x', nome: '', areas: 'todas' })).toBeNull();
        expect(normalizarPatrocinador({ id: 'x', nome: 'X', areas: [] })).toBeNull();
        expect(normalizarPatrocinador({ id: '../x', nome: 'X', areas: 'todas' })).toBeNull();
        const item = normalizarPatrocinador({ id: 'x', nome: 'X', areas: 'todas', link: 'javascript:alert(1)', logo: '../../segredo.png', arte: 'http://sem-s.com/a.png' });
        expect(item).toMatchObject({ cota: 'apoio', peso: 1 });
        expect(item?.link).toBeUndefined();
        expect(item?.logo).toBeUndefined();
        expect(item?.arte).toBeUndefined();
    });
    it('ignora repetidos e arquivo malformado', () => {
        expect(lerLista({ patrocinadores: [{ id: 'a', nome: 'A', areas: 'todas' }, { id: 'a', nome: 'Outro', areas: 'todas' }, 'lixo'] })).toHaveLength(1);
        expect(lerLista(null)).toEqual([]);
        expect(lerLista({ patrocinadores: 'x' })).toEqual([]);
    });
    it('marca o link para o patrocinador medir as visitas, sem mexer no que ele já marcou', () => {
        expect(linkDoPatrocinador(p({ id: 'audio-pro', link: 'https://audio.pro/loja?x=1' }), 'abertura'))
            .toBe('https://audio.pro/loja?x=1&utm_source=controle_de_freelas&utm_medium=abertura&utm_campaign=audio-pro');
        expect(linkDoPatrocinador(p({ link: 'https://audio.pro/?utm_source=deles' }), 'apoio')).toBe('https://audio.pro/?utm_source=deles');
        expect(linkDoPatrocinador(p({}), 'apoio')).toBeNull();
    });
});
