// Formatação usada no app inteiro (um lugar só, para todas as telas mostrarem igual).

const REAIS = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

// 1234.5 -> "R$ 1.234,50"
export const brl = (valor: number): string => REAIS.format(valor);

// ---- Campo de valor com máscara: a pessoa digita "1500" e vê "1.500"; com vírgula entram os centavos.

// Texto do campo -> número (1.500,50 -> 1500.5). Campo vazio ou só vírgula vale 0.
export const valorDoTexto = (texto: string): number => {
    const [inteiro, centavos = ''] = texto.replace(/\./g, '').split(',');
    const n = parseFloat(`${inteiro.replace(/\D/g, '') || '0'}.${centavos.replace(/\D/g, '').slice(0, 2) || '0'}`);
    return Number.isFinite(n) ? n : 0;
};

// Número -> texto do campo (1500.5 -> "1.500,50"; 1500 -> "1.500"). Zero ou vazio -> "".
export const textoDoValor = (valor?: number | null): string => {
    if (!valor || !(valor > 0)) return '';
    const centavos = Math.round(valor * 100);
    const inteiro = Math.floor(centavos / 100).toLocaleString('pt-BR');
    return centavos % 100 === 0 ? inteiro : `${inteiro},${String(centavos % 100).padStart(2, '0')}`;
};

// O que foi digitado -> como o campo mostra. `anterior` é o que o campo mostrava antes da tecla.
// Aceita vírgula ou ponto como separador de centavos (alguns teclados só têm o ponto); os pontos
// de milhar são colocados aqui e não contam como separador.
export const mascararValor = (digitado: string, anterior = ''): string => {
    let bruto = digitado.replace(/[^\d.,]/g, '');
    if (!bruto.includes(',')) {
        // Ponto digitado agora (o texto cresceu e o ponto está no fim, ou seguido de 1 ou 2 dígitos sem
        // formar grupo de milhar) vale como vírgula. Ao apagar, os pontos são sempre de milhar.
        const cresceu = bruto.length > anterior.length;
        const m = /\.(\d{0,2})$/.exec(bruto);
        if (cresceu && m && !anterior.includes(',') && (m[1].length < 3) && !/\.\d{3}$/.test(bruto)
            && (bruto.endsWith('.') || !anterior.replace(/\D/g, '').startsWith(bruto.replace(/\D/g, '').slice(0, -1)) || anterior.endsWith(','))) {
            bruto = `${bruto.slice(0, m.index)},${m[1]}`;
        }
    }
    const [parteInteira, ...resto] = bruto.split(',');
    const inteiro = parteInteira.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 9);
    const temVirgula = bruto.includes(',');
    const centavos = resto.join('').replace(/\D/g, '').slice(0, 2);
    if (!inteiro && !temVirgula) return '';
    const comMilhar = (inteiro || '0').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return temVirgula ? `${comMilhar},${centavos}` : comMilhar;
};

// Iniciais de um nome, para o lugar da foto: "Ana Maria Souza" -> "AS", "ana@exemplo.com" -> "A".
export const iniciais = (nome: string): string => {
    const palavras = nome.split('@')[0].split(/\s+/).map(p => p.replace(/^[^\p{L}\p{N}]+/u, '')).filter(Boolean);
    if (palavras.length === 0) return '?';
    const primeira = (p: string) => [...p][0].toLocaleUpperCase('pt-BR');
    return palavras.length === 1 ? primeira(palavras[0]) : primeira(palavras[0]) + primeira(palavras[palavras.length - 1]);
};
