import { Freela } from '../types';

// "Hoje" no fuso do aparelho, em YYYY-MM-DD. Não usar toISOString(): ele é UTC
// e, no Brasil, depois das 21h já devolve o dia seguinte.
export const hojeLocal = (d: Date = new Date()): string =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// Pendente x atrasado é sempre consequência do vencimento: quem não está pago e
// tem vencimento fica "atrasada" depois da data e "pendente" até ela.
export const comStatusAtual = (f: Freela, hoje: string = hojeLocal()): Freela => {
    if (f.status === 'pago' || !f.data_vencimento) return f;
    const status = f.data_vencimento < hoje ? 'atrasada' : 'pendente';
    return f.status === status ? f : { ...f, status };
};
