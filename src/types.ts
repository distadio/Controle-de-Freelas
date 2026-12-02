
export enum FreelaStatus {
    Pago = 'pago',
    Pendente = 'pendente',
    Atrasada = 'atrasada'
}

export enum TipoServico {
    Show = 'show',
    EventoCorporativo = 'evento_corporativo',
    FestaParticular = 'festa_particular',
    CasaDeShowEventos = 'casa_de_show_eventos',
    Teatro = 'teatro',
    Workshop = 'workshop',
    Studio = 'studio',
    Outro = 'outro'
}

export enum Categoria {
    Som = 'som',
    Iluminacao = 'iluminacao',
    Video = 'video',
    Producao = 'producao',
    Performance = 'performance',
    BombeiroCivil = 'bombeiro_civil',
    SegurancaPatrimonial = 'seguranca_patrimonial',
    Fotografia = 'fotografia',
    Videomaker = 'videomaker',
    EdicaoAudiovisual = 'edicao_audiovisual',
    MixagemMasterizacao = 'mixagem_masterizacao',
    Garcom = 'garcom',
    Outro = 'outro'
}

// Sub: outra pessoa que vai no meu lugar. O contratante continua me pagando
// o valor cheio; eu repasso ao sub o cachê integral ou parte dele.
export interface SubFreela {
    nome: string;
    contato?: string | null; // WhatsApp / telefone
    integral: boolean; // repassa o cachê inteiro do freela
    valor: number; // valor do repasse (igual ao do freela quando integral)
    pago: boolean; // já paguei o sub
    data_pagamento?: string | null; // YYYY-MM-DD
}

// Trabalho com prazo (edição, mixagem...): não tem horário de início/fim.
// Nesse caso data_evento é a data de entrega (deadline).
export interface EntregaFreela {
    hora?: string | null; // entregar até (HH:MM), opcional
    entregue: boolean;
    data_entregue?: string | null; // YYYY-MM-DD
}

// Gasto que eu tive para fazer o freela (transporte, alimentação, estacionamento...).
// Não muda o cachê nem o MEI: só entra na conta do lucro líquido.
export interface DespesaFreela {
    descricao: string;
    valor: number;
}

export interface Freela {
    id: string;
    descricao: string;
    valor: number;
    data_evento: string; // YYYY-MM-DD
    data_fim?: string | null; // YYYY-MM-DD — só em festival/cachê único (período de vários dias)
    horario_inicio?: string | null; // HH:MM
    horario_fim?: string | null; // HH:MM
    data_vencimento?: string | null; // YYYY-MM-DD
    tipo_servico: TipoServico | string;
    categoria: Categoria | string;
    categoria_customizada?: string | null;
    local?: string | null;
    contratante?: string | null;
    observacoes?: string | null;
    status: FreelaStatus | string;
    data_pagamento?: string | null; // YYYY-MM-DD
    valor_recebido?: number | null; // parte do cachê que já entrou (baixa parcial); o freela segue pendente até completar
    recebido_em?: string | null; // YYYY-MM-DD da última parte recebida
    declara_mei: boolean;
    google_calendar_event_id?: string | null;
    sub?: SubFreela | null; // sub no meu lugar: a data fica livre para outro freela
    entrega?: EntregaFreela | null; // prazo de entrega no lugar de horário
    job_id?: string | null; // trabalho combinado pelo app (convite aceito) que originou este freela
    despesas?: DespesaFreela[] | null; // gastos do freela; descontam só do lucro líquido
    created_at: string; // ISO String
    updated_at: string; // ISO String
    conflictWith?: string; // ID of the conflicting freela
}

// Bloqueio de agenda sem cachê (férias, doença, compromisso pessoal...).
// Festival/cachê único não é um Bloqueio: é um Freela com data_fim.
export type TipoBloqueio = 'ferias' | 'outros';

export interface Bloqueio {
    id: string;
    tipo: TipoBloqueio;
    data_inicio: string; // YYYY-MM-DD
    data_fim: string; // YYYY-MM-DD (igual a data_inicio quando é um dia só)
    motivo?: string | null;
    created_at: string;
}

// Compromisso sem cachê (curso, workshop... vindo do Mural do Freela). Aparece no calendário
// com marcação própria e NÃO entra em totais, MEI, relatórios nem invoices.
export interface Compromisso {
    id: string;
    titulo: string;
    data: string; // YYYY-MM-DD
    data_fim?: string | null; // YYYY-MM-DD
    hora?: string | null; // HH:MM
    local?: string | null;
    origem: 'mural';
    post_id?: string | null;
    google_calendar_event_id?: string | null; // preenchido ao sincronizar com o Google Agenda
    created_at: string;
}

export interface Backup {
    id: number;
    timestamp: string;
    data: Freela[];
    bloqueios?: Bloqueio[];
    invoices?: import('./services/invoiceService').InvoiceRegistro[];
    compromissos?: Compromisso[];
    perfil?: import('./services/perfilService').Perfil | null;
    extras?: import('./services/sincService').ExtrasBackup; // favoritos e fichas de contratantes
    count: number;
}

export interface BackupConfig {
    enabled: boolean;
    intervalHours: number;
    lastBackupTime: string | null;
    nextBackupTime: string | null;
}

export interface GapiAuthToken {
    access_token: string;
    expires_in: number;
    scope: string;
    token_type: string;
}

export interface GoogleUser {
    email: string;
    name: string;
    picture: string;
}

export interface CloudBackupInfo {
    id: string;
    modifiedTime: string;
}