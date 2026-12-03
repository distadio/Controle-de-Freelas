import React from 'react';

// Botões para o LinkedIn e o Instagram de uma pessoa (quando ela preencheu no perfil).
// Só abre endereços https dos próprios sites: o servidor já grava assim, e aqui conferimos de novo.
const seguro = (url: string | null | undefined, dominio: string): string | null =>
    (url && new RegExp(`^https://www\\.${dominio.replace('.', '\\.')}/`).test(url) ? url : null);

const LinksDoPerfil: React.FC<{ linkedin?: string | null; instagram?: string | null; nome?: string }> = ({ linkedin, instagram, nome }) => {
    const li = seguro(linkedin, 'linkedin.com');
    const ig = seguro(instagram, 'instagram.com');
    if (!li && !ig) return null;
    const quem = nome ? ` de ${nome.split(' ')[0]}` : '';
    return (
        <div className="flex gap-2">
            {li && (
                <a href={li} target="_blank" rel="noopener noreferrer" data-dica={`Abre o perfil profissional${quem} no LinkedIn, para você conhecer a experiência da pessoa.`} className="flex-1 text-center bg-[#0a66c2] hover:bg-[#084e96] text-white py-2 rounded-lg text-sm font-semibold">
                    LinkedIn
                </a>
            )}
            {ig && (
                <a href={ig} target="_blank" rel="noopener noreferrer" data-dica={`Abre o Instagram${quem}, para você ver os trabalhos da pessoa.`} className="flex-1 text-center text-white py-2 rounded-lg text-sm font-semibold" style={{ background: 'linear-gradient(45deg, #f09433, #dc2743 55%, #bc1888)' }}>
                    Instagram
                </a>
            )}
        </div>
    );
};

export default LinksDoPerfil;
