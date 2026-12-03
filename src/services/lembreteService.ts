import { Freela, Compromisso, Bloqueio } from '../types';
import { addDays, compromissoCobre, findBloqueio, formatShortBR, freelaCobre, isMultiDay } from './bloqueioService';
import { entregaPendente, prazoEntrega } from './entregaService';
import { brl } from './formatoService';
import { aReceberDe } from './recebimentoService';
import { ehNativo, permissaoNativaDeAvisos } from './nativoService';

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
                titulo: `Pagamento vence ${f.data_vencimento === hoje ? 'hoje' : 'amanhã'}: ${brl(aReceberDe(f))}`,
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

// Lembretes dos próximos dias, cada um com dia e hora para tocar. No app das lojas eles são
// agendados no aparelho e tocam com o app fechado: a véspera do freela às 18h, e de manhã (9h)
// o dia do freela, do vencimento, da entrega e do DAS.
export interface LembreteAgendavel { id: number; quando: Date; titulo: string; corpo: string }

const noHorario = (dia: string, hora: number): Date => new Date(`${dia}T${String(hora).padStart(2, '0')}:00:00`);
// Número estável para cada aviso (o aparelho identifica a notificação por um inteiro)
const numeroDe = (texto: string): number => {
    let h = 7;
    for (let i = 0; i < texto.length; i++) h = (h * 31 + texto.charCodeAt(i)) % 2000000000;
    return h + 1;
};

export const lembretesAgendaveis = (freelas: Freela[], agora: Date, config: ConfigLembretes = LEMBRETES_PADRAO, dias = 30, maximo = 48): LembreteAgendavel[] => {
    const hoje = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}-${String(agora.getDate()).padStart(2, '0')}`;
    const limite = addDays(hoje, dias);
    const lista: LembreteAgendavel[] = [];
    const por = (chave: string, quando: Date, titulo: string, corpo: string) => {
        if (quando.getTime() > agora.getTime()) lista.push({ id: numeroDe(chave), quando, titulo, corpo });
    };
    freelas.forEach(f => {
        const onde = [f.local, f.contratante].filter(Boolean).join(' • ');
        if (config.freela && !f.sub && !f.entrega && f.data_evento >= hoje && f.data_evento <= limite) {
            const hora = f.horario_inicio ? ` às ${f.horario_inicio}` : '';
            por(`vespera:${f.id}:${f.data_evento}`, noHorario(addDays(f.data_evento, -1), 18), `Amanhã${hora}: ${f.descricao}`, onde || 'Freela na agenda');
            por(`dia:${f.id}:${f.data_evento}`, noHorario(f.data_evento, 9), `Hoje${hora}: ${f.descricao}`, onde || 'Freela na agenda');
        }
        if (config.vencimento && f.status !== 'pago' && f.data_vencimento && f.data_vencimento >= hoje && f.data_vencimento <= limite) {
            por(`venc:${f.id}:${f.data_vencimento}`, noHorario(f.data_vencimento, 9), `Pagamento vence hoje: ${brl(aReceberDe(f))}`, [f.descricao, f.contratante].filter(Boolean).join(' • '));
        }
        if (config.entrega && entregaPendente(f) && f.data_evento >= hoje && f.data_evento <= limite) {
            const ate = f.entrega?.hora ? ` até ${f.entrega.hora}` : '';
            por(`entrega-vespera:${f.id}:${f.data_evento}`, noHorario(addDays(f.data_evento, -1), 9), `Entrega amanhã${ate}: ${f.descricao}`, f.contratante || 'Prazo de entrega');
            por(`entrega-dia:${f.id}:${f.data_evento}`, noHorario(f.data_evento, 9), `Entrega hoje${ate}: ${f.descricao}`, f.contratante || 'Prazo de entrega');
        }
    });
    if (config.das && freelas.some(f => f.declara_mei)) {
        // Este mês e o próximo
        [hoje, addDays(`${hoje.slice(0, 8)}28`, 7)].forEach(ref => {
            const vence = vencimentoDoDas(ref);
            por(`das-antes:${vence}`, noHorario(addDays(vence, -3), 9), `O DAS do MEI vence em ${formatShortBR(vence)}`, 'Pague a guia do mês para manter o CNPJ em dia.');
            por(`das-dia:${vence}`, noHorario(vence, 9), 'O DAS do MEI vence hoje', 'Pague a guia do mês para manter o CNPJ em dia.');
        });
    }
    return lista.sort((a, b) => a.quando.getTime() - b.quando.getTime()).slice(0, maximo);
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
    (ehNativo() ? 'default' : sistemaSuportaAvisos() ? Notification.permission : 'indisponivel'); // no app das lojas quem responde é o aparelho

export const pedirPermissaoDeAvisos = async (): Promise<boolean> => {
    if (ehNativo()) return permissaoNativaDeAvisos(true);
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
