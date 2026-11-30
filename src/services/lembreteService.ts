import { Freela, Compromisso, Bloqueio } from '../types';
import { addDays, compromissoCobre, findBloqueio, formatShortBR, freelaCobre, isMultiDay } from './bloqueioService';
import { entregaPendente, prazoEntrega } from './entregaService';

// Lembretes do app e a visão "Minha semana". Tudo é calculado no aparelho, a partir do que já foi
// lançado. Sem servidor não existe aviso com o app fechado: o lembrete aparece quando o app é
// aberto (e, se a pessoa permitir, também como notificação do sistema nesse momento).

export interface ConfigLembretes {
    freela: boolean; // freela de hoje e de amanhã
    vencimento: boolean; // pagamento que vence hoje ou amanhã
    entrega: boolean; // prazo de entrega chegando
    das: boolean; // DAS do MEI (vence dia 20)
    sistema: boolean; // também como notificação do sistema, quando o navegador permite
}

export const CHAVE_LEMBRETES = 'controle_freelas_lembretes';
export const LEMBRETES_PADRAO: ConfigLembretes = { freela: true, vencimento: true, entrega: true, das: true, sistema: false };

export type TipoLembrete = 'freela' | 'vencimento' | 'entrega' | 'das';

export interface Lembrete {
    id: string; // estável no dia: serve para não repetir o mesmo aviso
    tipo: TipoLembrete;
    icone: string;
    titulo: string;
    detalhe: string;
    freelaId?: string;
}

const brl = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);

const DIA_DAS = 20;
const DIAS_ANTES_DAS = 5;

// O DAS vence no dia 20; se cair no fim de semana, vai para o próximo dia útil
export const vencimentoDoDas = (hoje: string): string => {
    const base = `${hoje.slice(0, 8)}${DIA_DAS}`;
    const diaDaSemana = new Date(base + 'T00:00:00').getDay();
    return diaDaSemana === 6 ? addDays(base, 2) : diaDaSemana === 0 ? addDays(base, 1) : base;
};

export const lembretesDoDia = (freelas: Freela[], hoje: string, config: ConfigLembretes = LEMBRETES_PADRAO, agora: Date = new Date()): Lembrete[] => {
    const amanha = addDays(hoje, 1);
    const lista: Lembrete[] = [];

    if (config.freela) {
        freelas
            .filter(f => !f.sub && !f.entrega && (f.data_evento === hoje || f.data_evento === amanha))
            .sort((a, b) => a.data_evento.localeCompare(b.data_evento) || (a.horario_inicio || '').localeCompare(b.horario_inicio || ''))
            .forEach(f => {
                const quando = f.data_evento === hoje ? 'Hoje' : 'Amanhã';
                lista.push({
                    id: `freela:${f.id}:${f.data_evento === hoje ? 'hoje' : 'amanha'}`,
                    tipo: 'freela', icone: '🎧', freelaId: f.id,
                    titulo: `${quando}${f.horario_inicio ? ` às ${f.horario_inicio}` : ''}: ${f.descricao}`,
                    detalhe: [f.local, f.contratante].filter(Boolean).join(' • ') || (isMultiDay(f) ? 'Começa o período do festival' : 'Freela na agenda'),
                });
            });
    }

    if (config.vencimento) {
        freelas
            .filter(f => f.status !== 'pago' && (f.data_vencimento === hoje || f.data_vencimento === amanha))
            .sort((a, b) => (a.data_vencimento || '').localeCompare(b.data_vencimento || ''))
            .forEach(f => lista.push({
                id: `venc:${f.id}:${f.data_vencimento}`,
                tipo: 'vencimento', icone: '💰', freelaId: f.id,
                titulo: `Pagamento vence ${f.data_vencimento === hoje ? 'hoje' : 'amanhã'}: ${brl(f.valor)}`,
                detalhe: [f.descricao, f.contratante].filter(Boolean).join(' • '),
            }));
    }

    if (config.entrega) {
        freelas
            .filter(f => entregaPendente(f))
            .map(f => ({ f, prazo: prazoEntrega(f, agora) }))
            .filter(x => x.prazo.urgencia !== 'futura')
            .sort((a, b) => a.f.data_evento.localeCompare(b.f.data_evento))
            .forEach(({ f, prazo }) => lista.push({
                id: `entrega:${f.id}:${prazo.urgencia}:${hoje}`,
                tipo: 'entrega', icone: '📦', freelaId: f.id,
                titulo: `${f.descricao}: ${prazo.texto}`,
                detalhe: f.contratante || 'Prazo de entrega',
            }));
    }

    // DAS: só para quem declara freelas no MEI, nos dias que antecedem o vencimento
    if (config.das && freelas.some(f => f.declara_mei)) {
        const vence = vencimentoDoDas(hoje);
        if (hoje <= vence && hoje >= addDays(vence, -DIAS_ANTES_DAS)) {
            lista.push({
                id: `das:${vence}`,
                tipo: 'das', icone: '🧾',
                titulo: hoje === vence ? 'O DAS do MEI vence hoje' : `O DAS do MEI vence em ${formatShortBR(vence)}`,
                detalhe: 'Pague a guia do mês pelo app MEI ou pelo Portal do Empreendedor para manter o CNPJ em dia.',
            });
        }
    }
    return lista;
};

// Dos lembretes de hoje, quais ainda não foram mostrados (cada um aparece uma vez)
export const lembretesNovos = (lista: Lembrete[], jaAvisados: string[]): Lembrete[] => {
    const vistos = new Set(jaAvisados);
    return lista.filter(l => !vistos.has(l.id));
};

// ---- Minha semana

export interface DiaDaSemana {
    data: string;
    freelas: Freela[]; // em que eu vou (sem sub), por horário
    comSub: Freela[]; // um sub vai no meu lugar
    entregas: Freela[]; // prazo de entrega neste dia
    compromissos: Compromisso[];
    bloqueio: Bloqueio | null;
    vencimentos: Freela[]; // pagamentos que vencem neste dia e ainda não entraram
    livre: boolean;
}

export const diasDaSemana = (inicio: string, freelas: Freela[], bloqueios: Bloqueio[], compromissos: Compromisso[], quantos = 7): DiaDaSemana[] =>
    Array.from({ length: quantos }, (_, i) => {
        const data = addDays(inicio, i);
        const doDia = freelas.filter(f => !f.entrega && freelaCobre(f, data))
            .sort((a, b) => Number(isMultiDay(b)) - Number(isMultiDay(a)) || (a.horario_inicio || '').localeCompare(b.horario_inicio || ''));
        const dia = {
            data,
            freelas: doDia.filter(f => !f.sub),
            comSub: doDia.filter(f => f.sub),
            entregas: freelas.filter(f => f.entrega && f.data_evento === data),
            compromissos: compromissos.filter(c => compromissoCobre(c, data)),
            bloqueio: findBloqueio(bloqueios, data) || null,
            vencimentos: freelas.filter(f => f.status !== 'pago' && f.data_vencimento === data),
        };
        return { ...dia, livre: dia.freelas.length + dia.comSub.length + dia.entregas.length + dia.compromissos.length === 0 && !dia.bloqueio };
    });

// ---- Notificação do sistema (quando o navegador tem e a pessoa permitiu)

export const sistemaSuportaAvisos = (): boolean => typeof window !== 'undefined' && 'Notification' in window;
export const permissaoDeAvisos = (): NotificationPermission | 'indisponivel' =>
    (sistemaSuportaAvisos() ? Notification.permission : 'indisponivel');

export const pedirPermissaoDeAvisos = async (): Promise<boolean> => {
    if (!sistemaSuportaAvisos()) return false;
    try {
        return (await Notification.requestPermission()) === 'granted';
    } catch {
        return false;
    }
};

// Mostra pelo service worker quando existe (exigência do Android); senão, direto. Falha em silêncio.
export const avisarNoSistema = async (titulo: string, corpo: string): Promise<boolean> => {
    if (permissaoDeAvisos() !== 'granted') return false;
    const opcoes = { body: corpo, icon: `${import.meta.env.BASE_URL}icons/icon-192.png`, tag: 'controle-freelas-lembretes' };
    try {
        const registro = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
        if (registro) {
            await registro.showNotification(titulo, opcoes);
        } else {
            new Notification(titulo, opcoes);
        }
        return true;
    } catch {
        return false;
    }
};
