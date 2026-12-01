// Formatação usada no app inteiro (um lugar só, para todas as telas mostrarem igual).

const REAIS = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

// 1234.5 -> "R$ 1.234,50"
export const brl = (valor: number): string => REAIS.format(valor);
