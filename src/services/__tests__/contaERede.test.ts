import { describe, expect, it } from 'vitest';
import { Compromisso } from '../../types';
import { ErroApi, Interessado, interessadosCsv, mensagemDoErro, quandoFoi } from '../contaService';
import { eventoDoCompromisso } from '../googleService';
import { PostMural, instagramEmbed, naRegiao, postsDoMural } from '../muralService';
import { lugarDe, normalizarPerfil, perfilVazio } from '../perfilService';

const post = (extra: Partial<PostMural>): PostMural => ({
    id: 'p1', tipo: 'curso', titulo: 'Curso', texto: 'texto', autor: { nome: 'Escola' }, areas: ['audio'],
    publicado_em: '2026-11-01', ...extra,
});
const perfil = (extra = {}) => ({ ...perfilVazio(), nome: 'Ana', cidade: 'São Paulo', uf: 'SP', areas: ['audio'], ...extra });

describe('filtro "minha região"', () => {
    it('mostra post sem região, do país todo e online', () => {
        expect(naRegiao(post({}), perfil())).toBe(true);
        expect(naRegiao(post({ regiao: 'Todo o Brasil' }), perfil())).toBe(true);
        expect(naRegiao(post({ regiao: 'Online' }), perfil())).toBe(true);
    });
    it('casa pelo estado ou pela cidade, sem depender de acento ou maiúscula', () => {
        expect(naRegiao(post({ regiao: 'Campinas, SP' }), perfil())).toBe(true);
        expect(naRegiao(post({ regiao: 'sao paulo' }), perfil({ uf: '' }))).toBe(true);
        expect(naRegiao(post({ regiao: 'Rio de Janeiro, RJ' }), perfil())).toBe(false);
        // "SP" dentro de outra palavra não conta
        expect(naRegiao(post({ regiao: 'Aspen' }), perfil({ cidade: '' }))).toBe(false);
    });
    it('sem cidade nem estado no perfil, não esconde nada', () => {
        expect(naRegiao(post({ regiao: 'Rio de Janeiro, RJ' }), perfil({ cidade: '', uf: '' }))).toBe(true);
        expect(naRegiao(post({ regiao: 'Rio de Janeiro, RJ' }), null)).toBe(true);
    });
    it('só filtra quando o usuário liga; autores ocultos somem sempre', () => {
        const posts = [
            post({ id: 'sp', regiao: 'São Paulo, SP' }),
            post({ id: 'rj', regiao: 'Rio de Janeiro, RJ' }),
            post({ id: 'chato', autor: { nome: 'X', id: 7 }, origem: 'servidor' }),
        ];
        expect(postsDoMural(posts, perfil(), '2026-11-10').map(p => p.id).sort()).toEqual(['chato', 'rj', 'sp']);
        expect(postsDoMural(posts, perfil(), '2026-11-10', { soMinhaRegiao: true }).map(p => p.id).sort()).toEqual(['chato', 'sp']);
        expect(postsDoMural(posts, perfil(), '2026-11-10', { autoresOcultos: [7] }).map(p => p.id).sort()).toEqual(['rj', 'sp']);
    });
});

describe('post do Instagram dentro do app', () => {
    it('monta o endereço de incorporação de posts e reels', () => {
        expect(instagramEmbed('https://www.instagram.com/p/CxYz12345Ab/')).toBe('https://www.instagram.com/p/CxYz12345Ab/embed/');
        expect(instagramEmbed('https://instagram.com/reel/Cabc_123-Z/?igsh=xyz')).toBe('https://www.instagram.com/reel/Cabc_123-Z/embed/');
        expect(instagramEmbed('https://www.instagram.com/escola/p/CxYz12345Ab/')).toBe('https://www.instagram.com/p/CxYz12345Ab/embed/');
    });
    it('não inventa endereço para perfil, outro site ou link sem https', () => {
        expect(instagramEmbed('https://www.instagram.com/escola/')).toBeNull();
        expect(instagramEmbed('https://exemplo.com/p/CxYz12345Ab/')).toBeNull();
        expect(instagramEmbed('http://www.instagram.com/p/CxYz12345Ab/')).toBeNull();
        expect(instagramEmbed(null)).toBeNull();
    });
});

describe('perfil com os dados da conta', () => {
    it('limpa o WhatsApp, o estado e o texto de apresentação', () => {
        const p = normalizarPerfil({ ...perfil(), uf: 'XX', whatsapp: '(11) 98888-7777', sobre: `  ${'a'.repeat(400)}  `, visivel: true });
        expect(p.uf).toBe('');
        expect(p.whatsapp).toBe('11988887777');
        expect(p.sobre).toHaveLength(300);
        expect(p.visivel).toBe(true);
        expect(p.mostrar_email).toBe(false);
    });
    it('perfil antigo (sem os campos novos) continua válido', () => {
        const antigo = { tipos: ['freela' as const], nome: 'Zé', cidade: 'Recife', areas: ['audio'], funcoes: {}, conteudos: ['freelas'], updated_at: '' };
        const p = normalizarPerfil(antigo);
        expect(p.visivel).toBe(false);
        expect(p.uf).toBe('');
        expect(lugarDe(p)).toBe('Recife');
        expect(lugarDe({ cidade: 'Recife', uf: 'PE' })).toBe('Recife, PE');
    });
});

describe('lista de interessados', () => {
    const lista: Interessado[] = [
        { usuario_id: 1, nome: 'Ana "PA" Souza', cidade: 'São Paulo, SP', mensagem: 'Olá!\nTenho interesse; posso sábado.', whatsapp: '11988887777', email: null, drt: { numero: '12345', uf: 'SP', categoria: 'tecnico' }, quando: 0 },
        { usuario_id: 2, nome: '=cmd()', cidade: '', mensagem: '', whatsapp: null, email: 'b@c.com', quando: 0 },
    ];
    it('gera planilha com cabeçalho, uma linha por pessoa e aspas tratadas', () => {
        const linhas = interessadosCsv(lista).split('\r\n');
        expect(linhas).toHaveLength(3);
        expect(linhas[0]).toBe('Nome;Cidade;WhatsApp;E-mail;LinkedIn;Instagram;DRT/SRTE;Mensagem;Quando');
        expect(linhas[1]).toContain('"Ana ""PA"" Souza";"São Paulo, SP";"11988887777";"";"";"";"12345/SP";"Olá! Tenho interesse; posso sábado."');
    });
    it('não deixa um nome virar fórmula na planilha', () => {
        expect(interessadosCsv(lista).split('\r\n')[2].startsWith('"\'=cmd()"')).toBe(true);
    });
    it('mostra dia e hora no formato daqui', () => {
        expect(quandoFoi(new Date(2026, 10, 5, 9, 7).getTime() / 1000)).toBe('05/11 às 09:07');
    });
    it('usa a mensagem do servidor quando existe', () => {
        expect(mensagemDoErro(new ErroApi('titulo', 'Escreva um título.', 400))).toBe('Escreva um título.');
        expect(mensagemDoErro(new Error('x'))).toBe('Não deu certo. Tente de novo.');
    });
});

describe('compromisso do Mural no Google Agenda', () => {
    const c = (extra: Partial<Compromisso>): Compromisso => ({ id: 'c1', titulo: 'Curso de RF', data: '2026-12-12', origem: 'mural', created_at: '', ...extra });
    it('sem horário vira evento de dia inteiro', () => {
        const e = eventoDoCompromisso(c({}));
        expect(e.start).toEqual({ date: '2026-12-12' });
        expect(e.end).toEqual({ date: '2026-12-13' });
        expect(e.summary).toBe('📌 Curso de RF');
    });
    it('com horário dura duas horas, passando da meia-noite se preciso', () => {
        expect(eventoDoCompromisso(c({ hora: '09:00' })).end).toEqual({ dateTime: '2026-12-12T11:00:00', timeZone: 'America/Sao_Paulo' });
        expect(eventoDoCompromisso(c({ hora: '23:30' })).end).toEqual({ dateTime: '2026-12-13T01:30:00', timeZone: 'America/Sao_Paulo' });
    });
    it('vários dias cobre o período inteiro (o fim do Google é o dia seguinte)', () => {
        const e = eventoDoCompromisso(c({ data_fim: '2026-12-13', hora: '09:00' }));
        expect(e.start).toEqual({ date: '2026-12-12' });
        expect(e.end).toEqual({ date: '2026-12-14' });
        expect(e.description).toContain('Horário: 09:00');
    });
});
