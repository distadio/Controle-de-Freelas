import React from 'react';
import { rotuloCategoriaDrt, textoDrt } from '../services/perfilService';
import type { RegistroDrt } from '../services/contaService';

// Selo do registro profissional (DRT/SRTE) no perfil, na Rede e na lista de interessados
const SeloDrt: React.FC<{ drt?: RegistroDrt | null; completo?: boolean }> = ({ drt, completo = false }) => {
    const texto = textoDrt(drt);
    if (!texto) return null;
    const categoria = rotuloCategoriaDrt(drt?.categoria);
    return (
        <span
            data-dica="Registro profissional de artista, técnico em espetáculos de diversões ou radialista, emitido pela SRTE (antiga DRT). Informado pela própria pessoa."
            className="inline-flex items-center gap-1 text-[11px] font-bold bg-emerald-100 text-emerald-800 rounded-full px-2 py-0.5"
        >
            🪪 {texto}{completo && categoria ? ` · ${categoria}` : ''}
        </span>
    );
};

export default SeloDrt;
