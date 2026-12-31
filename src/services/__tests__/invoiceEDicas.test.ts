import { describe, expect, it } from 'vitest';
import { Freela } from '../../types';
import {
    InvoiceData, clienteLimpo, detalheDoItem, horarioDoItem, mensagemDeEnvio, periodoCurto, prazoInvoice, proximoNumero,
    prestadorComDrt, linhaResponsavelTecnico, nomeArquivoInvoice,
} from '../invoiceService';
import { nomeParaArquivo } from '../textService';
import { posicaoDaDica } from '../../components/Dicas';

const freela = (extra: Partial<Freela> = {}): Freela => ({
    id: 'f1', descricao: 'Operação de som', valor: 850, data_evento: '2026-11-02', tipo_servico: 'show', categoria: 'som',
    status: 'pendente', declara_mei: false, contratante: 'Produtora Aurora', local: 'Teatro Municipal',
    horario_inicio: '14:00', horario_fim: '23:00', created_at: '', updated_at: '', ...extra,
});

describe('número e prazo da invoice', () => {
    it('numera em sequência e recomeça a cada ano', () => {
        expect(proximoNumero({ ano: 0, n: 0 }, 2026)).toBe('2026-0001');
        expect(proximoNumero({ ano: 2026, n: 7 }, 2026)).toBe('2026-0008');
        expect(proximoNumero({ ano: 2026, n: 7 }, 2027)).toBe('2027-0001');
    });
    it('diz o prazo em palavras', () => {
        expect(prazoInvoice('2026-11-30', '2026-11-30')).toEqual({ texto: 'vence hoje', vencida: false });
        expect(prazoInvoice('2026-12-01', '2026-11-30')).toEqual({ texto: 'vence amanhã', vencida: false });
        expect(prazoInvoice('2026-12-07', '2026-11-30')).toEqual({ texto: 'vence em 7 dias', vencida: false });
        expect(prazoInvoice('2026-11-29', '2026-11-30')).toEqual({ texto: 'venceu ontem', vencida: true });
        expect(prazoInvoice('2026-11-20', '2026-11-30')).toEqual({ texto: 'venceu há 10 dias', vencida: true });
    });
    it('encurta o período quando é no mesmo ano', () => {
        expect(periodoCurto({ inicio: '2026-11-02', fim: '2026-11-02' })).toBe('02/11/2026');
        expect(periodoCurto({ inicio: '2026-11-02', fim: '2026-11-09' })).toBe('02/11 a 09/11/2026');
        expect(periodoCurto({ inicio: '2026-12-30', fim: '2027-01-02' })).toBe('30/12/2026 a 02/01/2027');
    });
});

describe('nome do arquivo', () => {
    const invoice = (contratante: string) => ({ numero: '2026-0007', contratante } as InvoiceData);
    it('tira só o acento, sem perder a letra', () => {
        expect(nomeArquivoInvoice(invoice('Festival Maré Alta'))).toBe('invoice-2026-0007-festival-mare-alta.pdf');
        expect(nomeArquivoInvoice(invoice('  Ação & Produção São João  '))).toBe('invoice-2026-0007-acao-producao-sao-joao.pdf');
    });
    it('sem nada aproveitável no nome, usa um nome padrão', () => {
        expect(nomeArquivoInvoice(invoice('🎪'))).toBe('invoice-2026-0007-contratante.pdf');
        expect(nomeParaArquivo(null)).toBe('');
    });
});

describe('linha de cada serviço', () => {
    it('junta função, local e horário, só o que existir', () => {
        expect(detalheDoItem(freela())).toBe('Som · Teatro Municipal · 14:00 - 23:00');
        expect(detalheDoItem(freela({ local: '', horario_inicio: null, horario_fim: null }))).toBe('Som');
        expect(detalheDoItem(freela({ categoria: 'outro', categoria_customizada: 'Roadie' }))).toContain('Roadie');
    });
    it('trata festival e trabalho com prazo de entrega', () => {
        expect(detalheDoItem(freela({ data_fim: '2026-11-05' }))).toBe('Som · Teatro Municipal · 14:00 - 23:00 (diário) · cachê único');
        expect(horarioDoItem(freela({ entrega: { hora: '18:00', entregue: false } }))).toBe('Entrega até 18:00');
        expect(horarioDoItem(freela({ entrega: { entregue: false } }))).toBe('Entrega');
    });
});

describe('dados do contratante e mensagem de envio', () => {
    it('ignora dados do contratante em branco', () => {
        expect(clienteLimpo(null)).toBeNull();
        expect(clienteLimpo({ documento: '  ', responsavel: '', contato: '' })).toBeNull();
        expect(clienteLimpo({ documento: ' 45.678.901/0001-23 ' })).toEqual({ documento: '45.678.901/0001-23', responsavel: '', contato: '' });
    });
    const dados = (extra: Partial<InvoiceData> = {}): InvoiceData => ({
        numero: '2026-0007', emissao: '2026-11-30', vencimento: '2026-12-07', prestador: { nome: 'Carlos' },
        contratante: 'Produtora Aurora', itens: [freela(), freela({ id: 'f2', data_evento: '2026-11-09', valor: 150 })], ...extra,
    });
    it('fala com o responsável quando há um, e cita total, vencimento e PIX', () => {
        const m = mensagemDeEnvio(dados({ cliente: { responsavel: 'Marina' }, pix: { tipo: 'email', chave: 'a@b.com', nome: 'Carlos', cidade: 'SP' } }));
        expect(m.startsWith('Olá, Marina! Segue a invoice nº 2026-0007, referente a 2 serviços de 02/11/2026 a 09/11/2026.')).toBe(true);
        expect(m).toContain('com vencimento em 07/12/2026');
        expect(m).toContain('PIX');
        expect(m).toMatch(/1\.000,00/);
    });
    it('sem responsável usa o contratante; sem PIX não fala em PIX', () => {
        const m = mensagemDeEnvio(dados({ itens: [freela()] }));
        expect(m.startsWith('Olá, Produtora Aurora! Segue a invoice nº 2026-0007, referente a 1 serviço em 02/11/2026.')).toBe(true);
        expect(m).not.toContain('PIX');
    });
});

describe('responsável técnico na invoice', () => {
    it('usa o DRT do perfil quando os dados de cobrança não têm o dele', () => {
        const p = prestadorComDrt({ nome: 'Carlos' }, { drt: '12345', drt_uf: 'SP' });
        expect(linhaResponsavelTecnico(p)).toBe('Responsável técnico · DRT/SRTE 12345/SP');
    });
    it('respeita o DRT apagado de propósito nos dados de cobrança', () => {
        const p = prestadorComDrt({ nome: 'Carlos', drt: '' }, { drt: '12345', drt_uf: 'SP' });
        expect(linhaResponsavelTecnico(p)).toBe('');
    });
    it('sem registro, nenhuma linha', () => {
        expect(linhaResponsavelTecnico({ nome: 'Carlos' })).toBe('');
    });
});

describe('posição da dica na tela', () => {
    const tela = { largura: 375, altura: 812 };
    const bolha = { largura: 200, altura: 50 };
    const alvo = (left: number, top: number, width = 60, height = 40) => ({ left, top, width, height, right: left + width, bottom: top + height });
    it('fica acima do alvo, centralizada', () => {
        expect(posicaoDaDica(alvo(150, 400), null, bolha, tela)).toEqual({ x: 80, y: 342 });
    });
    it('sem espaço em cima, vai para baixo', () => {
        expect(posicaoDaDica(alvo(150, 20), null, bolha, tela).y).toBe(68);
    });
    it('nunca sai pela lateral nem pelo pé da tela', () => {
        expect(posicaoDaDica(alvo(340, 400, 30), null, bolha, tela).x).toBe(167);
        expect(posicaoDaDica(alvo(0, 400, 30), null, bolha, tela).x).toBe(8);
        expect(posicaoDaDica(alvo(150, 0, 60, 800), null, bolha, tela).y).toBe(754);
    });
    it('em alvo grande acompanha o dedo', () => {
        const p = posicaoDaDica(alvo(10, 100, 350, 400), { x: 300, y: 300 }, bolha, tela);
        expect(p).toEqual({ x: 167, y: 224 }); // 18 acima do dedo, mais a altura da bolha e a folga
    });
});
