import { describe, expect, it } from 'vitest';
import arquivo from '../../../public/mural.json';
import { perfilVazio } from '../perfilService';
import {
    PostMural, canalInteresse, contarNovos, expirou, mensagemInteresse, noPerfil,
    postsDoMural, postsValidos, quandoPost, validarPost, acompanharPosts,
} from '../muralService';

const post = (extra: Partial<PostMural>): PostMural => ({
    id: 'p1', tipo: 'curso', titulo: 'Curso', texto: 'texto', autor: { nome: 'Escola' }, areas: ['audio'],
    publicado_em: '2026-11-01', ...extra,
});
const perfilAudio = { ...perfilVazio(), nome: 'Ana', cidade: 'São Paulo', areas: ['audio'], funcoes: { audio: ['Técnico de PA'] } };

describe('arquivo publicado (public/mural.json)', () => {
    it('só tem posts válidos e ids únicos', () => {
        const problemas = arquivo.posts.flatMap(p => validarPost(p).map(e => `${p.id}: ${e}`));
        expect(problemas).toEqual([]);
        expect(new Set(arquivo.posts.map(p => p.id)).size).toBe(arquivo.posts.length);
        expect(postsValidos(arquivo.posts)).toHaveLength(arquivo.posts.length);
    });
    it('marca como exemplo todo post que não é do próprio app', () => {
        arquivo.posts.filter(p => p.autor.nome.includes('exemplo')).forEach(p => expect((p as PostMural).exemplo).toBe(true));
    });
});

describe('validação', () => {
    it('aponta os problemas de um post malfeito', () => {
        const erros = validarPost({ id: 'x', tipo: 'festa', titulo: '', texto: 't', autor: {}, areas: ['som'], publicado_em: '30/11/2026', link: 'http://a.com' });
        expect(erros.join('|')).toContain('tipo inválido');
        expect(erros.join('|')).toContain('título ausente');
        expect(erros.join('|')).toContain('autor.nome ausente');
        expect(erros.join('|')).toContain('área desconhecida: som');
        expect(erros.join('|')).toContain('publicado_em');
        expect(erros.join('|')).toContain('link deve começar com https://');
    });
    it('descarta post inválido e id repetido, sem derrubar os outros', () => {
        expect(postsValidos([post({}), post({}), { id: 'ruim' }, post({ id: 'p2' })]).map(p => p.id)).toEqual(['p1', 'p2']);
        expect(postsValidos('lixo')).toEqual([]);
    });
});

describe('a bolha', () => {
    it('técnico de som não recebe post de outra área', () => {
        expect(noPerfil(post({ areas: ['bar_alimentacao'] }), perfilAudio)).toBe(false);
        expect(noPerfil(post({ areas: ['bar_alimentacao', 'audio'] }), perfilAudio)).toBe(true);
    });
    it('comunicado e post de todas as áreas chegam a todos', () => {
        expect(noPerfil(post({ tipo: 'comunicado', areas: ['bar_alimentacao'] }), perfilAudio)).toBe(true);
        expect(noPerfil(post({ areas: 'todas' }), perfilAudio)).toBe(true);
    });
    it('respeita o tipo de conteúdo que a pessoa pediu', () => {
        const semCursos = { ...perfilAudio, conteudos: ['vagas'] };
        expect(noPerfil(post({ tipo: 'curso' }), semCursos)).toBe(false);
        expect(noPerfil(post({ tipo: 'vaga' }), semCursos)).toBe(true);
    });
    it('sem perfil mostra tudo', () => {
        expect(noPerfil(post({ areas: ['bar_alimentacao'] }), null)).toBe(true);
    });
});

describe('mural do usuário', () => {
    const hoje = '2026-11-29';
    it('some depois da validade, da data final ou da data do evento', () => {
        expect(expirou(post({ expira_em: '2026-11-28' }), hoje)).toBe(true);
        expect(expirou(post({ data: '2026-11-20', data_fim: '2026-11-29' }), hoje)).toBe(false);
        expect(expirou(post({ data: '2026-11-28' }), hoje)).toBe(true);
        expect(expirou(post({}), hoje)).toBe(false);
    });
    it('não mostra post com publicação futura; patrocinado vem antes, depois os mais novos', () => {
        const lista = postsDoMural([
            post({ id: 'velho', publicado_em: '2026-11-01' }),
            post({ id: 'novo', publicado_em: '2026-11-20' }),
            post({ id: 'pago', publicado_em: '2026-11-05', patrocinado: true }),
            post({ id: 'futuro', publicado_em: '2026-12-01' }),
            post({ id: 'outra-area', areas: ['seguranca'] }),
        ], perfilAudio, hoje);
        expect(lista.map(p => p.id)).toEqual(['pago', 'novo', 'velho']);
    });
    it('conta os que ainda não foram vistos (o número do sino)', () => {
        expect(contarNovos([post({ id: 'a' }), post({ id: 'b' })], ['a'])).toBe(1);
    });
    it('escreve a data do post', () => {
        expect(quandoPost(post({ data: '2026-12-12', data_fim: '2026-12-13', hora: '09:00' }))).toBe('12/12 a 13/12/2026 às 09:00');
        expect(quandoPost(post({ data: '2026-12-09' }))).toBe('09/12/2026');
        expect(quandoPost(post({}))).toBeNull();
    });
});

describe('tenho interesse', () => {
    it('monta a mensagem com o que o perfil autoriza mostrar', () => {
        expect(mensagemInteresse(post({ titulo: 'Curso de RF' }), perfilAudio))
            .toBe('Olá! Vi no Mural do Freela: "Curso de RF". Tenho interesse. Meu nome é Ana, atuo como Técnico de PA, em São Paulo.');
        expect(mensagemInteresse(post({ titulo: 'Curso de RF' }), null)).toBe('Olá! Vi no Mural do Freela: "Curso de RF". Tenho interesse.');
    });
    it('abre o WhatsApp do anunciante; sem WhatsApp, o e-mail; sem contato, o link', () => {
        expect(canalInteresse(post({ contato: { whatsapp: '(11) 99570-0408' } }), 'oi')?.url).toBe('https://wa.me/5511995700408?text=oi');
        expect(canalInteresse(post({ contato: { email: 'a@b.com' } }), 'oi')?.tipo).toBe('email');
        expect(canalInteresse(post({ link: 'https://x.com' }), 'oi')?.tipo).toBe('link');
        expect(canalInteresse(post({}), 'oi')).toBeNull();
    });
});

describe('acompanharPosts', () => {
    const comp = (extra = {}) => ({
        id: 'c1', titulo: 'Curso', data: '2026-12-10', data_fim: null, hora: '09:00', local: 'SP',
        origem: 'mural' as const, post_id: 'p1', created_at: '2026-11-01T00:00:00Z', ...extra,
    });
    const post = (extra = {}) => ({
        id: 'p1', tipo: 'curso' as const, titulo: 'Curso', texto: 'x', autor: { nome: 'A' }, areas: 'todas' as const,
        data: '2026-12-10', hora: '09:00', local: 'SP', publicado_em: '2026-11-01', ...extra,
    });

    it('sem mudança devolve a mesma lista', () => {
        const lista = [comp()];
        const r = acompanharPosts(lista, [post()]);
        expect(r.compromissos).toBe(lista);
        expect(r.mudancas).toEqual([]);
    });

    it('data nova atualiza o compromisso e avisa', () => {
        const r = acompanharPosts([comp()], [post({ data: '2026-12-12', hora: '10:00' })]);
        expect(r.compromissos[0].data).toBe('2026-12-12');
        expect(r.compromissos[0].hora).toBe('10:00');
        expect(r.mudancas).toEqual([{ titulo: 'Curso', de: '10/12/2026 às 09:00', para: '12/12/2026 às 10:00' }]);
    });

    it('mudança só de local atualiza sem avisar', () => {
        const r = acompanharPosts([comp()], [post({ local: 'Rio' })]);
        expect(r.compromissos[0].local).toBe('Rio');
        expect(r.mudancas).toEqual([]);
    });

    it('post que saiu do mural ou ficou sem data não mexe no compromisso', () => {
        const lista = [comp()];
        expect(acompanharPosts(lista, []).compromissos).toBe(lista);
        expect(acompanharPosts(lista, [post({ data: null })]).compromissos).toBe(lista);
    });
});
