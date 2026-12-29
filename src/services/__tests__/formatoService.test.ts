import { describe, expect, it } from 'vitest';
import { mascararValor, textoDoValor, valorDoTexto, iniciais } from '../formatoService';

// Simula a digitação tecla a tecla, como no campo
const digitar = (teclas: string): string => teclas.split('').reduce((campo, t) => mascararValor(campo + t, campo), '');

describe('máscara de valor', () => {
    it('põe o ponto de milhar enquanto digita', () => {
        expect(digitar('5')).toBe('5');
        expect(digitar('500')).toBe('500');
        expect(digitar('1500')).toBe('1.500');
        expect(digitar('12345678')).toBe('12.345.678');
    });
    it('vírgula abre os centavos, no máximo dois', () => {
        expect(digitar('1500,')).toBe('1.500,');
        expect(digitar('1500,5')).toBe('1.500,5');
        expect(digitar('1500,509')).toBe('1.500,50');
        expect(digitar(',5')).toBe('0,5');
    });
    it('ponto digitado vale como vírgula (teclado sem vírgula)', () => {
        expect(digitar('12.5')).toBe('12,5');
        expect(digitar('1500.75')).toBe('1.500,75');
    });
    it('ao apagar, o ponto de milhar não vira centavos', () => {
        expect(mascararValor('1.50', '1.500')).toBe('150');
        expect(mascararValor('12.34', '12.345')).toBe('1.234');
        expect(mascararValor('', '5')).toBe('');
    });
    it('ignora letras, zeros à esquerda e colagens com R$', () => {
        expect(mascararValor('R$ 1.500,00')).toBe('1.500,00');
        expect(digitar('007')).toBe('7');
        expect(mascararValor('abc')).toBe('');
    });
    it('converte texto em número e número em texto', () => {
        expect(valorDoTexto('1.500,50')).toBe(1500.5);
        expect(valorDoTexto('1.500')).toBe(1500);
        expect(valorDoTexto('1.500,')).toBe(1500);
        expect(valorDoTexto('')).toBe(0);
        expect(textoDoValor(1500)).toBe('1.500');
        expect(textoDoValor(1500.5)).toBe('1.500,50');
        expect(textoDoValor(0)).toBe('');
        expect(textoDoValor(undefined)).toBe('');
    });
});

describe('iniciais no lugar da foto', () => {
    it('primeira letra do primeiro e do último nome', () => {
        expect(iniciais('Ana Maria Souza')).toBe('AS');
        expect(iniciais('  érica   de lima ')).toBe('ÉL');
    });
    it('um nome só, e-mail e vazio', () => {
        expect(iniciais('Zeca')).toBe('Z');
        expect(iniciais('ana.souza@exemplo.com')).toBe('A');
        expect(iniciais('')).toBe('?');
        expect(iniciais('(Som) & Luz')).toBe('SL');
    });
});
