import { describe, expect, it } from 'vitest';
import { EventoContratante, Vaga, custosCsv, ordemDoDia } from '../contaService';

const evento: EventoContratante = {
    id: 'e1', nome: 'Festival de Verão', cliente: 'Prefeitura', local: 'Arena', data: '2027-01-15', data_fim: '2027-01-16',
    orcamento: 5000, notas: 'Credencial na portaria 2.', arquivado: false,
    resumo: { vagas: 4, confirmados: 2, convidados: 1, abertas: 1, comprometido: 1400, pago: 600, a_pagar: 800, orcamento: 5000, cobrancas: 0 },
};
const vaga = (extra: Partial<Vaga>): Vaga => ({
    id: 1, area: 'audio', funcao: 'Técnico de PA', cache: 800, chamada: '14:00', hora_fim: null, obs: '', status: 'confirmado', pago: false,
    cobrado: false, pessoa: { id: 7, nome: 'Ana', foto: '', contato: null }, job_id: 'j1', post_id: null, post_status: null, interessados: 0, ...extra,
});
const escala: Vaga[] = [
    vaga({}),
    vaga({ id: 2, area: 'luz', funcao: 'Operador de luz', cache: 600, chamada: '10:00', pago: true, pessoa: { id: null, nome: 'Beto', foto: '', contato: '11999990000' }, job_id: null }),
    vaga({ id: 3, funcao: 'Monitor', chamada: null, status: 'convidado', pessoa: { id: 9, nome: 'Caio', foto: '', contato: null } }),
    vaga({ id: 4, area: 'video', funcao: 'Operador de câmera', status: 'aberta', pessoa: null, job_id: null }),
];
const nomeArea = (id: string) => ({ audio: 'Áudio', luz: 'Iluminação', video: 'Vídeo' }[id] || id);

describe('ordem do dia do evento', () => {
    const texto = ordemDoDia(evento, escala, nomeArea);
    const linhas = texto.split('\n');

    it('abre com o nome, o período e o local', () => {
        expect(linhas[0]).toBe('*Festival de Verão*');
        expect(linhas[1]).toBe('15/01/2027 a 16/01/2027 • Arena');
    });
    it('ordena pela chamada e deixa quem não tem horário por último', () => {
        expect(linhas[3]).toContain('10:00  Beto • Operador de luz (Iluminação)');
        expect(linhas[4]).toContain('14:00  Ana');
        expect(linhas[5]).toBe('--:--  Caio • Monitor (Áudio) (a confirmar)');
    });
    it('conta as vagas abertas sem listar ninguém nelas e termina com os avisos', () => {
        expect(texto).toContain('1 vaga em aberto.');
        expect(texto).not.toContain('Operador de câmera');
        expect(linhas[linhas.length - 1]).toBe('Credencial na portaria 2.');
    });
    it('avisa quando não há equipe', () => {
        expect(ordemDoDia({ ...evento, data_fim: null, notas: '' }, [], nomeArea)).toBe('*Festival de Verão*\n15/01/2027 • Arena\n\nEquipe ainda não definida.');
    });
});

describe('planilha de custos do evento', () => {
    const linhas = custosCsv(evento, escala, nomeArea).split('\r\n');

    it('traz uma linha por vaga, com decimal em vírgula', () => {
        expect(linhas[0]).toBe('Disciplina;Função;Pessoa;Chamada;Situação;Cachê (R$);Pago');
        expect(linhas[1]).toBe('"Áudio";"Técnico de PA";"Ana";"14:00";"Confirmado";800,00;Não');
        expect(linhas[2]).toContain('"Beto"');
        expect(linhas[2].endsWith('600,00;Sim')).toBe(true);
        expect(linhas[4]).toContain('"(vaga aberta)"');
    });
    it('fecha com os totais do evento', () => {
        expect(linhas.slice(-4)).toEqual(['"Orçamento";;;;;5000,00', '"Comprometido (confirmados)";;;;;1400,00', '"Pago";;;;;600,00', '"A pagar";;;;;800,00']);
    });
    it('não deixa um nome virar fórmula na planilha', () => {
        const csv = custosCsv(evento, [vaga({ pessoa: { id: null, nome: '=SOMA(A1)', foto: '', contato: null } })], nomeArea);
        expect(csv).toContain(`"'=SOMA(A1)"`);
    });
});
