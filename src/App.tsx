// Main application component.
import React, { useState, useEffect, useCallback, useRef, useMemo, Suspense } from 'react';
import ReactDOM from 'react-dom';
import { Freela, Categoria, TipoServico, Bloqueio, Compromisso } from './types';
import { addDays, freelaCobre, findBloqueio, formatShortBR, compromissoCobre } from './services/bloqueioService';
import { useLocalStorage, EVENTO_ERRO_ARMAZENAMENTO } from './hooks/useLocalStorage';
import { entregasEmAlerta, prazoEntrega } from './services/entregaService';
import { hojeLocal, comStatusAtual } from './services/statusService';
import type { InvoiceRegistro, InvoiceOps } from './services/invoiceService';
import { useAuth } from './contexts/AuthContext';
import { uploadBackup, getCloudBackup, findOrCreateCalendar, sincronizarAgenda, falhaDaAgenda, MENSAGEM_FALHA_AGENDA, emailGoogleLembrado, deleteCalendarEvent, isAuthError } from './services/googleService';
import { Excluidos, ExtrasBackup, aoSubstituir, mesclarDados } from './services/sincService';
import { CHAVE_FAVORITOS, Favorito } from './services/favoritoService';
import { CHAVE_NOTAS_CONTRATANTES, NotasContratante } from './services/contratanteService';
import type { ClienteCobranca } from './services/invoiceService';
import { brl } from './services/formatoService';
import { ehNativo, ehIphone, agendarNoAparelho } from './services/nativoService';
import { aReceberDe, aoReabrir, aplicarBaixa, desfazerBaixa, quitarPorAntiguidade } from './services/recebimentoService';
import { desfazerRecebimentos, moverFreelas } from './services/invoiceRecebimentoService';
import SplashScreen from './components/SplashScreen';
import Header from './components/Header';
import Calendar from './components/Calendar';
import FreelaList from './components/FreelaList';
import Footer from './components/Footer';
import FAB from './components/FAB';
import FreelaFormModal from './components/modals/FreelaFormModal';
import FreelaDetailsModal from './components/modals/FreelaDetailsModal';
import BackupModal from './components/modals/BackupModal';
import ReportModal from './components/modals/ReportModal';
import MeiPopup from './components/modals/MeiPopup';
import MeiConfigModal from './components/modals/MeiConfigModal';
import Toast from './components/Toast';
import ConflictModal from './components/modals/ConflictModal';
import PrivacyPolicyModal from './components/modals/PrivacyPolicyModal';
import AboutModal from './components/modals/AboutModal';
import DayFreelasModal from './components/modals/DayFreelasModal';
import BloqueioInfoModal from './components/modals/BloqueioInfoModal';
import PerfilModal from './components/modals/PerfilModal';
import MuralModal from './components/modals/MuralModal';
import { carregarMural, lerMuralDoAparelho, postsDoMural, contarNovos, acompanharPosts, MuralCarregado, PostMural } from './services/muralService';
import type { Perfil } from './services/perfilService';
import type { PostDoDono } from './services/contaService';
import { useConta } from './contexts/ContaContext';
import { EVENTO_BLOQUEIO_MUDOU } from './services/contaService';
import { salvarPerfilNoServidor, avisarPostsVistos, ErroApi } from './services/contaService';
import PublicarModal from './components/modals/PublicarModal';
import MeusPostsModal from './components/modals/MeusPostsModal';
import RedeModal from './components/modals/RedeModal';
import AdminModal from './components/modals/AdminModal';
import { BaixaContratante, CHAVE_BAIXAS_CONTRATANTES } from './services/contratanteService';
import ContratantesModal from './components/modals/ContratantesModal';
import TrabalhosModal from './components/modals/TrabalhosModal';
import BaseModal from './components/modals/BaseModal';
import AvisoAppleModal from './components/modals/AvisoAppleModal';
import EntrarNaConta from './components/EntrarNaConta';
import EventosModal from './components/modals/EventosModal';
import CaixaModal from './components/modals/CaixaModal';
import { CustoFixo, GastoAvulso, CHAVE_CUSTOS_FIXOS, CHAVE_GASTOS_AVULSOS, CHAVE_META_CAIXA } from './services/caixaService';
import PerfilPublicoModal from './components/modals/PerfilPublicoModal';
import type { Trabalho } from './services/contaService';
import SemanaModal from './components/modals/SemanaModal';
import LembretesModal from './components/modals/LembretesModal';
import { CHAVE_LEMBRETES, LEMBRETES_PADRAO, ConfigLembretes, lembretesDoDia, lembretesNovos, lembretesAgendaveis, avisarNoSistema } from './services/lembreteService';

// Carregado sob demanda: o Dashboard puxa Recharts e a lib do Gemini,
// que são pesadas — assim o app abre mais rápido no celular.
const DashboardModal = React.lazy(() => import('./components/modals/DashboardModal'));

const modalRoot = document.getElementById('modal-root');

const todayString = hojeLocal;

const App: React.FC = () => {
    const [showSplash, setShowSplash] = useState(true);
    const [freelas, setFreelas] = useLocalStorage<Freela[]>('controle_freelas_data_v2', []);
    const [bloqueios, setBloqueios] = useLocalStorage<Bloqueio[]>('controle_freelas_bloqueios', []);
    const [invoices, setInvoices] = useLocalStorage<InvoiceRegistro[]>('controle_freelas_invoices', []);
    // Registro de exclusões: o que foi apagado aqui não volta ao juntar com o Google Drive
    const [excluidos, setExcluidos] = useLocalStorage<Excluidos>('controle_freelas_excluidos', {});
    const registrarTroca = useCallback((antes: { id: string }[], depois: { id: string }[]) => {
        setExcluidos(prev => aoSubstituir(prev, antes, depois));
    }, [setExcluidos]);
    // Favoritos e fichas de contratantes: as telas deles gravam direto; aqui entram no backup e na sincronização
    const [favoritos, setFavoritos] = useLocalStorage<Favorito[]>(CHAVE_FAVORITOS, []);
    const [notasContratantes, setNotasContratantes] = useLocalStorage<Record<string, NotasContratante>>(CHAVE_NOTAS_CONTRATANTES, {});
    const [clientesCobranca, setClientesCobranca] = useLocalStorage<Record<string, ClienteCobranca>>('controle_freelas_clientes_cobranca', {});
    // Meu caixa: custos fixos, gastos avulsos e a retirada mensal desejada
    const [custosFixos, setCustosFixos] = useLocalStorage<CustoFixo[]>(CHAVE_CUSTOS_FIXOS, []);
    const [gastosAvulsos, setGastosAvulsos] = useLocalStorage<GastoAvulso[]>(CHAVE_GASTOS_AVULSOS, []);
    const [metaCaixa, setMetaCaixa] = useLocalStorage<number>(CHAVE_META_CAIXA, 0);
    // Agenda do Google de cada conta: vai no backup para o outro aparelho usar a mesma, em vez de criar outra
    const [agendasGoogle, setAgendasGoogle] = useLocalStorage<Record<string, string>>('controle_freelas_agendas_google', {});
    // Baixas dadas direto no contratante (sem invoice): ficam guardadas para poderem ser desfeitas
    const [baixasContratantes, setBaixasContratantes] = useLocalStorage<BaixaContratante[]>(CHAVE_BAIXAS_CONTRATANTES, []);
    const extras = useMemo<ExtrasBackup>(
        () => ({ favoritos, contratantes: notasContratantes, clientes: clientesCobranca, custosFixos, gastosAvulsos, metaCaixa, agendasGoogle, baixasContratantes }),
        [favoritos, notasContratantes, clientesCobranca, custosFixos, gastosAvulsos, metaCaixa, agendasGoogle, baixasContratantes],
    );
    // Backup sem estes dados (versão antiga): fica o que já está no aparelho
    const aplicarExtras = useCallback((e?: ExtrasBackup) => {
        if (!e) return;
        if (e.favoritos) setFavoritos(e.favoritos);
        if (e.contratantes) setNotasContratantes(e.contratantes);
        if (e.clientes) setClientesCobranca(e.clientes);
        if (e.custosFixos) setCustosFixos(e.custosFixos);
        if (e.gastosAvulsos) setGastosAvulsos(e.gastosAvulsos);
        if (typeof e.metaCaixa === 'number') setMetaCaixa(e.metaCaixa);
        if (e.agendasGoogle) setAgendasGoogle(e.agendasGoogle);
        if (e.baixasContratantes) setBaixasContratantes(e.baixasContratantes);
    }, [setFavoritos, setNotasContratantes, setClientesCobranca, setCustosFixos, setGastosAvulsos, setMetaCaixa, setAgendasGoogle, setBaixasContratantes]);
    // Favorito apagado (no formulário do freela) entra no registro de exclusões, para não voltar do Drive
    const favoritosAntes = useRef(favoritos);
    useEffect(() => {
        if (favoritosAntes.current !== favoritos) {
            registrarTroca(favoritosAntes.current, favoritos);
            favoritosAntes.current = favoritos;
        }
    }, [favoritos, registrarTroca]);
    // O mesmo para custos e gastos apagados em Meu caixa
    const custosAntes = useRef(custosFixos);
    const gastosAntes = useRef(gastosAvulsos);
    const baixasAntes = useRef(baixasContratantes);
    useEffect(() => {
        if (baixasAntes.current !== baixasContratantes) { registrarTroca(baixasAntes.current, baixasContratantes); baixasAntes.current = baixasContratantes; }
    }, [baixasContratantes, registrarTroca]);
    useEffect(() => {
        if (custosAntes.current !== custosFixos) { registrarTroca(custosAntes.current, custosFixos); custosAntes.current = custosFixos; }
        if (gastosAntes.current !== gastosAvulsos) { registrarTroca(gastosAntes.current, gastosAvulsos); gastosAntes.current = gastosAvulsos; }
    }, [custosFixos, gastosAvulsos, registrarTroca]);

    // Restaurar ou importar um backup troca a lista inteira: o que sai entra no registro de exclusões
    // e o que volta deixa de constar como excluído.
    const trocarLista = <T extends { id: string }>(atual: T[], definir: React.Dispatch<React.SetStateAction<T[]>>): React.Dispatch<React.SetStateAction<T[]>> =>
        (valor) => {
            const novos = typeof valor === 'function' ? valor(atual) : valor;
            registrarTroca(atual, novos);
            definir(novos);
        };
    const [abaRelatorio, setAbaRelatorio] = useState<'relatorio' | 'invoices'>('relatorio');
    const [selectedBloqueio, setSelectedBloqueio] = useState<Bloqueio | null>(null);
    const [isCloudAutoBackupEnabled, setCloudAutoBackupEnabled] = useLocalStorage('controle_freelas_auto_cloud_backup', false);
    const [privacyPolicyAccepted, setPrivacyPolicyAccepted] = useLocalStorage('controle_freelas_privacy_policy_accepted', false);
    const [showPrivacyPolicy, setShowPrivacyPolicy] = useState(false);
    const [theme, setTheme] = useLocalStorage<'light' | 'dark'>('controle_freelas_theme', 'light');
    const [meiLimiteAnual, setMeiLimiteAnual] = useLocalStorage<number>('controle_freelas_mei_limite_anual', 81000);
    const [bannerDismissedOn, setBannerDismissedOn] = useLocalStorage<string>('controle_freelas_banner_dismissed', '');
    // Perfil (Freela/Parceiro e área de atuação): por enquanto só no aparelho
    const [perfil, setPerfil] = useLocalStorage<Perfil | null>('controle_freelas_perfil', null);
    const [perfilConviteVisto, setPerfilConviteVisto] = useLocalStorage('controle_freelas_perfil_convite', false);
    const [perfilPrimeiroAcesso, setPerfilPrimeiroAcesso] = useState(false);
    const [perfilVeioDoMural, setPerfilVeioDoMural] = useState(false);
    // Conta do Mural (opcional): publicar, interessados, rede de contatos
    const conta = useConta();
    const [telaVeioDoMural, setTelaVeioDoMural] = useState(false);
    const [postEmEdicao, setPostEmEdicao] = useState<PostDoDono | null>(null);
    const [buscaNaRede, setBuscaNaRede] = useState('');
    const [convidarContato, setConvidarContato] = useState<{ id: number; nome: string } | null>(null);
    const [perfilPublicoId, setPerfilPublicoId] = useState<number | null>(null); // página de perfil aberta por cima da tela atual
    const [trabalhosVeioDosEventos, setTrabalhosVeioDosEventos] = useState(false);
    const [interessadosVistos, setInteressadosVistos] = useLocalStorage<number>('controle_freelas_interessados_vistos', 0);
    // Compromissos sem cachê vindos do Mural (cursos, workshops): só marcam a agenda
    const [compromissos, setCompromissos] = useLocalStorage<Compromisso[]>('controle_freelas_compromissos', []);
    // Mural do Freela: começa pela cópia do aparelho e atualiza pela rede
    const [mural, setMural] = useState<MuralCarregado>(() => lerMuralDoAparelho());
    const [muralCarregando, setMuralCarregando] = useState(false);
    const [muralVistos, setMuralVistos] = useLocalStorage<string[]>('controle_freelas_mural_vistos', []);
    const [entregasDismissedOn, setEntregasDismissedOn] = useLocalStorage<string>('controle_freelas_entregas_dismissed', '');
    const [currentDate, setCurrentDate] = useState(new Date());
    const [activeModal, setActiveModal] = useState<string | null>(null);
    const [selectedDate, setSelectedDate] = useState<string | null>(null);
    const [selectedFreela, setSelectedFreela] = useState<Freela | null>(null);
    const [conflictState, setConflictState] = useState<{ conflicting: Freela; pending: Partial<Freela> } | null>(null);
    const [toast, setToast] = useState<{ message: string; type: 'success' | 'error'; duracao: number; acao?: { rotulo: string; onClick: () => void } } | null>(null);
    const [meiStatus, setMeiStatus] = useState<'ok' | 'warning' | 'danger'>('ok');
    const [meiInfo, setMeiInfo] = useState({ total: 0, limit: 6750, totalAno: 0, limiteAnual: 81000 });
    // Lembrado no aparelho: o aviso de cada mês aparece uma vez, não a cada abertura do app
    const [meiPopupShown, setMeiPopupShown] = useLocalStorage<Record<string, boolean>>('controle_freelas_mei_avisos', {});
    const { user, isLoggedIn, googleDisponivel, signIn, signOut } = useAuth();
    const [mostrarEntrar, setMostrarEntrar] = useState(false); // iPhone: escolher entre a Apple e o Google
    const [isSyncing, setIsSyncing] = useState(false);
    // Aviso, uma vez por aparelho, de que o login do Google fica lembrado aqui
    const [avisoLoginLembrado, setAvisoLoginLembrado] = useLocalStorage<boolean>('controle_freelas_aviso_login_lembrado', false);
    const [mostrarAvisoLogin, setMostrarAvisoLogin] = useState(false);
    useEffect(() => {
        if (isLoggedIn && !avisoLoginLembrado) {
            setAvisoLoginLembrado(true);
            setMostrarAvisoLogin(true);
        }
    }, [isLoggedIn, avisoLoginLembrado, setAvisoLoginLembrado]);
    const debounceTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const hasReconciledCloudRef = useRef(false);
    // Só depois de comparar local x nuvem o backup automático pode subir dados (senão sobrescreveria a nuvem)
    const [cloudReconciled, setCloudReconciled] = useState(false);
    const touchStartRef = useRef<{ x: number; y: number } | null>(null);

    useEffect(() => {
        document.documentElement.classList.toggle('dark', theme === 'dark');
    }, [theme]);

    // Resumo do dia: freelas de hoje + pagamentos atrasados (banner dispensável 1x/dia)
    const todayInfo = useMemo(() => {
        const today = todayString();
        const todayFreelas = freelas
            .filter(f => freelaCobre(f, today) && !f.entrega)
            .sort((a, b) => (a.horario_inicio || '').localeCompare(b.horario_inicio || ''));
        const overdue = freelas.filter(f => f.status === 'atrasada');
        const overdueTotal = overdue.reduce((s, f) => s + aReceberDe(f), 0);
        return { today, todayFreelas, overdueCount: overdue.length, overdueTotal };
    }, [freelas]);

    // Prazos de entrega vencidos ou para os próximos dias (some ao marcar como entregue)
    const entregasAlerta = useMemo(() => entregasEmAlerta(freelas), [freelas]);
    const showEntregasAlerta = entregasAlerta.length > 0 && entregasDismissedOn !== todayInfo.today;

    const recarregarMural = useCallback(async () => {
        setMuralCarregando(true);
        try {
            const novo = await carregarMural();
            // Sem rede e sem cópia: fica com o que já estava na tela
            setMural(prev => (novo.origem === 'vazio' && prev.posts.length > 0 ? prev : novo));
        } finally {
            setMuralCarregando(false);
        }
    }, []);

    // Contador do sino: posts da bolha do usuário que ele ainda não viu
    const muralNovos = useMemo(
        () => contarNovos(postsDoMural(mural.posts, perfil, todayInfo.today), muralVistos),
        [mural.posts, perfil, todayInfo.today, muralVistos],
    );

    const muralVistosRef = useRef(muralVistos);
    muralVistosRef.current = muralVistos;

    const marcarMuralVisto = useCallback((ids: string[]) => {
        // Posts de parceiros abertos pela primeira vez neste aparelho: soma no contador do autor
        const novosDoServidor = ids.filter(id => /^s[a-f0-9]{16}$/.test(id) && !muralVistosRef.current.includes(id));
        if (novosDoServidor.length > 0) avisarPostsVistos(novosDoServidor);
        setMuralVistos(prev => {
            const faltam = ids.filter(id => !prev.includes(id));
            return faltam.length === 0 ? prev : [...prev, ...faltam];
        });
    }, [setMuralVistos]);

    const abrirMural = () => {
        setActiveModal('mural');
        recarregarMural();
        conta.atualizar();
    };

    // Entrou ou saiu da conta: o mural muda (posts em que já registrei interesse)
    const contaId = conta.usuario?.id ?? null;
    useEffect(() => { recarregarMural(); }, [contaId, recarregarMural]);

    // Bloqueou ou desbloqueou alguém: o Mural e os avisos do sino mudam
    const atualizarConta = conta.atualizar;
    useEffect(() => {
        const aoMudar = () => { recarregarMural(); atualizarConta(); };
        window.addEventListener(EVENTO_BLOQUEIO_MUDOU, aoMudar);
        return () => window.removeEventListener(EVENTO_BLOQUEIO_MUDOU, aoMudar);
    }, [recarregarMural, atualizarConta]);

    // Perfil no aparelho x perfil na conta: vale o mais recente dos dois.
    // Sem perfil no servidor, sobe o do aparelho; sem perfil no aparelho, usa o do servidor.
    const perfilRef = useRef(perfil);
    perfilRef.current = perfil;
    useEffect(() => {
        if (!conta.usuario || !conta.carregada) return;
        const local = perfilRef.current;
        const remoto = conta.perfilDoServidor;
        const quando = (p: Perfil | null) => (p?.updated_at ? Date.parse(p.updated_at) || 0 : 0);
        if (remoto && (!local || quando(remoto) > quando(local))) {
            setPerfil(remoto);
        } else if (local && (!remoto || quando(local) > quando(remoto))) {
            salvarPerfilNoServidor(local).then(setPerfil).catch(() => { /* sem rede: tenta de novo na próxima abertura */ });
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [contaId, conta.carregada, conta.perfilDoServidor]);

    // Avisos da conta que somam no sino e aparecem nos botões do Mural
    const avisosMural = useMemo(() => ({
        interessados: Math.max(0, (conta.avisos?.interessados || 0) - interessadosVistos),
        pedidos: conta.avisos?.pedidos_contato || 0,
        admin: (conta.avisos?.pendentes || 0) + (conta.avisos?.denuncias || 0) + (conta.avisos?.pedidos_patrocinio || 0),
        trabalhos: conta.avisos?.trabalhos || 0,
    }), [conta.avisos, interessadosVistos]);
    const totalAvisos = avisosMural.interessados + avisosMural.pedidos + avisosMural.admin + avisosMural.trabalhos;

    // Abre uma tela da conta; ao fechar, volta para o Mural se veio de lá
    const abrirTelaConta = (tela: 'publicar' | 'meusPosts' | 'rede' | 'admin', doMural: boolean) => {
        setTelaVeioDoMural(doMural);
        setActiveModal(tela);
    };
    const fecharTelaConta = () => {
        setActiveModal(telaVeioDoMural ? 'mural' : null);
        setTelaVeioDoMural(false);
    };

    const abrirPublicar = (doMural: boolean) => {
        if (!conta.usuario) {
            abrirTelaConta('meusPosts', doMural); // a tela mostra o convite para entrar
            return;
        }
        if (!conta.usuario.admin && !perfil?.tipos.includes('parceiro')) {
            showToast('Para publicar, marque "Parceiro" no seu perfil e salve.', 'error', 5000);
            setPerfilVeioDoMural(doMural);
            setActiveModal('perfil');
            return;
        }
        abrirTelaConta('publicar', doMural);
    };

    const abrirMeusPosts = (doMural: boolean) => {
        setInteressadosVistos(conta.avisos?.interessados || 0);
        abrirTelaConta('meusPosts', doMural);
    };

    // Convite de trabalho aceito: entra na agenda como um freela, ligado ao trabalho
    const handleTrabalhoAceito = (t: Trabalho) => {
        if (freelas.some(f => f.job_id === t.id)) return;
        const agora = new Date().toISOString();
        setFreelas([...freelas, comStatusAtual({
            id: `freela_${Date.now()}`,
            descricao: t.titulo,
            valor: t.valor,
            data_evento: t.data,
            data_fim: t.data_fim && t.data_fim > t.data ? t.data_fim : null,
            horario_inicio: t.hora_inicio,
            horario_fim: t.hora_fim,
            data_vencimento: t.vencimento || t.data,
            tipo_servico: TipoServico.Outro,
            categoria: Categoria.Outro,
            local: t.local,
            contratante: t.outro.nome,
            observacoes: t.descricao || null,
            status: 'pendente',
            data_pagamento: null,
            declara_mei: false,
            google_calendar_event_id: null,
            job_id: t.id,
            created_at: agora,
            updated_at: agora,
        })]);
    };

    // O freela confirmou o recebimento: o freela da agenda ligado ao trabalho fica pago
    const handleTrabalhoRecebido = (t: Trabalho) => {
        const agora = new Date().toISOString();
        setFreelas(freelas.map(f => (f.job_id === t.id && f.status !== 'pago' ? { ...f, status: 'pago', data_pagamento: hojeLocal(), updated_at: agora } : f)));
    };

    const handleAdicionarAgenda = (post: PostMural) => {
        if (!post.data) return;
        setCompromissos(prev => (prev.some(c => c.post_id === post.id) ? prev : [...prev, {
            id: `comp_${Date.now()}`,
            titulo: post.titulo,
            data: post.data!,
            data_fim: post.data_fim || null,
            hora: post.hora || null,
            local: post.local || null,
            origem: 'mural',
            post_id: post.id,
            created_at: new Date().toISOString(),
        }]));
        showToast(`Adicionado à agenda em ${formatShortBR(post.data)}!`);
    };

    // Se o compromisso já tinha ido para o Google Agenda, tira de lá também (sem travar se falhar)
    const apagarEventoDoCompromisso = (c?: Compromisso) => {
        const calendarId = localStorage.getItem('freela_calendar_id');
        if (!c?.google_calendar_event_id || !isLoggedIn || !calendarId) return;
        deleteCalendarEvent(calendarId, c.google_calendar_event_id).catch(() => { /* já não existia ou sem rede */ });
    };

    const handleRemoverAgenda = (post: PostMural) => {
        apagarEventoDoCompromisso(compromissos.find(c => c.post_id === post.id));
        registrarTroca(compromissos, compromissos.filter(c => c.post_id !== post.id));
        setCompromissos(prev => prev.filter(c => c.post_id !== post.id));
        showToast('Removido da agenda.');
    };

    const handleRemoverCompromisso = (id: string) => {
        apagarEventoDoCompromisso(compromissos.find(c => c.id === id));
        registrarTroca(compromissos, compromissos.filter(c => c.id !== id));
        setCompromissos(prev => prev.filter(c => c.id !== id));
        showToast('Compromisso removido da agenda.');
    };

    const showTodayBanner = bannerDismissedOn !== todayInfo.today
        && (todayInfo.todayFreelas.length > 0 || todayInfo.overdueCount > 0);

    // Troca de mês por gesto de deslizar (swipe horizontal)
    const handleTouchStart = (e: React.TouchEvent) => {
        touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    };
    const handleTouchEnd = (e: React.TouchEvent) => {
        if (!touchStartRef.current) return;
        const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
        const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
        touchStartRef.current = null;
        if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) {
            setCurrentDate(d => new Date(d.getFullYear(), d.getMonth() + (dx < 0 ? 1 : -1), 1));
        }
    };

    const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const showToast = useCallback((message: string, type: 'success' | 'error' = 'success', duracao = 3000, acao?: { rotulo: string; onClick: () => void }) => {
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        setToast({ message, type, duracao, acao });
        toastTimerRef.current = setTimeout(() => setToast(null), duracao);
    }, []);

    // Post do Mural editado (data, horário, local): o compromisso na agenda acompanha e a pessoa é avisada
    const compromissosRef = useRef(compromissos);
    compromissosRef.current = compromissos;
    useEffect(() => {
        if (mural.origem !== 'rede') return;
        const r = acompanharPosts(compromissosRef.current, mural.posts);
        if (r.compromissos === compromissosRef.current) return;
        setCompromissos(r.compromissos);
        if (r.mudancas.length > 0) {
            const m = r.mudancas[0];
            showToast(`"${m.titulo}" mudou: era ${m.de}, agora é ${m.para}. Sua agenda foi atualizada.${r.mudancas.length > 1 ? ` (+${r.mudancas.length - 1} outro${r.mudancas.length > 2 ? 's' : ''})` : ''}`, 'success', 9000);
        }
    }, [mural, setCompromissos, showToast]);

    // Lembretes do dia (freela de amanhã, vencimentos, entregas, DAS): aparecem uma vez, ao abrir o app
    const [configLembretes, setConfigLembretes] = useLocalStorage<ConfigLembretes>(CHAVE_LEMBRETES, LEMBRETES_PADRAO);
    const [lembretesAvisados, setLembretesAvisados] = useLocalStorage<{ dia: string; ids: string[] }>('controle_freelas_lembretes_avisados', { dia: '', ids: [] });
    const lembretesHoje = useMemo(
        () => lembretesDoDia(freelas, todayInfo.today, { ...LEMBRETES_PADRAO, ...configLembretes }),
        [freelas, todayInfo.today, configLembretes],
    );
    useEffect(() => {
        if (showSplash || !privacyPolicyAccepted || activeModal) return;
        const jaAvisados = lembretesAvisados.dia === todayInfo.today ? lembretesAvisados.ids : [];
        const novos = lembretesNovos(lembretesHoje, jaAvisados);
        if (novos.length === 0) return;
        setLembretesAvisados({ dia: todayInfo.today, ids: [...jaAvisados, ...novos.map(l => l.id)] });
        const resto = novos.length > 1 ? ` (+${novos.length - 1} lembrete${novos.length > 2 ? 's' : ''})` : '';
        showToast(`${novos[0].icone} ${novos[0].titulo}${resto}`, 'success', 8000, { rotulo: 'Ver', onClick: () => setActiveModal('lembretes') });
        if (configLembretes.sistema) {
            if (!ehNativo()) avisarNoSistema(novos.length === 1 ? novos[0].titulo : `${novos.length} lembretes de hoje`, novos.map(l => l.titulo).slice(0, 4).join('\n'));
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [showSplash, privacyPolicyAccepted, activeModal, lembretesHoje]);

    // App das lojas: os lembretes dos próximos 30 dias ficam agendados no aparelho e tocam com o app fechado
    useEffect(() => {
        if (!ehNativo()) return;
        const config = { ...LEMBRETES_PADRAO, ...configLembretes };
        const t = setTimeout(() => { void agendarNoAparelho(config.sistema ? lembretesAgendaveis(freelas, new Date(), config) : []); }, 1500);
        return () => clearTimeout(t);
    }, [freelas, configLembretes]);

    // O aparelho recusou gravar (armazenamento cheio/bloqueado): avisa, senão a alteração some ao fechar o app
    useEffect(() => {
        const aoFalhar = (e: Event) => showToast(
            (e as CustomEvent).detail?.noCofre
                ? 'O armazenamento principal do app está cheio. Sua alteração foi guardada na cópia de segurança do aparelho, mas libere espaço: em Backup, exporte seus dados e apague backups locais antigos.'
                : 'Não foi possível salvar no aparelho: o armazenamento do app está cheio. Exporte seus dados em Backup e apague backups locais antigos.',
            'error',
            9000,
        );
        window.addEventListener(EVENTO_ERRO_ARMAZENAMENTO, aoFalhar);
        return () => window.removeEventListener(EVENTO_ERRO_ARMAZENAMENTO, aoFalhar);
    }, [showToast]);

    // Pendente x atrasado acompanha o vencimento. Roda sempre que a lista muda
    // (salvar, restaurar backup, dados vindos da nuvem) e converge: na 2ª passada nada muda.
    const updateFreelasStatus = useCallback(() => {
        const hoje = hojeLocal();
        const updatedFreelas = freelas.map(f => comStatusAtual(f, hoje));
        if (updatedFreelas.some((f, i) => f !== freelas[i])) {
            setFreelas(updatedFreelas);
        }
    }, [freelas, setFreelas]);

    useEffect(() => {
        updateFreelasStatus();
    }, [updateFreelasStatus, currentDate]);

    // App que ficou aberto de um dia para o outro: confere de novo ao voltar para a tela
    const updateStatusRef = useRef(updateFreelasStatus);
    updateStatusRef.current = updateFreelasStatus;
    useEffect(() => {
        const aoVoltar = () => { if (document.visibilityState === 'visible') updateStatusRef.current(); };
        document.addEventListener('visibilitychange', aoVoltar);
        return () => document.removeEventListener('visibilitychange', aoVoltar);
    }, []);
    
    // Auto Cloud Backup with Debounce
    useEffect(() => {
        if (isLoggedIn && isCloudAutoBackupEnabled && cloudReconciled) {
             if (debounceTimeoutRef.current) {
                clearTimeout(debounceTimeoutRef.current);
            }
            debounceTimeoutRef.current = setTimeout(async () => {
                console.log("Auto-saving to cloud...");
                try {
                    await uploadBackup(freelas, bloqueios, invoices, { compromissos, perfil, excluidos, extras });
                } catch (error) {
                    console.error("Auto cloud backup failed:", error);
                    showToast(isAuthError(error)
                        ? 'A conexão com o Google expirou. Entre de novo (ícone de perfil) para continuar o backup automático.'
                        : 'Falha no backup automático. Suas alterações continuam salvas no aparelho.', 'error', 6000);
                }
            }, 2000); // 2-second debounce
        }
        return () => {
            if (debounceTimeoutRef.current) {
                clearTimeout(debounceTimeoutRef.current);
            }
        };
    }, [freelas, bloqueios, invoices, compromissos, perfil, excluidos, extras, isLoggedIn, isCloudAutoBackupEnabled, cloudReconciled, showToast]);

    // Ao conectar ao Google, JUNTA o aparelho com o que está no Drive (sincService): vale a versão
    // mais recente de cada freela, o que foi lançado só de um lado passa para o outro, e o que foi
    // apagado não volta. O resultado é gravado dos dois lados.
    useEffect(() => {
        if (!isLoggedIn) {
            hasReconciledCloudRef.current = false;
            setCloudReconciled(false);
            return;
        }
        if (hasReconciledCloudRef.current) return;
        hasReconciledCloudRef.current = true;

        (async () => {
            try {
                const cloudBackup = await getCloudBackup();

                if (!cloudBackup) {
                    if (freelas.length > 0 || bloqueios.length > 0) {
                        await uploadBackup(freelas, bloqueios, invoices, { compromissos, perfil, excluidos, extras });
                        showToast('Backup inicial salvo no Google Drive.', 'success');
                    }
                    setCloudReconciled(true);
                    return;
                }

                const r = mesclarDados(
                    { freelas, bloqueios, invoices, compromissos, perfil, excluidos, extras },
                    {
                        freelas: cloudBackup.data,
                        bloqueios: cloudBackup.bloqueios || [],
                        invoices: cloudBackup.invoices || [],
                        compromissos: cloudBackup.compromissos || [],
                        perfil: cloudBackup.perfil || null,
                        excluidos: cloudBackup.excluidos || {},
                        extras: cloudBackup.extras,
                    },
                );
                setExcluidos(r.dados.excluidos);
                if (r.mudouNoAparelho) {
                    setFreelas(r.dados.freelas);
                    setBloqueios(r.dados.bloqueios);
                    setInvoices(r.dados.invoices);
                    setCompromissos(r.dados.compromissos);
                    if (r.dados.perfil) setPerfil(r.dados.perfil);
                    aplicarExtras(r.dados.extras);
                }
                if (r.mudouNaNuvem) {
                    await uploadBackup(r.dados.freelas, r.dados.bloqueios, r.dados.invoices,
                        { compromissos: r.dados.compromissos, perfil: r.dados.perfil, excluidos: r.dados.excluidos, extras: r.dados.extras });
                }
                if (r.mudouNoAparelho) {
                    const partes = [
                        r.recebidos > 0 ? `${r.recebidos} freela${r.recebidos > 1 ? 's' : ''} atualizado${r.recebidos > 1 ? 's' : ''} pelo Google Drive` : '',
                        r.removidos > 0 ? `${r.removidos} excluído${r.removidos > 1 ? 's' : ''} em outro aparelho` : '',
                    ].filter(Boolean);
                    showToast(partes.length > 0 ? `Sincronizado: ${partes.join(' e ')}.` : 'Dados sincronizados com o Google Drive.', 'success', 5000);
                } else if (r.mudouNaNuvem) {
                    showToast('Suas alterações foram salvas no Google Drive.', 'success');
                }
                setCloudReconciled(true);
            } catch (error) {
                // Não deu para ler a nuvem: nada é enviado nesta sessão, para não apagar o que está lá
                console.error('Cloud reconciliation failed:', error);
                hasReconciledCloudRef.current = false;
                showToast('Não foi possível comparar com o Google Drive. O backup automático fica pausado até você entrar de novo; nada foi alterado.', 'error', 7000);
            }
        })();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isLoggedIn]);

    const handleSaveFreela = (freela: Freela) => {
        // Com sub eu não estou no evento: desfaz a marcação de conflito de horário dos dois lados
        const salvo = comStatusAtual(aoReabrir(freelas.find(f => f.id === freela.id), freela.sub && freela.conflictWith ? { ...freela, conflictWith: undefined } : freela));
        const liberarConflito = (lista: Freela[]) => freela.sub
            ? lista.map(f => (f.conflictWith === freela.id ? { ...f, conflictWith: undefined } : f))
            : lista;
        const index = freelas.findIndex(f => f.id === freela.id);
        if (index > -1) {
            setFreelas(liberarConflito(freelas.map(f => (f.id === freela.id ? salvo : f))));
            showToast('Freela atualizado com sucesso!');
        } else {
            setFreelas([...freelas, salvo]);
            showToast('Freela adicionado com sucesso!');
        }
        setActiveModal(null);
    };

    // Salva várias ocorrências de uma vez (recorrência semanal do formulário)
    const handleSaveMany = (novos: Freela[], datasPuladas: string[]) => {
        setFreelas([...freelas, ...novos.map(f => comStatusAtual(f))]);
        showToast(datasPuladas.length > 0
            ? `${novos.length} freelas adicionados. Pulados por bloqueio: ${datasPuladas.map(formatShortBR).join(', ')}`
            : `${novos.length} freelas adicionados!`);
        setActiveModal(null);
    };

    // ---- Bloqueio de agenda ----
    const handleSaveBloqueio = (bloqueio: Bloqueio) => {
        setBloqueios([...bloqueios, bloqueio]);
        const dias = bloqueio.data_inicio === bloqueio.data_fim ? 'Data bloqueada' : 'Período bloqueado';
        showToast(`${dias}!`);
        setActiveModal(null);
    };

    // Desbloqueia um único dia: encurta ou divide o período em dois
    const handleDesbloquearDia = (bloqueio: Bloqueio, date: string) => {
        const partes: Bloqueio[] = [];
        if (bloqueio.data_inicio < date) {
            partes.push({ ...bloqueio, data_fim: addDays(date, -1) });
        }
        if (date < bloqueio.data_fim) {
            partes.push({ ...bloqueio, id: `bloqueio_${Date.now()}`, data_inicio: addDays(date, 1) });
        }
        const novos = [...bloqueios.filter(b => b.id !== bloqueio.id), ...partes];
        registrarTroca(bloqueios, novos);
        setBloqueios(novos);
        showToast(`${formatShortBR(date)} desbloqueado!`);
        setActiveModal(null);
    };

    const handleDesbloquearTudo = (bloqueio: Bloqueio) => {
        registrarTroca(bloqueios, bloqueios.filter(b => b.id !== bloqueio.id));
        setBloqueios(bloqueios.filter(b => b.id !== bloqueio.id));
        showToast('Desbloqueado!');
        setActiveModal(null);
    };

    // Atualização pontual (ex: data de pagamento) sem fechar o modal de detalhes
    const handleUpdateFreela = (alterado: Freela) => {
        const updated = comStatusAtual(alterado);
        setFreelas(freelas.map(f => (f.id === updated.id ? updated : f)));
        setSelectedFreela(updated);
        showToast('Freela atualizado!');
    };

    // Duplicar: abre o formulário pré-preenchido como um NOVO freela
    const handleDuplicateFreela = (freela: Freela) => {
        setSelectedFreela({
            ...freela,
            id: '',
            status: 'pendente',
            data_pagamento: null,
            google_calendar_event_id: null,
            conflictWith: undefined,
            sub: freela.sub ? { ...freela.sub, pago: false, data_pagamento: null } : null,
            entrega: freela.entrega ? { ...freela.entrega, entregue: false, data_entregue: null } : null,
        });
        setSelectedDate(null);
        setActiveModal('freelaForm');
    };

    const handleConflict = (conflicting: Freela, pending: Partial<Freela>) => {
        setConflictState({ conflicting, pending });
    };

    const handleConfirmConflict = () => {
        if (!conflictState) return;
    
        const { conflicting, pending } = conflictState;
        const now = new Date().toISOString();
    
        const newFreela: Freela = comStatusAtual({
            id: `freela_${Date.now()}`,
            descricao: pending.descricao || '',
            valor: pending.valor || 0,
            data_evento: pending.data_evento || '',
            horario_inicio: pending.horario_inicio,
            horario_fim: pending.horario_fim,
            data_vencimento: pending.data_vencimento,
            tipo_servico: pending.tipo_servico || TipoServico.Outro,
            categoria: pending.categoria || Categoria.Outro,
            categoria_customizada: pending.categoria === 'outro' ? pending.categoria_customizada : null,
            local: pending.local,
            contratante: pending.contratante,
            observacoes: pending.observacoes,
            status: 'pendente',
            data_pagamento: null,
            declara_mei: pending.declara_mei || false,
            google_calendar_event_id: null,
            created_at: now,
            updated_at: now,
            conflictWith: conflicting.id,
        });
    
        const updatedFreelas = freelas.map(f =>
            f.id === conflicting.id
                ? { ...f, conflictWith: newFreela.id, updated_at: now }
                : f
        );
    
        setFreelas([...updatedFreelas, newFreela]);
        showToast('Freela adicionado com conflito!');
        
        setConflictState(null);
        setActiveModal(null);
    };

    const handleDeleteFreela = useCallback(async (id: string) => {
        const freelaToDelete = freelas.find(f => f.id === id);
        
        if (isLoggedIn && freelaToDelete?.google_calendar_event_id) {
            try {
                const calendarId = localStorage.getItem('freela_calendar_id');
                if (calendarId) {
                    await deleteCalendarEvent(calendarId, freelaToDelete.google_calendar_event_id);
                    showToast('Evento removido da agenda.', 'success');
                }
            } catch (error) {
                console.error('Failed to delete calendar event:', error);
                showToast('Falha ao remover evento da Agenda.', 'error');
            }
        }

        // Unlink any freela that was conflicting with the one being deleted
        const updatedFreelas = freelas.map(f => 
            f.conflictWith === id ? { ...f, conflictWith: undefined } : f
        ).filter(f => f.id !== id);


        registrarTroca(freelas, updatedFreelas);
        setFreelas(updatedFreelas);
        // Excluir tem "Desfazer" por alguns segundos (o evento do Google Agenda, se havia, é recriado na próxima sincronização)
        showToast('Freela excluído.', 'success', 7000, freelaToDelete ? {
            rotulo: 'Desfazer',
            onClick: () => {
                registrarTroca([], [freelaToDelete]);
                setFreelas(prev => (prev.some(f => f.id === freelaToDelete.id)
                    ? prev
                    : [...prev, { ...freelaToDelete, google_calendar_event_id: null, conflictWith: undefined }]));
                showToast('Freela restaurado!');
            },
        } : undefined);
        setActiveModal(null);
    }, [freelas, setFreelas, showToast, isLoggedIn, registrarTroca]);


    // ---- Invoices emitidas ----
    // Toda mudança marca a hora: é ela que decide qual cópia vale ao juntar com o Google Drive
    const mudarInvoice = (id: string, mudanca: (i: InvoiceRegistro) => Partial<InvoiceRegistro>) =>
        setInvoices(invoices.map(i => (i.id === id ? { ...i, ...mudanca(i), updated_at: new Date().toISOString() } : i)));
    // Cancelar ou excluir: o que entrou por esta invoice deixa de contar e os freelas voltam a ficar em aberto
    const devolverRecebimentos = (inv: InvoiceRegistro) => {
        const depois = desfazerRecebimentos(inv, freelas);
        if (depois !== freelas) setFreelas(depois.map(f => comStatusAtual(f)));
    };
    // Baixa direto no contratante: o valor quita os freelas em aberto do mais antigo para o mais novo
    const darBaixaContratante = (chave: string, nome: string, ids: string[], valor: number, data: string, mes: string | null) => {
        const r = aplicarBaixa(freelas, ids, valor, data, new Date().toISOString(), quitarPorAntiguidade);
        if (r.aplicado <= 0) {
            showToast('Não há valor em aberto para dar baixa.', 'error');
            return;
        }
        setFreelas(r.freelas);
        const id = `bxc_${Date.now()}`;
        setBaixasContratantes(l => [...l, { id, chave, nome, data, valor: r.aplicado, mes, por_freela: r.porFreela, quitados: r.quitados, updated_at: new Date().toISOString() }]);
        const parciais = Object.keys(r.porFreela).length - r.quitados.length;
        showToast(`Baixa de ${brl(r.aplicado)} em ${nome}: ${r.quitados.length} freela${r.quitados.length !== 1 ? 's' : ''} quitado${r.quitados.length !== 1 ? 's' : ''}${parciais > 0 ? ' e 1 com parte recebida' : ''}.`, 'success', 6000);
    };
    const desfazerBaixaContratante = (id: string) => {
        const baixa = baixasContratantes.find(b => b.id === id);
        if (!baixa) return;
        setFreelas(desfazerBaixa(freelas, baixa.por_freela, baixa.quitados).map(f => comStatusAtual(f)));
        setBaixasContratantes(l => l.filter(b => b.id !== id));
        showToast(`Baixa de ${brl(baixa.valor)} desfeita.`);
    };

    const invoiceOps: InvoiceOps = {
        lista: invoices,
        registrar: (inv, tirarDas = {}) => setInvoices(prev => {
            let lista = [inv, ...prev];
            // Cada freela fica em uma invoice só: sai das outras e leva o que já tinha entrado por ele
            const porInvoice: Record<string, string[]> = {};
            Object.entries(tirarDas).forEach(([freelaId, ids]) => ids.forEach(id => { porInvoice[id] = [...(porInvoice[id] || []), freelaId]; }));
            Object.entries(porInvoice).forEach(([deId, ids]) => { lista = moverFreelas(lista, ids, deId, inv.id); });
            return lista;
        }),
        moverFreelas: (ids, deId, paraId) => {
            const depois = moverFreelas(invoices, ids, deId, paraId);
            setInvoices(depois);
            const de = depois.find(i => i.id === deId);
            const para = depois.find(i => i.id === paraId);
            if (de && para) showToast(de.cancelada
                ? `A invoice ${de.numero} ficou sem serviços e foi cancelada.`
                : `Pronto: ${ids.length === 1 ? 'o freela está' : 'os freelas estão'} só na invoice ${para.numero}. A ${de.numero} agora é de ${brl(de.total)}.`, 'success', 5000);
        },
        // Baixa da invoice: todos os freelas dela passam a pagos na data informada
        pagar: (id, data) => {
            const inv = invoices.find(i => i.id === id);
            if (!inv) return;
            const ids = new Set(inv.itens.map(f => f.id));
            const alterados: string[] = [];
            const now = new Date().toISOString();
            setFreelas(freelas.map(f => {
                if (!ids.has(f.id) || f.status === 'pago') return f;
                alterados.push(f.id);
                return { ...f, status: 'pago', data_pagamento: data, updated_at: now };
            }));
            mudarInvoice(id, () => ({ paga_em: data, pagos_pela_invoice: alterados }));
            showToast(`Invoice ${inv.numero} paga! ${alterados.length} freela${alterados.length !== 1 ? 's' : ''} marcado${alterados.length !== 1 ? 's' : ''} como pago${alterados.length !== 1 ? 's' : ''}.`);
        },
        // Baixa parcial: o valor é dividido entre os freelas em aberto da invoice, na proporção do que falta em cada um
        pagarParte: (id, valor, data) => {
            const inv = invoices.find(i => i.id === id);
            if (!inv) return;
            const r = aplicarBaixa(freelas, inv.itens.map(f => f.id), valor, data);
            if (r.aplicado <= 0) {
                showToast('Não há valor em aberto nesta invoice.', 'error');
                return;
            }
            setFreelas(r.freelas);
            const baixa = { id: `baixa_${Date.now()}`, data, valor: r.aplicado, por_freela: r.porFreela, quitados: r.quitados };
            const falta = r.freelas.filter(f => inv.itens.some(i => i.id === f.id)).reduce((s, f) => s + aReceberDe(f), 0);
            mudarInvoice(id, i => ({ baixas: [...(i.baixas || []), baixa] }));
            showToast(falta > 0.004
                ? `Baixa de ${brl(r.aplicado)} na invoice ${inv.numero}. Ainda falta ${brl(falta)}.`
                : `Invoice ${inv.numero} quitada com esta baixa de ${brl(r.aplicado)}!`, 'success', 5000);
        },
        desfazerBaixa: (id, baixaId) => {
            const inv = invoices.find(i => i.id === id);
            const baixa = inv?.baixas?.find(b => b.id === baixaId);
            if (!inv || !baixa) return;
            setFreelas(desfazerBaixa(freelas, baixa.por_freela, baixa.quitados).map(f => comStatusAtual(f)));
            mudarInvoice(id, i => ({ baixas: (i.baixas || []).filter(b => b.id !== baixaId) }));
            showToast(`Baixa de ${brl(baixa.valor)} desfeita.`);
        },
        // Desfaz só o que a baixa alterou; o status volta a pendente ou atrasado pelo vencimento
        desfazerPagamento: (id) => {
            const inv = invoices.find(i => i.id === id);
            if (!inv) return;
            devolverRecebimentos({ ...inv, baixas: [] });
            mudarInvoice(id, () => ({ paga_em: null, pagos_pela_invoice: [] }));
            showToast(`Pagamento da invoice ${inv.numero} desfeito.`);
        },
        cancelar: (id) => {
            const inv = invoices.find(i => i.id === id);
            if (!inv) return;
            devolverRecebimentos(inv);
            mudarInvoice(id, () => ({ cancelada: true, paga_em: null, pagos_pela_invoice: [], baixas: [] }));
            showToast('Invoice cancelada.');
        },
        excluir: (id) => {
            // Invoices canceladas antes desta correção ainda guardam as baixas: sai tudo junto
            const inv = invoices.find(i => i.id === id);
            if (inv) devolverRecebimentos(inv);
            registrarTroca(invoices, invoices.filter(i => i.id !== id));
            setInvoices(invoices.filter(i => i.id !== id));
            showToast('Invoice excluída.');
        },
    };

    const handleTogglePayment = (freela: Freela) => {
        const newStatus = freela.status === 'pago' ? 'pendente' : 'pago';
        const updatedFreela = {
            ...freela,
            status: newStatus,
            data_pagamento: newStatus === 'pago' ? hojeLocal() : null,
            // Voltando a pendente um freela que estava quitado: não sobra "parte recebida"
            ...(newStatus === 'pendente' && (freela.valor_recebido || 0) >= freela.valor ? { valor_recebido: null, recebido_em: null } : {}),
        };
        handleSaveFreela(updatedFreela);
        setActiveModal(null);
    };
    
    const handleSyncGoogleCalendar = useCallback(async () => {
        if (isSyncing) return;

        if (!isLoggedIn && conta.usuario?.apple) {
            conta.setAvisoApple(true); // entrou pela Apple: explica que a agenda é do Google, com o botão para conectar
            return;
        }
        if (!isLoggedIn) {
            showToast('Faça login com Google para sincronizar.', 'error');
            signIn();
            return;
        }

        setIsSyncing(true);
        showToast('Sincronizando com Google Agenda...', 'success');
        try {
            const emailGoogle = user?.email || emailGoogleLembrado() || '';
            const calendarId = await findOrCreateCalendar(agendasGoogle[emailGoogle]);
            if (agendasGoogle[emailGoogle] !== calendarId) setAgendasGoogle({ ...agendasGoogle, [emailGoogle]: calendarId });

            // Compromissos do Mural (cursos, workshops) também vão para a agenda do Google
            const r = await sincronizarAgenda(calendarId, freelas, compromissos);
            const agora = new Date().toISOString();
            if (Object.keys(r.freelas).length > 0) {
                setFreelas(prev => prev.map(f => (r.freelas[f.id] ? { ...f, google_calendar_event_id: r.freelas[f.id], updated_at: agora } : f)));
            }
            if (Object.keys(r.compromissos).length > 0) {
                setCompromissos(prev => prev.map(c => (r.compromissos[c.id] ? { ...c, google_calendar_event_id: r.compromissos[c.id] } : c)));
            }
            if (!r.motivo) {
                showToast('Sincronização com a Agenda concluída!', 'success');
            } else if (r.motivo === 'outra') {
                showToast(`${r.enviados} enviado${r.enviados !== 1 ? 's' : ''}. O Google recusou: ${r.falharam.slice(0, 3).join(', ')}${r.falharam.length > 3 ? '…' : ''}. Confira a data e o horário.`, 'error', 8000);
            } else {
                showToast(`${MENSAGEM_FALHA_AGENDA[r.motivo]}${r.enviados > 0 ? ` (${r.enviados} já ${r.enviados !== 1 ? 'foram' : 'foi'})` : ''}`, 'error', 8000);
            }
        } catch (error) {
            console.error('Google Calendar sync failed:', error);
            showToast(MENSAGEM_FALHA_AGENDA[falhaDaAgenda(error)], 'error', 8000);
        } finally {
            setIsSyncing(false);
        }
    }, [isLoggedIn, signIn, showToast, freelas, setFreelas, isSyncing, compromissos, setCompromissos, user, agendasGoogle, setAgendasGoogle, conta]);

    useEffect(() => {
        if (activeModal === 'syncGoogle') {
            setActiveModal(null); // Close the "modal" immediately and trigger the action
            handleSyncGoogleCalendar();
        }
    }, [activeModal, handleSyncGoogleCalendar]);

    useEffect(() => {
        if (!showSplash && !privacyPolicyAccepted) {
            setShowPrivacyPolicy(true);
        }
    }, [showSplash, privacyPolicyAccepted]);

    // Convite para criar o perfil: uma única vez, depois da abertura e do aceite da política
    useEffect(() => {
        if (showSplash || !privacyPolicyAccepted || showPrivacyPolicy) return;
        if (perfil || perfilConviteVisto || activeModal) return;
        setPerfilConviteVisto(true);
        setPerfilPrimeiroAcesso(true);
        setActiveModal('perfil');
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [showSplash, privacyPolicyAccepted, showPrivacyPolicy]);

    const handleAcceptPrivacyPolicy = () => {
        setPrivacyPolicyAccepted(true);
        setShowPrivacyPolicy(false);
    };

    if (showSplash) {
        return <SplashScreen onStart={() => setShowSplash(false)} />;
    }

    // iPhone: quem entrou pela Apple e não conectou o Google aparece no topo com a conta do app
    const contaApple = ehIphone() && !isLoggedIn && conta.usuario?.apple ? conta.usuario : null;

    const modals = (
      <>
        {activeModal === 'freelaForm' && (
            <FreelaFormModal
                isOpen={true}
                onClose={() => setActiveModal(null)}
                onSave={handleSaveFreela}
                onSaveMany={handleSaveMany}
                onSaveBloqueio={handleSaveBloqueio}
                onConflict={handleConflict}
                allFreelas={freelas}
                bloqueios={bloqueios}
                freelaToEdit={selectedFreela}
                selectedDate={selectedDate}
            />
        )}

        {activeModal === 'bloqueioInfo' && selectedBloqueio && selectedDate && (
            <BloqueioInfoModal
                isOpen={true}
                onClose={() => setActiveModal(null)}
                bloqueio={selectedBloqueio}
                date={selectedDate}
                onDesbloquearDia={handleDesbloquearDia}
                onDesbloquearTudo={handleDesbloquearTudo}
            />
        )}

        {activeModal === 'dayFreelas' && selectedDate && (
            <DayFreelasModal
                isOpen={true}
                onClose={() => setActiveModal(null)}
                date={selectedDate}
                freelas={freelas.filter(f => freelaCobre(f, selectedDate))}
                compromissos={compromissos.filter(c => compromissoCobre(c, selectedDate))}
                onRemoverCompromisso={handleRemoverCompromisso}
                allFreelas={freelas}
                onNewFreela={() => {
                    setSelectedFreela(null);
                    setActiveModal('freelaForm');
                }}
                onFreelaClick={(freela) => {
                    setSelectedFreela(freela);
                    setActiveModal('freelaDetails');
                }}
            />
        )}

        {activeModal === 'freelaDetails' && selectedFreela && (
            <FreelaDetailsModal
                isOpen={true}
                onClose={() => setActiveModal(null)}
                freela={selectedFreela}
                onEdit={(freela) => {
                    setSelectedFreela(freela);
                    setActiveModal('freelaForm');
                }}
                onDelete={handleDeleteFreela}
                onTogglePayment={handleTogglePayment}
                onDuplicate={handleDuplicateFreela}
                onUpdate={handleUpdateFreela}
            />
        )}
        
        {activeModal === 'backup' && (
            <BackupModal 
                isOpen={true}
                onClose={() => setActiveModal(null)}
                freelas={freelas}
                setFreelas={trocarLista(freelas, setFreelas)}
                bloqueios={bloqueios}
                setBloqueios={trocarLista(bloqueios, setBloqueios)}
                invoices={invoices}
                setInvoices={trocarLista(invoices, setInvoices)}
                compromissos={compromissos}
                setCompromissos={trocarLista(compromissos, setCompromissos)}
                excluidos={excluidos}
                extras={extras}
                onRestaurarExtras={aplicarExtras}
                perfil={perfil}
                setPerfil={setPerfil}
                showToast={showToast}
                isLoggedIn={isLoggedIn}
                user={user}
                onLoginClick={signIn}
                isAutoBackupEnabled={isCloudAutoBackupEnabled}
                onToggleAutoBackup={setCloudAutoBackupEnabled}
            />
        )}
        
        {activeModal === 'dashboard' && (
            <Suspense fallback={
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-white"></div>
                </div>
            }>
                <DashboardModal
                    isOpen={true}
                    onClose={() => setActiveModal(null)}
                    allFreelas={freelas}
                    bloqueios={bloqueios}
                    invoiceOps={invoiceOps}
                />
            </Suspense>
        )}

        {activeModal === 'meiConfig' && (
            <MeiConfigModal
                isOpen={true}
                onClose={() => setActiveModal(null)}
                limiteAnual={meiLimiteAnual}
                onSave={(novo) => {
                    setMeiLimiteAnual(novo);
                    showToast('Limite MEI atualizado!');
                    setActiveModal(null);
                }}
            />
        )}
        
        {activeModal === 'report' && (
             <ReportModal
                isOpen={true}
                onClose={() => setActiveModal(null)}
                freelas={freelas}
                currentDate={currentDate}
                invoiceOps={invoiceOps}
                abaInicial={abaRelatorio}
             />
        )}
        
        {conflictState && (
            <ConflictModal
                isOpen={true}
                onClose={() => setConflictState(null)}
                onConfirm={handleConfirmConflict}
                conflictingFreela={conflictState.conflicting}
            />
        )}

        {(meiStatus === 'warning' || meiStatus === 'danger') && (
            <MeiPopup 
                status={meiStatus} 
                meiInfo={meiInfo} 
                onClose={() => setMeiStatus('ok')} 
            />
        )}

        {toast && <Toast message={toast.message} type={toast.type} duracao={toast.duracao} acao={toast.acao} />}

        {mostrarAvisoLogin && (
            <BaseModal isOpen={true} onClose={() => setMostrarAvisoLogin(false)} title="Login lembrado" titleIcon="🔐" compacto applyPhoneAspectRatio={false}>
                <div className="p-5 space-y-3">
                    <p className="text-sm text-gray-800">Você entrou{user?.email ? <> como <strong>{user.email}</strong></> : ''}. <strong>Este aparelho vai lembrar do seu login</strong>: nas próximas visitas o app já abre conectado, sem pedir sua conta de novo.</p>
                    {ehIphone() ? <p className="text-xs text-gray-600">O login fica guardado só neste iPhone. Para sair, toque na sua foto no topo e em <strong>Sair</strong>.</p> : <ul className="text-xs text-gray-600 space-y-1">
                        <li>• De tempos em tempos o Google confirma o acesso: uma janelinha abre e fecha sozinha no seu primeiro toque.</li>
                        <li>• O login fica guardado só neste navegador. Se você limpar os dados do navegador, entra de novo uma vez.</li>
                        <li>• Em computador de outra pessoa, toque na sua foto no topo e em <strong>Sair</strong> ao terminar.</li>
                    </ul>}
                    <button type="button" onClick={() => setMostrarAvisoLogin(false)} data-dica="Fecha este aviso. Ele aparece só uma vez neste aparelho." className="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-3 rounded-lg font-semibold">Entendi</button>
                </div>
            </BaseModal>
        )}

        {mostrarEntrar && (
            <BaseModal isOpen={true} onClose={() => setMostrarEntrar(false)} title="Entrar" titleIcon="👤" compacto applyPhoneAspectRatio={false}>
                <div className="p-4"><EntrarNaConta onEntrou={() => setMostrarEntrar(false)} /></div>
            </BaseModal>
        )}

        {conta.avisoApple && (
            <AvisoAppleModal
                onClose={() => conta.setAvisoApple(false)}
                emailOculto={!!conta.usuario?.email_oculto}
                googleDisponivel={googleDisponivel}
                onConectarGoogle={() => { conta.setAvisoApple(false); signIn(); }}
                onAbrirBackup={() => { conta.setAvisoApple(false); setActiveModal('backup'); }}
            />
        )}

        <PrivacyPolicyModal
            isOpen={showPrivacyPolicy}
            mode="gate"
            onAccept={handleAcceptPrivacyPolicy}
        />

        {activeModal === 'perfil' && (
            <PerfilModal
                isOpen={true}
                onClose={() => { setActiveModal(perfilVeioDoMural ? 'mural' : null); setPerfilPrimeiroAcesso(false); setPerfilVeioDoMural(false); }}
                perfil={perfil}
                freelas={freelas}
                primeiroAcesso={perfilPrimeiroAcesso}
                onVerPublico={conta.disponivel ? setPerfilPublicoId : undefined}
                onSave={(novo) => {
                    setPerfil(novo);
                    setPerfilPrimeiroAcesso(false);
                    if (conta.usuario) {
                        salvarPerfilNoServidor(novo)
                            .then((salvo) => { setPerfil(salvo); conta.atualizar(); })
                            .catch((e) => showToast(e instanceof ErroApi && e.status === 400
                                ? `${e.message} O resto do perfil ficou salvo no aparelho.`
                                : 'Perfil salvo no aparelho, mas não foi possível enviar para a sua conta. Tente salvar de novo com internet.', 'error', 7000));
                    }
                    showToast('Perfil salvo!');
                    setActiveModal(perfilVeioDoMural ? 'mural' : null);
                    setPerfilVeioDoMural(false);
                }}
            />
        )}

        {activeModal === 'mural' && (
            <MuralModal
                isOpen={true}
                onClose={() => setActiveModal(null)}
                mural={mural}
                carregando={muralCarregando}
                onRecarregar={recarregarMural}
                perfil={perfil}
                onAbrirPerfil={() => { setPerfilVeioDoMural(true); setActiveModal('perfil'); }}
                compromissos={compromissos}
                onAdicionarAgenda={handleAdicionarAgenda}
                onRemoverAgenda={handleRemoverAgenda}
                onVisto={marcarMuralVisto}
                showToast={showToast}
                onPublicar={() => abrirPublicar(true)}
                onMeusPosts={() => abrirMeusPosts(true)}
                onRede={() => { setBuscaNaRede(''); abrirTelaConta('rede', true); }}
                onAdmin={() => abrirTelaConta('admin', true)}
                onEntrar={() => { setPerfilVeioDoMural(true); setActiveModal('perfil'); }}
                avisos={avisosMural}
            />
        )}

        {activeModal === 'publicar' && (
            <PublicarModal
                isOpen={true}
                onClose={() => { if (postEmEdicao) { setPostEmEdicao(null); setActiveModal('meusPosts'); } else fecharTelaConta(); }}
                perfil={perfil}
                postParaEditar={postEmEdicao}
                onPublicado={(status, editado) => {
                    setPostEmEdicao(null);
                    showToast(editado
                        ? (status === 'aprovado' ? 'Post atualizado!' : 'Alterações enviadas para revisão. Você acompanha em Meus posts.')
                        : (status === 'aprovado' ? 'Post publicado! Já está no Mural.' : 'Post enviado para revisão. Você acompanha em Meus posts.'), 'success', 5000);
                    recarregarMural();
                    conta.atualizar();
                    setActiveModal('meusPosts');
                }}
            />
        )}

        {activeModal === 'meusPosts' && (
            <MeusPostsModal
                isOpen={true}
                onClose={fecharTelaConta}
                onPublicar={() => { setPostEmEdicao(null); abrirPublicar(telaVeioDoMural); }}
                onEditar={(post) => { setPostEmEdicao(post); setActiveModal('publicar'); }}
                onMudou={() => { recarregarMural(); conta.atualizar(); }}
                onVerPerfil={setPerfilPublicoId}
                onConvidar={(membro) => { setConvidarContato(membro); setTelaVeioDoMural(false); setActiveModal('trabalhos'); }}
                showToast={showToast}
            />
        )}

        {activeModal === 'rede' && (
            <RedeModal
                isOpen={true}
                onClose={fecharTelaConta}
                perfil={perfil}
                buscaInicial={buscaNaRede}
                onConvidar={(membro) => { setConvidarContato(membro); setActiveModal('trabalhos'); }}
                onVerPerfil={setPerfilPublicoId}
                onAbrirPerfil={() => { setPerfilVeioDoMural(false); setActiveModal('perfil'); }}
                showToast={showToast}
            />
        )}

        {activeModal === 'admin' && (
            <AdminModal
                isOpen={true}
                onClose={fecharTelaConta}
                onMudou={recarregarMural}
                showToast={showToast}
            />
        )}

        {activeModal === 'trabalhos' && (
            <TrabalhosModal
                isOpen={true}
                onClose={() => { setConvidarContato(null); setActiveModal(trabalhosVeioDosEventos ? 'eventos' : null); setTrabalhosVeioDosEventos(false); }}
                convidar={convidarContato}
                freelas={freelas}
                onAceito={handleTrabalhoAceito}
                onRecebido={handleTrabalhoRecebido}
                onAbrirRede={() => { setConvidarContato(null); setBuscaNaRede(''); abrirTelaConta('rede', false); }}
                onVerPerfil={setPerfilPublicoId}
                onMudou={conta.atualizar}
                showToast={showToast}
            />
        )}

        {activeModal === 'caixa' && (
            <CaixaModal
                isOpen={true}
                onClose={() => setActiveModal(null)}
                freelas={freelas}
                custos={custosFixos}
                setCustos={setCustosFixos}
                gastos={gastosAvulsos}
                setGastos={setGastosAvulsos}
                meta={metaCaixa}
                setMeta={setMetaCaixa}
                showToast={showToast}
            />
        )}

        {activeModal === 'eventos' && (
            <EventosModal
                isOpen={true}
                onClose={() => setActiveModal(null)}
                onAbrirTrabalhos={() => { setConvidarContato(null); setTrabalhosVeioDosEventos(true); conta.atualizar(); setActiveModal('trabalhos'); }}
                onAbrirPerfil={setPerfilPublicoId}
                onAbrirRede={() => { setBuscaNaRede(''); abrirTelaConta('rede', false); }}
                showToast={showToast}
            />
        )}

        {perfilPublicoId !== null && (
            <PerfilPublicoModal
                usuarioId={perfilPublicoId}
                onClose={() => setPerfilPublicoId(null)}
                onEditar={() => { setPerfilPublicoId(null); setPerfilVeioDoMural(false); setActiveModal('perfil'); }}
                onConvidar={(membro) => { setPerfilPublicoId(null); setConvidarContato(membro); setTrabalhosVeioDosEventos(false); setActiveModal('trabalhos'); }}
                showToast={showToast}
            />
        )}

        {activeModal === 'contratantes' && (
            <ContratantesModal
                isOpen={true}
                onClose={() => setActiveModal(null)}
                freelas={freelas}
                baixas={baixasContratantes}
                onDarBaixa={darBaixaContratante}
                onDesfazerBaixa={desfazerBaixaContratante}
                onAbrirFreela={(freela) => { setSelectedFreela(freela); setActiveModal('freelaDetails'); }}
                onProcurarNaRede={conta.disponivel ? (nome) => { setBuscaNaRede(nome); conta.atualizar(); abrirTelaConta('rede', false); } : undefined}
                showToast={showToast}
            />
        )}

        {activeModal === 'semana' && (
            <SemanaModal
                isOpen={true}
                onClose={() => setActiveModal(null)}
                freelas={freelas}
                bloqueios={bloqueios}
                compromissos={compromissos}
                onAbrirFreela={(freela) => { setSelectedFreela(freela); setActiveModal('freelaDetails'); }}
                onNovoFreela={(data) => { setSelectedDate(data); setSelectedFreela(null); setActiveModal('freelaForm'); }}
            />
        )}

        {activeModal === 'lembretes' && (
            <LembretesModal
                isOpen={true}
                onClose={() => setActiveModal(null)}
                config={{ ...LEMBRETES_PADRAO, ...configLembretes }}
                onMudar={setConfigLembretes}
                lembretes={lembretesHoje}
                freelas={freelas}
                onAbrirFreela={(freela) => { setSelectedFreela(freela); setActiveModal('freelaDetails'); }}
                showToast={showToast}
            />
        )}

        {activeModal === 'about' && (
            <AboutModal
                isOpen={true}
                onClose={() => setActiveModal(null)}
            />
        )}

        {activeModal === 'policies' && (
            <PrivacyPolicyModal
                isOpen={true}
                mode="viewer"
                onClose={() => setActiveModal(null)}
            />
        )}
      </>
    );

    return (
        <div className="font-sans p-0 sm:p-4 amplo:p-0 h-screen w-screen flex items-center justify-center">
            <div id="app" className="max-w-md mx-auto bg-white relative rounded-none sm:rounded-2xl shadow-2xl sm:border-2 sm:border-[#ffbf05]/40 overflow-hidden h-full w-full sm:h-auto sm:aspect-[9/16] sm:max-h-[95vh] amplo:max-w-none amplo:h-full amplo:max-h-none amplo:aspect-auto amplo:rounded-none amplo:border-0 flex flex-col pt-[env(safe-area-inset-top)]">
                <Header
                    currentDate={currentDate}
                    onPrevMonth={() => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1))}
                    onNextMonth={() => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1))}
                    onGoToday={() => setCurrentDate(new Date())}
                    onOpenReport={() => { setAbaRelatorio('relatorio'); setActiveModal('report'); }}
                    onOpenMural={abrirMural}
                    muralNovos={muralNovos + totalAvisos}
                    theme={theme}
                    onToggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                    user={user || (contaApple ? { name: contaApple.nome || 'Conta Apple', email: 'Conta Apple', picture: '' } : null)}
                    isLoggedIn={isLoggedIn || !!contaApple}
                    onLoginClick={ehIphone() && !conta.usuario ? () => setMostrarEntrar(true) : signIn}
                    onLogoutClick={isLoggedIn ? signOut : () => { void conta.sair(); }}
                />
                <main className="flex-1 overflow-y-auto pb-24 dex:grid dex:grid-cols-[minmax(0,40rem)_minmax(0,40rem)] dex:justify-center dex:content-start dex:items-start dex:gap-x-6" onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd}>
                    {showTodayBanner && (
                        <div className="mx-4 mt-3 dex:col-span-2 text-white rounded-xl shadow-lg p-3 flex items-start gap-3 border border-[#ffbf05]/70" style={{ background: 'linear-gradient(135deg, #171204 0%, #0d0d0d 100%)' }}>
                            <span className="text-2xl">📣</span>
                            <div className="flex-1 min-w-0 text-sm">
                                {todayInfo.todayFreelas.length > 0 && (
                                    <p data-dica="Freela marcado para hoje. Se houver mais de um, o número mostra quantos faltam." className="font-semibold truncate">
                                        Hoje: {todayInfo.todayFreelas[0].descricao}
                                        {todayInfo.todayFreelas[0].horario_inicio ? ` às ${todayInfo.todayFreelas[0].horario_inicio}` : ''}
                                        {todayInfo.todayFreelas.length > 1 ? ` +${todayInfo.todayFreelas.length - 1}` : ''}
                                    </p>
                                )}
                                {todayInfo.overdueCount > 0 && (
                                    <p data-dica="Quantidade e soma dos pagamentos que já passaram do vencimento." className="opacity-90">
                                        ⚠️ {todayInfo.overdueCount} pagamento{todayInfo.overdueCount > 1 ? 's' : ''} atrasado{todayInfo.overdueCount > 1 ? 's' : ''}: {brl(todayInfo.overdueTotal)}
                                    </p>
                                )}
                            </div>
                            <button
                                onClick={() => setBannerDismissedOn(todayInfo.today)}
                                data-dica="Esconde este aviso até amanhã."
                                className="p-1 hover:bg-white/20 rounded-full flex-shrink-0"
                                aria-label="Dispensar aviso"
                            >
                                <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" /></svg>
                            </button>
                        </div>
                    )}
                    {showEntregasAlerta && (
                        <div className={`mx-4 mt-3 dex:col-span-2 text-white rounded-xl shadow-lg p-3 bg-gradient-to-r ${entregasAlerta.some(f => prazoEntrega(f).urgencia === 'atrasada') ? 'from-red-500 to-rose-600' : 'from-orange-500 to-amber-500'}`}>
                            <div className="flex items-center justify-between mb-1">
                                <p data-dica="Trabalhos com entrega próxima ou atrasada, para você não perder o prazo." className="text-sm font-bold">📦 Prazos de entrega</p>
                                <button
                                    onClick={() => setEntregasDismissedOn(todayInfo.today)}
                                    data-dica="Esconde o aviso de prazos de entrega até amanhã."
                                    className="text-[11px] font-semibold opacity-90 hover:opacity-100 underline"
                                >
                                    ocultar hoje
                                </button>
                            </div>
                            <ul className="space-y-1">
                                {entregasAlerta.slice(0, 4).map(f => {
                                    const prazo = prazoEntrega(f);
                                    return (
                                        <li key={f.id}>
                                            <button
                                                onClick={() => { setSelectedFreela(f); setActiveModal('freelaDetails'); }}
                                                data-dica="Abre os detalhes deste freela com prazo de entrega."
                                                className="w-full flex items-center justify-between gap-2 text-left text-sm bg-white/15 hover:bg-white/25 rounded-lg px-2 py-1.5"
                                            >
                                                <span className="truncate font-semibold">{f.descricao}</span>
                                                <span className={`flex-shrink-0 text-xs font-bold ${prazo.urgencia === 'atrasada' ? 'bg-black/25 px-1.5 py-0.5 rounded' : ''}`}>{prazo.texto}</span>
                                            </button>
                                        </li>
                                    );
                                })}
                            </ul>
                            {entregasAlerta.length > 4 && <p className="text-xs opacity-90 mt-1">+{entregasAlerta.length - 4} outras entregas</p>}
                        </div>
                    )}
                    <div className="p-4 bg-white amplo:w-full amplo:max-w-2xl amplo:mx-auto dex:sticky dex:top-0">
                        <Calendar
                            currentDate={currentDate}
                            freelas={freelas}
                            bloqueios={bloqueios}
                            compromissos={compromissos}
                            onDayClick={(date) => {
                                setSelectedDate(date);
                                setSelectedFreela(null);
                                const bloqueio = findBloqueio(bloqueios, date);
                                if (bloqueio) {
                                    setSelectedBloqueio(bloqueio);
                                    setActiveModal('bloqueioInfo');
                                    return;
                                }
                                const temItens = freelas.some(f => freelaCobre(f, date)) || compromissos.some(c => compromissoCobre(c, date));
                                setActiveModal(temItens ? 'dayFreelas' : 'freelaForm');
                            }}
                        />
                    </div>
                    <div className="px-4 mt-4 amplo:w-full amplo:max-w-2xl amplo:mx-auto dex:mt-2">
                        <FreelaList 
                            currentDate={currentDate}
                            freelas={freelas}
                            onFreelaClick={(freela) => {
                                setSelectedFreela(freela);
                                setActiveModal('freelaDetails');
                            }}
                        />
                    </div>
                </main>
                <Footer
                    currentDate={currentDate}
                    freelas={freelas}
                    limiteAnual={meiLimiteAnual}
                    onOpenMeiConfig={() => setActiveModal('meiConfig')}
                    setMeiStatus={setMeiStatus}
                    setMeiInfo={setMeiInfo}
                    meiPopupShown={meiPopupShown}
                    setMeiPopupShown={setMeiPopupShown}
                />
                <FAB ocultar={[...(conta.disponivel ? [] : ['rede', 'trabalhos', 'eventos']), ...(googleDisponivel ? [] : ['syncGoogle'])]} onMenuClick={(action) => {
                    if (action === 'feedback') {
                        const texto = encodeURIComponent('Olá! Tenho um feedback sobre o app Controle & Freela: ');
                        window.open(`https://wa.me/5511995700408?text=${texto}`, '_blank', 'noopener');
                        return;
                    }
                    if (action === 'mural') {
                        abrirMural();
                        return;
                    }
                    if (action === 'rede') {
                        setBuscaNaRede('');
                        conta.atualizar();
                        abrirTelaConta('rede', false);
                        return;
                    }
                    if (action === 'trabalhos') {
                        setTrabalhosVeioDosEventos(false);
                        setConvidarContato(null);
                        conta.atualizar();
                        setActiveModal('trabalhos');
                        return;
                    }
                    if (action === 'invoices') {
                        setAbaRelatorio('invoices');
                        setActiveModal('report');
                        return;
                    }
                    if (action === 'freelaForm') {
                        // Em branco e com a data de hoje: sem isto abriria o último freela visto, em edição, ou o último dia tocado
                        setSelectedFreela(null);
                        setSelectedDate(null);
                    }
                    setActiveModal(action);
                }} />
                
                {modalRoot && ReactDOM.createPortal(modals, modalRoot)}
            </div>
        </div>
    );
};

export default App;