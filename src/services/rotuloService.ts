// Nomes legíveis (com acento) dos valores guardados nos freelas.

const CATEGORIA_LABEL: Record<string, string> = {
    som: 'Som',
    iluminacao: 'Iluminação',
    video: 'Vídeo',
    producao: 'Produção',
    performance: 'Performance',
    bombeiro_civil: 'Bombeiro Civil',
    seguranca_patrimonial: 'Segurança Patrimonial',
    fotografia: 'Fotografia',
    videomaker: 'Videomaker',
    edicao_audiovisual: 'Edição Audiovisual',
    mixagem_masterizacao: 'Mixagem / Masterização',
    garcom: 'Garçom',
    outro: 'Outro',
};

const TIPO_SERVICO_LABEL: Record<string, string> = {
    show: 'Show',
    evento_corporativo: 'Evento Corporativo',
    festa_particular: 'Festa Particular',
    casa_de_show_eventos: 'Casa de Show / Eventos',
    teatro: 'Teatro',
    workshop: 'Workshop',
    studio: 'Estúdio',
    outro: 'Outro',
};

// Valor desconhecido (dado antigo ou importado): mostra o próprio texto, arrumado
const generico = (v: string) => v.replace(/_/g, ' ').replace(/(^|\s)\S/g, l => l.toUpperCase());

export const rotuloCategoria = (categoria?: string | null, customizada?: string | null): string => {
    if (categoria === 'outro' && customizada?.trim()) return customizada.trim();
    if (!categoria) return '';
    return CATEGORIA_LABEL[categoria] || generico(categoria);
};

export const rotuloTipoServico = (tipo?: string | null): string =>
    tipo ? (TIPO_SERVICO_LABEL[tipo] || generico(tipo)) : '';
