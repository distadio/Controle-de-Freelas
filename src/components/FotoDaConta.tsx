import React, { useState } from 'react';
import { iniciais } from '../services/formatoService';

interface FotoDaContaProps {
    foto?: string;
    nome: string;
    tamanho: string; // classes de largura e altura, ex.: "w-7 h-7"
    letra?: string; // classe do tamanho da letra
}

// Foto da conta Google. Sem foto (ou se ela não carregar, ex.: sem internet), mostra as iniciais do
// nome desenhadas aqui mesmo: o nome da pessoa não sai do aparelho para nenhum outro site.
const FotoDaConta: React.FC<FotoDaContaProps> = ({ foto, nome, tamanho, letra = 'text-xs' }) => {
    const [falhou, setFalhou] = useState<string | null>(null);
    if (foto && falhou !== foto) {
        return <img src={foto} alt={nome} referrerPolicy="no-referrer" onError={() => setFalhou(foto)} className={`${tamanho} rounded-full flex-shrink-0`} />;
    }
    return (
        <span role="img" aria-label={nome} className={`${tamanho} ${letra} rounded-full flex-shrink-0 inline-flex items-center justify-center font-bold leading-none select-none`} style={{ backgroundColor: '#6366f1', color: '#fff' }}>
            {iniciais(nome)}
        </span>
    );
};

export default FotoDaConta;
