
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Freela, TipoServico, Categoria, Bloqueio, TipoBloqueio, SubFreela, DespesaFreela } from '../../types';
import BaseModal from './BaseModal';
import { normalizeName, nameKey } from '../../services/textService';
import {
    addDays, addMonths, daysBetween, eachDate, formatDateBR, formatShortBR, isMultiDay,
    freelaCobre, findFestival, findBloqueio, rotuloBloqueio, periodoFreelaTexto,
} from '../../services/bloqueioService';
import { meOcupa, subVazio, normalizarSub, subsConhecidos, normalizarDespesas, totalDespesas, DESPESAS_COMUNS } from '../../services/subService';
import { hojeLocal } from '../../services/statusService';
import { mascararValor, textoDoValor, valorDoTexto } from '../../services/formatoService';
import { useLocalStorage } from '../../hooks/useLocalStorage';
import { CHAVE_FAVORITOS, Favorito, aplicarFavorito, favoritoDe, guardarFavorito, resumoFavorito } from '../../services/favoritoService';
import { rotuloCategoria, rotuloTipoServico } from '../../services/rotuloService';
import { brl } from '../../services/formatoService';

interface FreelaFormModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSave: (freela: Freela) => void;
    onSaveMany: (freelas: Freela[], datasPuladas: string[]) => void;
    onSaveBloqueio: (bloqueio: Bloqueio) => void;
    freelaToEdit: Freela | null;
    selectedDate: string | null;
    allFreelas: Freela[];
    bloqueios: Bloqueio[];
    onConflict: (conflictingFreela: Freela, newFreelaData: Partial<Freela>) => void;
}

type Justificativa = 'ferias' | 'festival' | 'outros';

const JUSTIFICATIVAS: { id: Justificativa; icon: string; titulo: string; desc: string; dica: string }[] = [
    { id: 'ferias', icon: '🏖️', titulo: 'Férias', desc: 'Data fica indisponível', dica: 'Bloqueia o período como férias; nenhum freela novo entra nessas datas.' },
    { id: 'festival', icon: '🎪', titulo: 'Festival ou cachê único', desc: 'Vários dias, valor único', dica: 'Cadastra um festival de vários dias com um cachê só para todo o período.' },
    { id: 'outros', icon: '📌', titulo: 'Outros', desc: 'Doença, pessoal...', dica: 'Bloqueia o período por outro motivo, como doença ou compromisso pessoal.' },
];

const MAX_DIAS = 366;


const inputClass = 'w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent';
const labelClass = 'block text-sm font-medium text-gray-700 mb-1';

const FreelaFormModal: React.FC<FreelaFormModalProps> = ({
    isOpen, onClose, onSave, onSaveMany, onSaveBloqueio, freelaToEdit, selectedDate, allFreelas, bloqueios, onConflict,
}) => {
    const [formData, setFormData] = useState<Partial<Freela>>({});
    const [repetirSemanas, setRepetirSemanas] = useState(0); // quantas repetições (semanas ou meses)
    const [repetirTipo, setRepetirTipo] = useState<'semanal' | 'mensal'>('semanal');
    const [modo, setModo] = useState<'freela' | 'bloqueio'>('freela');
    const [justificativa, setJustificativa] = useState<Justificativa>('ferias');
    const [periodo, setPeriodo] = useState<'dia' | 'intervalo'>('dia');
    const [dataFim, setDataFim] = useState('');
    const [motivo, setMotivo] = useState('');
    const [erro, setErro] = useState<string | null>(null);
    const [aviso, setAviso] = useState<string | null>(null);
    // Favoritos: modelos de freelas que se repetem (mesmo local, contratante, cachê)
    const [favoritos, setFavoritos] = useLocalStorage<Favorito[]>(CHAVE_FAVORITOS, []);
    const [favoritoUsado, setFavoritoUsado] = useState<Favorito | null>(null);
    const [salvarFav, setSalvarFav] = useState<'nao' | 'atualizar' | 'novo'>('nao');
    const [nomeFav, setNomeFav] = useState('');
    const [organizandoFav, setOrganizandoFav] = useState(false);
    // Retrato do formulário ao abrir: se algo mudou, fechar pede confirmação (Esc, voltar e X)
    const inicialRef = useRef('');
    const retrato = (dados: Partial<Freela>, fim: string) => JSON.stringify([dados, fim]);
    // Formulário do freela em duas etapas: 1 = o essencial, 2 = detalhes. Festival e bloqueio ficam em tela única.
    const [etapa, setEtapa] = useState<1 | 2>(1);
    const [valorTexto, setValorTexto] = useState('');
    const confirmadoRef = useRef(false);
    const formRef = useRef<HTMLFormElement>(null);

    // Duplicação chega como freelaToEdit com id vazio (novo registro pré-preenchido)
    const isEditing = !!(freelaToEdit && freelaToEdit.id);
    const isDuplicating = !!(freelaToEdit && !freelaToEdit.id);
    const isNovo = !isEditing && !isDuplicating;
    const editingId = isEditing ? freelaToEdit!.id : undefined;

    // Festival/cachê único: escolhido no modo bloqueio, ou editando/duplicando um festival existente
    const festivalMode = modo === 'bloqueio'
        ? justificativa === 'festival'
        : !!(freelaToEdit && isMultiDay(freelaToEdit));
    const mostraCamposFreela = modo === 'freela' || festivalMode;

    // Sugestões de contratantes e locais já usados (dedup por nome normalizado)
    const { contratantes, locais } = useMemo(() => {
        const cMap = new Map<string, string>();
        const lMap = new Map<string, string>();
        allFreelas.forEach(f => {
            const ck = nameKey(f.contratante);
            if (ck && !cMap.has(ck)) cMap.set(ck, normalizeName(f.contratante));
            const lk = nameKey(f.local);
            if (lk && !lMap.has(lk)) lMap.set(lk, normalizeName(f.local));
        });
        return {
            contratantes: [...cMap.values()].sort((a, b) => a.localeCompare(b, 'pt-BR')),
            locais: [...lMap.values()].sort((a, b) => a.localeCompare(b, 'pt-BR')),
        };
    }, [allFreelas]);

    const subsSugeridos = useMemo(() => subsConhecidos(allFreelas), [allFreelas]);

    // Só os freelas em que vou pessoalmente ocupam a data (com sub, a data fica livre)
    const ocupam = useMemo(() => allFreelas.filter(meOcupa), [allFreelas]);

    useEffect(() => {
        setRepetirSemanas(0);
        setFavoritoUsado(null);
        setSalvarFav('nao');
        setNomeFav('');
        setOrganizandoFav(false);
        setModo('freela');
        setJustificativa('ferias');
        setPeriodo('dia');
        setMotivo('');
        setDataFim(freelaToEdit?.data_fim || '');
        const today = hojeLocal();
        setEtapa(1);
        // Freela novo já vem com o tipo e a categoria do último lançado (costumam se repetir)
        const ultimo = allFreelas.reduce<Freela | null>((m, f) => (!m || (f.created_at || '') > (m.created_at || '') ? f : m), null);
        const inicial: Partial<Freela> = freelaToEdit || {
            data_evento: selectedDate || today,
            data_vencimento: selectedDate || today,
            tipo_servico: ultimo?.tipo_servico || TipoServico.Show,
            categoria: ultimo?.categoria || Categoria.Som,
            declara_mei: false,
            categoria_customizada: ultimo?.categoria === 'outro' ? (ultimo.categoria_customizada || '') : '',
        };
        setValorTexto(textoDoValor(inicial.valor));
        setFormData(inicial);
        inicialRef.current = retrato(inicial, freelaToEdit?.data_fim || '');
    }, [freelaToEdit, selectedDate, isOpen]);

    useEffect(() => {
        setValorTexto(atual => (valorDoTexto(atual) === (formData.valor || 0) ? atual : textoDoValor(formData.valor)));
    }, [formData.valor]);

    // Qualquer alteração invalida mensagens e confirmações anteriores
    useEffect(() => {
        setErro(null);
        setAviso(null);
        confirmadoRef.current = false;
    }, [formData, modo, justificativa, periodo, dataFim, repetirSemanas]);

    const inicio = formData.data_evento || '';

    // Fechar com coisa preenchida e não salva: pergunta antes de jogar fora
    const fecharComCuidado = () => {
        const mexeu = retrato(formData, dataFim) !== inicialRef.current || motivo.trim() !== '';
        if (mexeu && !window.confirm('Sair sem salvar? O que você preencheu será perdido.')) return;
        onClose();
    };

    // Preenche o formulário com o favorito, mantendo a data escolhida. Depois é só revisar e salvar.
    const usarFavorito = (fav: Favorito) => {
        setFormData(prev => ({
            tipo_servico: TipoServico.Show,
            categoria: Categoria.Som,
            declara_mei: false,
            categoria_customizada: '',
            ...aplicarFavorito(fav, prev.data_evento || hojeLocal()),
        }));
        // Favorito de festival: abre já no modo de vários dias, com o término calculado
        if (fav.duracaoDias) {
            setModo('bloqueio');
            setJustificativa('festival');
            setPeriodo('intervalo');
            setDataFim(addDays(formData.data_evento || hojeLocal(), fav.duracaoDias));
        }
        setFavoritoUsado(fav);
        setSalvarFav('nao');
        setNomeFav('');
    };

    const removerFavorito = (id: string) => {
        setFavoritos(favoritos.filter(f => f.id !== id));
        if (favoritoUsado?.id === id) { setFavoritoUsado(null); setSalvarFav('nao'); }
    };

    // Chamado quando o freela vai mesmo ser salvo: grava o favorito por cima ou como novo
    const gravarFavorito = () => {
        if (salvarFav === 'nao') return;
        const dadosParaFavorito = festivalMode ? { ...formData, data_fim: dataFim } : { ...formData, data_fim: null };
        const novo = salvarFav === 'atualizar' && favoritoUsado
            ? favoritoDe(dadosParaFavorito, favoritoUsado.nome, favoritoUsado.id)
            : favoritoDe(dadosParaFavorito, nomeFav);
        setFavoritos(guardarFavorito(favoritos, novo));
    };

    const modoEntrega = !!formData.entrega && !festivalMode;
    const escolherModoAgenda = (entrega: boolean) => setFormData(prev => (
        entrega
            ? { ...prev, entrega: prev.entrega || { hora: null, entregue: false }, horario_inicio: null, horario_fim: null }
            : { ...prev, entrega: null }
    ));

    const escolherJustificativa = (j: Justificativa) => {
        setJustificativa(j);
        if (j === 'festival') {
            // Festival só existe para mais de um dia
            setPeriodo('intervalo');
            if (!dataFim || dataFim <= inicio) setDataFim(addDays(inicio, 1));
        }
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
        const { name, value, type } = e.target;
        const checked = type === 'checkbox' ? (e.target as HTMLInputElement).checked : undefined;
        setFormData(prev => ({
            ...prev,
            [name]: type === 'checkbox' ? checked : value,
            // Mudou a data do freela e o vencimento ainda era o mesmo dia (ou estava vazio): o vencimento acompanha
            ...(name === 'data_evento' && !isEditing && (!prev.data_vencimento || prev.data_vencimento === prev.data_evento) ? { data_vencimento: value } : {}),
        }));
    };

    // Valor com máscara: digitar "1500" mostra "1.500"; a vírgula abre os centavos
    const handleValorChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const texto = mascararValor(e.target.value, valorTexto);
        setValorTexto(texto);
        const numero = valorDoTexto(texto);
        setFormData(prev => ({ ...prev, valor: numero > 0 ? numero : undefined }));
    };

    const despesas: DespesaFreela[] = formData.despesas || [];
    const alterarDespesa = (i: number, patch: Partial<DespesaFreela>) =>
        setFormData(prev => ({ ...prev, despesas: (prev.despesas || []).map((d, j) => (j === i ? { ...d, ...patch } : d)) }));
    const adicionarDespesa = () => setFormData(prev => ({ ...prev, despesas: [...(prev.despesas || []), { descricao: '', valor: 0 }] }));
    const removerDespesa = (i: number) => setFormData(prev => ({ ...prev, despesas: (prev.despesas || []).filter((_, j) => j !== i) }));

    const sub = formData.sub || null;
    const alterarSub = (patch: Partial<SubFreela>) =>
        setFormData(prev => ({ ...prev, sub: { ...(prev.sub || subVazio()), ...patch } }));

    // Mesmo sub digitado com outra grafia ("joão " x "João"): salva com a grafia já usada
    const nomeSubCanonico = (nome: string) =>
        allFreelas.find(f => f.id !== editingId && f.sub && nameKey(f.sub.nome) === nameKey(nome))?.sub!.nome ?? nome;

    // Ao escolher um sub já conhecido, completa o contato
    const alterarNomeSub = (nome: string) => {
        const conhecido = subsSugeridos.find(s => nameKey(s.nome) === nameKey(nome));
        alterarSub(conhecido && !sub?.contato ? { nome, contato: conhecido.contato || '' } : { nome });
    };

    // Mostra um alerta que exige confirmação; retorna true se a submissão deve parar
    const precisaConfirmar = (mensagem: string): boolean => {
        if (confirmadoRef.current) return false;
        setAviso(mensagem);
        return true;
    };

    const listaFreelas = (lista: Freela[]) => {
        const nomes = lista.slice(0, 3).map(f => `"${f.descricao}" (${formatShortBR(f.data_evento)})`).join(', ');
        return lista.length > 3 ? `${nomes} e mais ${lista.length - 3}` : nomes;
    };

    // "Já existe 1 freela ... Ele será mantido" / "Já existem 2 freelas ... Eles serão mantidos"
    const resumoExistentes = (lista: Freela[]) => {
        const plural = lista.length > 1;
        return {
            texto: `Já existe${plural ? 'm' : ''} ${lista.length} freela${plural ? 's' : ''} neste período: ${listaFreelas(lista)}.`,
            mantido: plural ? 'Eles serão mantidos' : 'Ele será mantido',
        };
    };

    // No celular o alerta aparece no fim do formulário: garante que fique visível
    const mensagemRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (erro || aviso) mensagemRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, [erro, aviso]);

    const montarFreela = (extra: Partial<Freela>): Freela => {
        const now = new Date().toISOString();
        return {
            descricao: formData.descricao || '',
            valor: formData.valor || 0,
            data_evento: inicio,
            ...formData,
            id: isEditing ? freelaToEdit!.id : `freela_${Date.now()}`,
            status: isEditing ? (freelaToEdit!.status as string) : 'pendente',
            created_at: isEditing ? freelaToEdit!.created_at : now,
            updated_at: now,
            contratante: normalizeName(formData.contratante) || null,
            local: normalizeName(formData.local) || null,
            tipo_servico: formData.tipo_servico || TipoServico.Outro,
            categoria: formData.categoria || Categoria.Outro,
            categoria_customizada: formData.categoria === 'outro' ? formData.categoria_customizada : null,
            declara_mei: formData.declara_mei || false,
            data_fim: null,
            despesas: normalizarDespesas(formData.despesas),
            sub: formData.sub ? normalizarSub({ ...formData.sub, nome: nomeSubCanonico(formData.sub.nome) }, formData.valor || 0) : null,
            ...(formData.entrega && !festivalMode
                ? {
                    horario_inicio: null,
                    horario_fim: null,
                    entrega: {
                        hora: formData.entrega.hora || null,
                        entregue: !!formData.entrega.entregue,
                        data_entregue: formData.entrega.entregue ? (formData.entrega.data_entregue || null) : null,
                    },
                }
                : { entrega: null }),
            ...extra,
        };
    };

    // ---- Bloqueio simples (Férias / Outros) ----
    const submitBloqueio = () => {
        const fim = periodo === 'intervalo' ? dataFim : inicio;
        if (!fim || fim < inicio) {
            setErro('A data de término deve ser igual ou posterior à data de início.');
            return;
        }
        if (daysBetween(inicio, fim) > MAX_DIAS) {
            setErro('O bloqueio pode ter no máximo 1 ano.');
            return;
        }
        const dias = eachDate(inicio, fim);
        const jaBloqueado = dias.map(d => findBloqueio(bloqueios, d)).find(Boolean);
        if (jaBloqueado) {
            setErro(`Parte deste período já está bloqueada (${rotuloBloqueio(jaBloqueado)}: ${formatDateBR(jaBloqueado.data_inicio)} a ${formatDateBR(jaBloqueado.data_fim)}).`);
            return;
        }
        const ocupados = ocupam.filter(f => dias.some(d => freelaCobre(f, d)));
        if (ocupados.length > 0) {
            const { texto, mantido } = resumoExistentes(ocupados);
            if (precisaConfirmar(`${texto} ${mantido}, mas a data ficará bloqueada para novos freelas. Deseja bloquear mesmo assim?`)) return;
        }

        onSaveBloqueio({
            id: `bloqueio_${Date.now()}`,
            tipo: justificativa as TipoBloqueio,
            data_inicio: inicio,
            data_fim: fim,
            motivo: justificativa === 'outros' ? (motivo.trim() || null) : null,
            created_at: new Date().toISOString(),
        });
    };

    // ---- Festival / cachê único ----
    const submitFestival = () => {
        if (!dataFim || dataFim <= inicio) {
            setErro('Festival ou cachê único precisa de mais de um dia: a data de término deve ser posterior à de início.');
            return;
        }
        if (daysBetween(inicio, dataFim) > MAX_DIAS) {
            setErro('O período pode ter no máximo 1 ano.');
            return;
        }
        const dias = eachDate(inicio, dataFim);
        const diaBloqueado = dias.find(d => findBloqueio(bloqueios, d));
        if (diaBloqueado) {
            const b = findBloqueio(bloqueios, diaBloqueado)!;
            setErro(`O período inclui uma data bloqueada (${rotuloBloqueio(b)} em ${formatDateBR(diaBloqueado)}). Desbloqueie antes de cadastrar o festival.`);
            return;
        }
        // Com sub no festival, eu fico livre: não há o que alertar
        const outros = formData.sub ? [] : ocupam.filter(f => f.id !== editingId && dias.some(d => freelaCobre(f, d)));
        if (outros.length > 0) {
            const { texto, mantido } = resumoExistentes(outros);
            if (precisaConfirmar(`${texto} ${mantido} e ${outros.length > 1 ? 'essas datas aparecerão' : 'a data aparecerá'} como alterada${outros.length > 1 ? 's' : ''} no calendário. Deseja continuar?`)) return;
        }

        gravarFavorito();
        onSave(montarFreela({ data_fim: dataFim }));
    };

    // ---- Freela de um dia (com recorrência opcional) ----
    const submitFreela = () => {
        const mesmaData = isEditing && freelaToEdit!.data_evento === inicio;

        // Datas bloqueadas (férias/outros) não aceitam freela
        const bloqueioBase = findBloqueio(bloqueios, inicio);
        if (bloqueioBase && !mesmaData) {
            setErro(`${formatDateBR(inicio)} está bloqueado (${rotuloBloqueio(bloqueioBase)}). Toque na data no calendário para desbloquear antes de cadastrar um freela.`);
            return;
        }

        const ocorrencias = (!isEditing && repetirSemanas > 0)
            ? Array.from({ length: repetirSemanas }, (_, i) => (repetirTipo === 'mensal' ? addMonths(inicio, i + 1) : addDays(inicio, (i + 1) * 7)))
            : [];
        const puladas = ocorrencias.filter(d => findBloqueio(bloqueios, d));
        const datas = [inicio, ...ocorrencias.filter(d => !findBloqueio(bloqueios, d))];

        // Com sub (ou prazo de entrega), não estou presente no evento: sem alerta de festival nem conflito de horário
        const comSub = !!formData.sub || !!formData.entrega;

        // Freela adicional dentro de um festival: alerta antes de cadastrar
        if (!mesmaData && !comSub) {
            const emFestival = datas
                .map(d => ({ d, f: findFestival(ocupam, d, editingId) }))
                .filter((x): x is { d: string; f: Freela } => !!x.f);
            if (emFestival.length > 0) {
                const f = emFestival[0].f;
                const datasTexto = emFestival.map(x => formatShortBR(x.d)).join(', ');
                if (precisaConfirmar(
                    `${datasTexto} ${emFestival.length > 1 ? 'estão' : 'está'} dentro do período do festival "${f.descricao}" (${periodoFreelaTexto(f)}). ` +
                    'Deseja cadastrar este freela adicional mesmo assim? A data ficará marcada como alterada no calendário.'
                )) return;
            }
        }

        // Conflito de horário no mesmo dia (freelas de um dia só)
        const { horario_inicio, horario_fim } = formData;
        if (!comSub && horario_inicio && horario_fim && inicio) {
            const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
            const ini = toMin(horario_inicio);
            let fim = toMin(horario_fim);
            if (fim <= ini) fim += 24 * 60;

            const conflitante = ocupam.find(ex => {
                if (ex.id === editingId || isMultiDay(ex)) return false;
                if (ex.data_evento !== inicio || !ex.horario_inicio || !ex.horario_fim) return false;
                const exIni = toMin(ex.horario_inicio);
                let exFim = toMin(ex.horario_fim);
                if (exFim <= exIni) exFim += 24 * 60;
                return ini < exFim && exIni < fim;
            });
            if (conflitante) {
                gravarFavorito();
                onConflict(conflitante, formData);
                return;
            }
        }

        const base = montarFreela({});
        gravarFavorito();

        if (ocorrencias.length > 0) {
            const lote = datas.map((d, i) => {
                const deslocamento = daysBetween(inicio, d);
                return {
                    ...base,
                    id: `freela_${Date.now()}_${i}`,
                    data_evento: d,
                    data_vencimento: base.data_vencimento
                        ? (repetirTipo === 'mensal' ? addMonths(base.data_vencimento, i) : addDays(base.data_vencimento, deslocamento))
                        : null,
                    sub: base.sub && i > 0 ? { ...base.sub, pago: false, data_pagamento: null } : base.sub,
                    entrega: base.entrega && i > 0 ? { ...base.entrega, entregue: false, data_entregue: null } : base.entrega,
                };
            });
            onSaveMany(lote, puladas);
            return;
        }

        onSave(base);
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        setErro(null);
        if (!inicio) {
            setErro('Informe a data.');
            return;
        }
        if (modo === 'bloqueio' && justificativa !== 'festival') return submitBloqueio();
        if (!(formData.descricao || '').trim()) {
            if (duasEtapas) setEtapa(1);
            setErro(festivalMode ? 'Dê um nome ao festival.' : 'Escreva a descrição do freela.');
            return;
        }
        if (!(formData.valor && formData.valor > 0)) {
            if (duasEtapas) setEtapa(1);
            setErro('Informe o valor.');
            return;
        }
        if (formData.categoria === 'outro' && !(formData.categoria_customizada || '').trim()) {
            if (duasEtapas) setEtapa(2);
            setErro('Escreva qual é a categoria (você escolheu "Outro").');
            return;
        }
        if (festivalMode) return submitFestival();
        return submitFreela();
    };

    const confirmarAviso = () => {
        confirmadoRef.current = true;
        formRef.current?.requestSubmit();
    };

    const cargaHoraria = useMemo(() => {
        const { horario_inicio, horario_fim } = formData;
        if (!horario_inicio || !horario_fim) return null;
        const [sh, sm] = horario_inicio.split(':').map(Number);
        const [eh, em] = horario_fim.split(':').map(Number);
        let start = sh * 60 + sm;
        let end = eh * 60 + em;
        if (end < start) end += 24 * 60; // atravessa a meia-noite
        const duracao = end - start;
        if (isNaN(duracao) || duracao <= 0) return null;
        const h = Math.floor(duracao / 60);
        const m = duracao % 60;
        return `Carga horária${festivalMode ? ' diária' : ''}: ${h > 0 ? `${h}h ` : ''}${m > 0 ? `${m}m` : ''}`.trim();
    }, [formData.horario_inicio, formData.horario_fim, festivalMode]);

    const diasPeriodo = (modo === 'bloqueio' || festivalMode) && dataFim && dataFim >= inicio
        ? daysBetween(inicio, dataFim) + 1
        : 1;

    const titulo = modo === 'bloqueio'
        ? 'Bloquear Data'
        : isEditing ? (festivalMode ? 'Editar Festival' : 'Editar Freela')
        : isDuplicating ? 'Duplicar Freela' : 'Novo Freela';

    const textoBotao = festivalMode
        ? 'Salvar Festival'
        : modo === 'bloqueio'
            ? (periodo === 'intervalo' && diasPeriodo > 1 ? `Bloquear ${diasPeriodo} dias` : 'Bloquear data')
            : 'Salvar Freela';

    const duasEtapas = modo === 'freela' && !festivalMode;
    const classeEtapa1 = !duasEtapas || etapa === 1 ? 'space-y-4' : 'hidden';
    const classeEtapa2 = !duasEtapas || etapa === 2 ? 'space-y-4' : 'hidden';
    const irParaEtapa = (n: 1 | 2) => {
        setEtapa(n);
        // A outra etapa começa do alto, como uma tela nova
        requestAnimationFrame(() => formRef.current?.closest('.overflow-y-auto')?.scrollTo({ top: 0 }));
    };
    // O que já está preenchido na segunda etapa, para aparecer na primeira sem precisar abrir
    const resumoDetalhes = [
        formData.data_vencimento && formData.data_vencimento !== inicio ? `vence ${formatShortBR(formData.data_vencimento)}` : '',
        formData.observacoes?.trim() ? 'com observações' : '',
        despesas.length > 0 ? `${despesas.length} despesa${despesas.length > 1 ? 's' : ''}` : '',
        sub?.nome ? `sub: ${sub.nome}` : '',
        formData.declara_mei ? 'MEI' : '',
        repetirSemanas > 0 ? `repete +${repetirSemanas}` : '',
        salvarFav !== 'nao' ? 'vira favorito' : '',
    ].filter(Boolean);
    const req = festivalMode; // no festival, todos os campos são obrigatórios (exceto observações)
    const ast = req ? ' *' : '';

    return (
        <BaseModal isOpen={isOpen} onClose={fecharComCuidado} title={titulo} titleIcon={modo === 'bloqueio' ? '🚫' : '📝'}>
            <form ref={formRef} onSubmit={handleSubmit} className="p-6 space-y-4">

                {duasEtapas && (
                    <div className="flex items-center justify-between gap-3" data-dica="O formulário tem duas partes: o essencial e os detalhes. Dá para salvar já na primeira.">
                        <div className="flex items-center gap-1.5" aria-hidden="true">
                            <span className={`h-1.5 w-8 rounded-full ${etapa === 1 ? 'bg-blue-600' : 'bg-gray-300'}`} />
                            <span className={`h-1.5 w-8 rounded-full ${etapa === 2 ? 'bg-blue-600' : 'bg-gray-300'}`} />
                        </div>
                        <p className="text-xs font-semibold text-gray-600">{etapa === 1 ? 'Etapa 1 de 2 • o essencial' : 'Etapa 2 de 2 • detalhes'}</p>
                    </div>
                )}

                {isNovo && etapa === 1 && (
                    <div className="grid grid-cols-2 gap-1 bg-gray-100 p-1 rounded-xl">
                        <button
                            type="button"
                            data-dica="Cadastra um freela, um trabalho com valor para receber."
                            onClick={() => setModo('freela')}
                            className={`py-2 rounded-lg text-sm font-bold transition-colors ${modo === 'freela' ? 'bg-blue-600 text-white shadow' : 'text-gray-600'}`}
                        >
                            📝 Freela
                        </button>
                        <button
                            type="button"
                            data-dica="Marca dias em que você não pode trabalhar, como férias ou doença."
                            onClick={() => setModo('bloqueio')}
                            className={`py-2 rounded-lg text-sm font-bold transition-colors ${modo === 'bloqueio' ? 'bg-gray-700 text-white shadow' : 'text-gray-600'}`}
                        >
                            🚫 Bloquear data
                        </button>
                    </div>
                )}

                {(modo === 'freela' || favoritoUsado?.duracaoDias) && !isEditing && favoritos.length > 0 && (!duasEtapas || etapa === 1) && (
                    <div className="bg-amber-50 border-2 border-amber-200 rounded-lg p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                            <span data-dica="Freelas que se repetem, guardados como modelo. Toque em um para preencher tudo de uma vez; depois é só revisar." className="text-sm font-bold text-gray-900">⭐ Usar um favorito</span>
                            <button type="button" onClick={() => setOrganizandoFav(!organizandoFav)} data-dica={organizandoFav ? 'Volta a usar os favoritos.' : 'Mostra a opção de apagar favoritos que você não usa mais.'} className="text-xs font-semibold text-amber-800 underline">{organizandoFav ? 'pronto' : 'organizar'}</button>
                        </div>
                        <div className="flex flex-col gap-2">
                            {favoritos.map(fav => (
                                <div key={fav.id} className="flex items-stretch gap-2">
                                    <button type="button" onClick={() => usarFavorito(fav)} aria-pressed={favoritoUsado?.id === fav.id} data-dica="Preenche o formulário com os dados deste favorito, na data escolhida. Você pode ajustar antes de salvar." className={`flex-1 min-w-0 text-left px-3 py-2 rounded-lg border-2 transition-colors ${favoritoUsado?.id === fav.id ? 'bg-amber-500 border-amber-500 text-white' : 'bg-white border-amber-200 text-gray-900'}`}>
                                        <span className="block text-sm font-bold truncate">{fav.nome}</span>
                                        <span className={`block text-xs truncate ${favoritoUsado?.id === fav.id ? 'text-white/90' : 'text-gray-500'}`}>{resumoFavorito(fav) || fav.dados.descricao}</span>
                                    </button>
                                    {organizandoFav && (
                                        <button type="button" onClick={() => removerFavorito(fav.id)} aria-label={`Apagar o favorito ${fav.nome}`} data-dica="Apaga este favorito. Os freelas já lançados com ele não mudam." className="w-11 rounded-lg bg-white border border-red-300 text-red-600 font-bold">×</button>
                                    )}
                                </div>
                            ))}
                        </div>
                        {favoritoUsado && <p className="text-xs text-amber-900">Preenchido com "{favoritoUsado.nome}". Revise o que precisar e salve.</p>}
                    </div>
                )}

                {modo === 'bloqueio' && (
                    <div data-dica="Escolha por que você está bloqueando esta data.">
                        <span className={labelClass}>Justificativa *</span>
                        <div className="grid grid-cols-3 gap-2">
                            {JUSTIFICATIVAS.map(j => (
                                <button
                                    key={j.id}
                                    type="button"
                                    data-dica={j.dica}
                                    onClick={() => escolherJustificativa(j.id)}
                                    className={`p-2 rounded-xl border-2 text-center transition-colors ${justificativa === j.id ? 'border-blue-600 bg-blue-50' : 'border-gray-200 bg-white'}`}
                                >
                                    <div className="text-2xl">{j.icon}</div>
                                    <div className="text-xs font-bold text-gray-900 leading-tight mt-1">{j.titulo}</div>
                                    <div className="text-[10px] text-gray-500 leading-tight mt-0.5">{j.desc}</div>
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {modo === 'bloqueio' && !festivalMode && (
                    <>
                        <div data-dica="Primeiro dia que ficará bloqueado.">
                            <label htmlFor="dataInicioBloqueio" className={labelClass}>Data de início *</label>
                            <input type="date" id="dataInicioBloqueio" name="data_evento" value={inicio} onChange={handleChange} required className={inputClass} />
                        </div>
                        <div className="space-y-2">
                            <label data-dica="O bloqueio vale só para a data de início." className="flex items-center gap-3 cursor-pointer">
                                <input type="radio" name="periodo" checked={periodo === 'dia'} onChange={() => setPeriodo('dia')} className="w-5 h-5" />
                                <span className="text-sm font-medium text-gray-800">Bloquear apenas este dia</span>
                            </label>
                            <label data-dica="O bloqueio vale do dia de início até uma data de término que você escolher." className="flex items-center gap-3 cursor-pointer">
                                <input
                                    type="radio"
                                    name="periodo"
                                    checked={periodo === 'intervalo'}
                                    onChange={() => { setPeriodo('intervalo'); if (!dataFim || dataFim < inicio) setDataFim(addDays(inicio, 1)); }}
                                    className="w-5 h-5"
                                />
                                <span className="text-sm font-medium text-gray-800">Bloquear até uma data</span>
                            </label>
                            {periodo === 'intervalo' && (
                                <div data-dica="Último dia do bloqueio, que continua valendo até essa data.">
                                    <label htmlFor="dataFimBloqueio" className={labelClass}>Data de término *</label>
                                    <input type="date" id="dataFimBloqueio" value={dataFim} min={inicio} onChange={(e) => setDataFim(e.target.value)} required className={inputClass} />
                                    {diasPeriodo > 1 && <p className="text-xs text-gray-600 mt-1">{diasPeriodo} dias bloqueados</p>}
                                </div>
                            )}
                        </div>
                        {justificativa === 'outros' && (
                            <div data-dica="Se quiser, escreva o motivo do bloqueio só para você lembrar.">
                                <label htmlFor="motivoBloqueio" className={labelClass}>Motivo (opcional)</label>
                                <input
                                    type="text"
                                    id="motivoBloqueio"
                                    list="motivos-sugeridos"
                                    value={motivo}
                                    onChange={(e) => setMotivo(e.target.value)}
                                    maxLength={60}
                                    className={inputClass}
                                    placeholder="Ex: doença, compromisso pessoal"
                                />
                                <datalist id="motivos-sugeridos">
                                    <option value="Doença" />
                                    <option value="Indisponível" />
                                    <option value="Compromisso pessoal" />
                                    <option value="Viagem" />
                                </datalist>
                            </div>
                        )}
                    </>
                )}

                {mostraCamposFreela && (
                    <>
                        {festivalMode && (
                            <div data-dica="Festival tem um cachê único para vários dias e as datas ficam bloqueadas." className="bg-violet-50 border-2 border-violet-200 rounded-lg p-3 text-xs text-gray-700">
                                🎪 Todos os campos são obrigatórios. O <strong>cachê é único</strong> para todo o período e as datas ficam bloqueadas no calendário.
                            </div>
                        )}
                        <div className={classeEtapa1}>
                        <div data-dica="Nome do freela para você reconhecer na agenda.">
                            <label htmlFor="descricao" className={labelClass}>{festivalMode ? 'Nome do festival *' : 'Descrição *'}</label>
                            <input type="text" id="descricao" name="descricao" value={formData.descricao || ''} onChange={handleChange} maxLength={100} className={inputClass} placeholder={festivalMode ? 'Ex: Rock in Rio' : 'Ex: Show no Bar do João'} />
                        </div>
                        <div data-dica="Quanto você vai receber por este freela.">
                            <label htmlFor="valor" className={labelClass}>{festivalMode ? 'Cachê único do período (R$) *' : 'Valor (R$) *'}</label>
                            <div className="relative">
                                <span className="absolute inset-y-0 left-3 flex items-center text-gray-500 font-semibold pointer-events-none" aria-hidden="true">R$</span>
                                <input type="text" inputMode="decimal" autoComplete="off" id="valor" name="valor" value={valorTexto} onChange={handleValorChange} className={`${inputClass} pl-11 font-semibold`} placeholder="0,00" aria-label="Valor em reais" />
                            </div>
                        </div>
                        {festivalMode ? (
                            <div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div data-dica="Primeiro dia do festival.">
                                        <label htmlFor="dataEvento" className={labelClass}>Data de início *</label>
                                        <input type="date" id="dataEvento" name="data_evento" value={inicio} onChange={handleChange} required className={inputClass} />
                                    </div>
                                    <div data-dica="Último dia do festival; o cachê vale para todo o período.">
                                        <label htmlFor="dataFimFestival" className={labelClass}>Data de término *</label>
                                        <input type="date" id="dataFimFestival" value={dataFim} min={inicio ? addDays(inicio, 1) : undefined} onChange={(e) => setDataFim(e.target.value)} required className={inputClass} />
                                    </div>
                                </div>
                                {diasPeriodo > 1 && <p className="text-xs text-gray-600 mt-1">{diasPeriodo} dias de festival</p>}
                            </div>
                        ) : (
                            <>
                                <div className="grid grid-cols-2 gap-1 bg-gray-100 p-1 rounded-xl">
                                    <button
                                        type="button"
                                        data-dica="Freela com dia e horário marcados para estar presente."
                                        onClick={() => escolherModoAgenda(false)}
                                        className={`py-2 rounded-lg text-sm font-bold transition-colors ${!modoEntrega ? 'bg-blue-600 text-white shadow' : 'text-gray-600'}`}
                                    >
                                        🕒 Com horário
                                    </button>
                                    <button
                                        type="button"
                                        data-dica="Trabalho com data limite para entregar, sem horário fixo."
                                        onClick={() => escolherModoAgenda(true)}
                                        className={`py-2 rounded-lg text-sm font-bold transition-colors ${modoEntrega ? 'bg-orange-500 text-white shadow' : 'text-gray-600'}`}
                                    >
                                        📦 Prazo de entrega
                                    </button>
                                </div>
                                <div data-dica={modoEntrega ? 'Dia limite para entregar o trabalho.' : 'Dia em que o freela acontece.'}>
                                    <label htmlFor="dataEvento" className={labelClass}>{modoEntrega ? 'Data de entrega (deadline) *' : 'Data do Evento *'}</label>
                                    <input type="date" id="dataEvento" name="data_evento" value={inicio} onChange={handleChange} className={inputClass} />
                                </div>
                            </>
                        )}
                        {modoEntrega ? (
                            <div data-dica="Hora limite para entregar o trabalho; pode deixar em branco.">
                                <label htmlFor="entregaHora" className={labelClass}>Entregar até (hora, opcional)</label>
                                <input
                                    type="time"
                                    id="entregaHora"
                                    value={formData.entrega?.hora || ''}
                                    onChange={(e) => setFormData(prev => ({ ...prev, entrega: { ...(prev.entrega || { entregue: false }), hora: e.target.value || null } }))}
                                    className={inputClass}
                                />
                                <p className="text-xs text-gray-600 mt-1">
                                    🔔 O app avisa a partir de 3 dias antes. Sincronizando com o Google Agenda, o celular também lembra.
                                </p>
                            </div>
                        ) : (
                        <div className="grid grid-cols-2 gap-3">
                            <div data-dica="Hora em que o trabalho começa.">
                                <label htmlFor="horarioInicio" className={labelClass}>Horário Início{ast}</label>
                                <input type="time" id="horarioInicio" name="horario_inicio" value={formData.horario_inicio || ''} onChange={handleChange} required={req} className={inputClass} />
                            </div>
                            <div data-dica="Hora em que o trabalho termina; se passar da meia-noite, o app entende.">
                                <label htmlFor="horarioFim" className={labelClass}>Horário Fim{ast}</label>
                                <input type="time" id="horarioFim" name="horario_fim" value={formData.horario_fim || ''} onChange={handleChange} required={req} className={inputClass} />
                            </div>
                        </div>
                        )}
                        {cargaHoraria && !modoEntrega && (
                            <div data-dica="Tempo total de trabalho, calculado pelo horário de início e fim." className="text-center text-sm font-medium text-gray-700 bg-gray-100 p-2 rounded-lg -mt-2 border border-gray-200">
                                {cargaHoraria}
                            </div>
                        )}
                        <div data-dica="Onde o freela acontece. Locais já usados aparecem como sugestão.">
                            <label htmlFor="local" className={labelClass}>Local{ast}</label>
                            <input type="text" id="local" name="local" list="locais-sugeridos" value={formData.local || ''} onChange={handleChange} required={req} className={inputClass} placeholder="Ex: Teatro Municipal" />
                            <datalist id="locais-sugeridos">
                                {locais.map(l => <option key={l} value={l} />)}
                            </datalist>
                        </div>
                        <div data-dica="Quem contratou você. Nomes já usados aparecem como sugestão.">
                            <label htmlFor="contratante" className={labelClass}>Contratante{ast}</label>
                            <input type="text" id="contratante" name="contratante" list="contratantes-sugeridos" value={formData.contratante || ''} onChange={handleChange} required={req} className={inputClass} placeholder="Ex: João Silva" />
                            <datalist id="contratantes-sugeridos">
                                {contratantes.map(c => <option key={c} value={c} />)}
                            </datalist>
                        </div>
                            {duasEtapas && resumoDetalhes.length > 0 && (
                                <button type="button" onClick={() => irParaEtapa(2)} data-dica="O que já está preenchido na segunda etapa. Toque para ver ou mudar." className="w-full text-left text-xs text-gray-700 bg-gray-100 rounded-lg p-2.5">
                                    <span className="font-semibold text-gray-900">Nos detalhes:</span> {resumoDetalhes.join(' • ')}
                                </button>
                            )}
                        </div>
                        <div className={classeEtapa2}>
                        <div data-dica="Dia combinado para o contratante pagar você.">
                            <label htmlFor="dataVencimento" className={labelClass}>Vencimento do pagamento{ast}</label>
                            <input type="date" id="dataVencimento" name="data_vencimento" value={formData.data_vencimento || ''} onChange={handleChange} required={req} className={inputClass} />
                        </div>
                        <div data-dica="Que tipo de trabalho é, como show, evento ou gravação.">
                            <label htmlFor="tipoServico" className={labelClass}>Tipo de Serviço{ast}</label>
                            <select id="tipoServico" name="tipo_servico" value={formData.tipo_servico || ''} onChange={handleChange} required={req} className={inputClass}>
                                {Object.values(TipoServico).map(v => <option key={v} value={v}>{rotuloTipoServico(v)}</option>)}
                            </select>
                        </div>
                        <div data-dica="Sua função neste freela, como som, luz ou vídeo.">
                            <label htmlFor="categoria" className={labelClass}>Categoria{ast}</label>
                            <select id="categoria" name="categoria" value={formData.categoria || ''} onChange={handleChange} required={req} className={inputClass}>
                                {Object.values(Categoria).map(v => <option key={v} value={v}>{rotuloCategoria(v)}</option>)}
                            </select>
                        </div>
                        {formData.categoria === 'outro' && (
                            <div data-dica="Escreva o nome da sua função, já que não está na lista.">
                                <label htmlFor="categoria_customizada" className={labelClass}>Especifique a Categoria *</label>
                                <input type="text" id="categoria_customizada" name="categoria_customizada" value={formData.categoria_customizada || ''} onChange={handleChange} className={inputClass} placeholder="Ex: Roadie" />
                            </div>
                        )}
                        <div data-dica="Espaço livre para anotar detalhes do freela.">
                            <label htmlFor="observacoes" className={labelClass}>Observações</label>
                            <textarea id="observacoes" name="observacoes" value={formData.observacoes || ''} onChange={handleChange} rows={3} className={inputClass} placeholder="Informações adicionais..."></textarea>
                        </div>
                        <div className="bg-rose-50 border-2 border-rose-200 rounded-lg p-4 space-y-3">
                            <div className="flex items-center justify-between gap-2">
                                <span data-dica="Gastos que você teve para fazer este freela. Não mudam o cachê nem o MEI: só descontam do lucro líquido nos relatórios." className="font-semibold text-gray-900">🧾 Despesas deste freela</span>
                                {despesas.length > 0 && <span className="text-sm font-bold text-rose-700">− {brl(totalDespesas({ despesas } as Freela))}</span>}
                            </div>
                            {despesas.map((d, i) => (
                                <div key={i} className="grid grid-cols-[1fr_2.75rem] gap-2 items-center">
                                    <input type="text" list="despesas-comuns" value={d.descricao} onChange={(e) => alterarDespesa(i, { descricao: e.target.value })} maxLength={40} aria-label="O que foi a despesa" data-dica="O que foi o gasto: transporte, alimentação, estacionamento..." className={`${inputClass} col-span-2`} placeholder="Ex: Transporte" />
                                    <input type="number" inputMode="decimal" min="0" step="0.01" value={d.valor || ''} onChange={(e) => alterarDespesa(i, { valor: e.target.value === '' ? 0 : parseFloat(e.target.value) })} aria-label="Valor da despesa" data-dica="Quanto você gastou, em reais." className={inputClass} placeholder="0,00" />
                                    <button type="button" onClick={() => removerDespesa(i)} aria-label="Remover despesa" data-dica="Tira esta despesa do freela." className="h-11 rounded-lg bg-white border border-gray-300 text-gray-600 font-bold">×</button>
                                </div>
                            ))}
                            <datalist id="despesas-comuns">
                                {DESPESAS_COMUNS.map(d => <option key={d} value={d} />)}
                            </datalist>
                            <button type="button" onClick={adicionarDespesa} data-dica="Acrescenta um gasto que você teve com este freela, como transporte ou alimentação." className="w-full bg-white border border-rose-300 text-rose-700 py-2 rounded-lg text-sm font-semibold">
                                + Adicionar despesa
                            </button>
                            {despesas.length === 0 && <p className="text-xs text-gray-600">Transporte, alimentação, estacionamento... Não muda o cachê: só entra na conta do lucro líquido.</p>}
                        </div>
                        <div className="bg-teal-50 border-2 border-teal-200 rounded-lg p-4 space-y-3">
                            {!sub ? (
                                <button type="button" data-dica="Coloca alguém no seu lugar neste freela; você paga o sub e a data fica livre." onClick={() => alterarSub({})} className="w-full flex items-center gap-3 text-left">
                                    <span className="text-2xl">🔁</span>
                                    <div>
                                        <div className="font-semibold text-gray-900">➕ Adicionar sub</div>
                                        <div className="text-xs text-gray-600">Não vai poder ir? Mande alguém no seu lugar. A data fica livre para outro freela e o repasse entra no relatório.</div>
                                    </div>
                                </button>
                            ) : (
                                <>
                                    <div className="flex items-center justify-between">
                                        <span data-dica="Este freela será feito por um sub no seu lugar." className="font-semibold text-gray-900">🔁 Sub no meu lugar</span>
                                        <button type="button" data-dica="Tira o sub; você volta a ser quem faz este freela." onClick={() => setFormData(prev => ({ ...prev, sub: null }))} className="text-xs font-semibold text-red-600 underline">
                                            Remover sub
                                        </button>
                                    </div>
                                    <div data-dica="Nome de quem vai no seu lugar. Nomes já usados aparecem como sugestão.">
                                        <label htmlFor="subNome" className={labelClass}>Nome do sub *</label>
                                        <input type="text" id="subNome" list="subs-sugeridos" value={sub.nome} onChange={(e) => alterarNomeSub(e.target.value)} required maxLength={60} className={inputClass} placeholder="Quem vai no seu lugar" />
                                        <datalist id="subs-sugeridos">
                                            {subsSugeridos.map(s => <option key={s.nome} value={s.nome} />)}
                                        </datalist>
                                    </div>
                                    <div data-dica="WhatsApp do sub, para você falar com ele depois.">
                                        <label htmlFor="subContato" className={labelClass}>WhatsApp do sub</label>
                                        <input type="tel" id="subContato" value={sub.contato || ''} onChange={(e) => alterarSub({ contato: e.target.value })} className={inputClass} placeholder="(11) 99999-9999" />
                                    </div>
                                    <div data-dica="Defina quanto do cachê você repassa ao sub.">
                                        <span className={labelClass}>Quanto vai para o sub? *</span>
                                        <div className="grid grid-cols-2 gap-2">
                                            <button
                                                type="button"
                                                data-dica="Repassa todo o valor do freela ao sub."
                                                onClick={() => alterarSub({ integral: true })}
                                                className={`p-2 rounded-lg border-2 text-sm font-semibold bg-white text-gray-900 ${sub.integral ? 'border-teal-600' : 'border-gray-200'}`}
                                            >
                                                Cachê integral
                                                <span className="block text-xs font-normal text-gray-600">{brl(formData.valor || 0)}</span>
                                            </button>
                                            <button
                                                type="button"
                                                data-dica="Repassa ao sub só uma parte do valor, que você digita."
                                                onClick={() => alterarSub({ integral: false })}
                                                className={`p-2 rounded-lg border-2 text-sm font-semibold bg-white text-gray-900 ${!sub.integral ? 'border-teal-600' : 'border-gray-200'}`}
                                            >
                                                Outro valor
                                                <span className="block text-xs font-normal text-gray-600">parte do cachê</span>
                                            </button>
                                        </div>
                                        {!sub.integral && (
                                            <div data-dica="Quanto você vai pagar ao sub por este freela." className="mt-2">
                                                <label htmlFor="subValor" className={labelClass}>Valor do repasse (R$) *</label>
                                                <input
                                                    type="number"
                                                    inputMode="decimal"
                                                    id="subValor"
                                                    value={sub.valor || ''}
                                                    onChange={(e) => alterarSub({ valor: e.target.value === '' ? 0 : parseFloat(e.target.value) })}
                                                    step="0.01"
                                                    min="0.01"
                                                    required
                                                    className={inputClass}
                                                    placeholder="0,00"
                                                />
                                            </div>
                                        )}
                                        {(() => {
                                            const valor = formData.valor || 0;
                                            const repasse = sub.integral ? valor : (sub.valor || 0);
                                            const sobra = valor - repasse;
                                            return (
                                                <p data-dica="Conta rápida: o que você recebe, o que repassa ao sub e o que sobra para você." className="text-xs text-gray-700 mt-2">
                                                    Você recebe {brl(valor)} do contratante, repassa {brl(repasse)} e{' '}
                                                    {sobra >= 0
                                                        ? <>fica com <strong className="text-teal-700">{brl(sobra)}</strong>.</>
                                                        : <>tem <strong className="text-red-600">prejuízo de {brl(-sobra)}</strong>.</>}
                                                </p>
                                            );
                                        })()}
                                    </div>
                                    <label data-dica="Marque quando você já tiver pago o sub por este freela." className="flex items-center gap-3 cursor-pointer">
                                        <input type="checkbox" checked={sub.pago} onChange={(e) => alterarSub({ pago: e.target.checked, data_pagamento: null })} className="w-5 h-5" />
                                        <span className="text-sm font-medium text-gray-800">Já paguei o sub</span>
                                    </label>
                                </>
                            )}
                        </div>
                        <div className="bg-blue-50 border-2 border-blue-200 rounded-lg p-4">
                            <label data-dica="Marque se este freela entra na sua conta do limite anual do MEI." className="flex items-center gap-3 cursor-pointer">
                                <input type="checkbox" id="declaraMei" name="declara_mei" checked={formData.declara_mei || false} onChange={handleChange} className="w-5 h-5 text-blue-600 border-gray-300 rounded focus:ring-2 focus:ring-blue-500" />
                                <div>
                                    <div className="font-semibold text-gray-900">Declarar como MEI</div>
                                    <div className="text-xs text-gray-600">Este freela entra na conta do limite anual do MEI.</div>
                                </div>
                            </label>
                        </div>
                        {!isEditing && !festivalMode && (
                            <div className="bg-purple-50 border-2 border-purple-200 rounded-lg p-4">
                                <label htmlFor="repetirSemanas" data-dica="Cria cópias deste freela nas próximas semanas ou nos próximos meses." className="block font-semibold text-gray-900 mb-2">🔁 Repetir</label>
                                <div className="grid grid-cols-2 gap-1 bg-white border border-purple-200 p-1 rounded-lg mb-2">
                                    <button type="button" onClick={() => setRepetirTipo('semanal')} aria-pressed={repetirTipo === 'semanal'} data-dica="Repete toda semana, no mesmo dia da semana." className={`py-2 rounded-md text-sm font-bold ${repetirTipo === 'semanal' ? 'bg-purple-600 text-white' : 'text-gray-600'}`}>Toda semana</button>
                                    <button type="button" onClick={() => setRepetirTipo('mensal')} aria-pressed={repetirTipo === 'mensal'} data-dica="Repete todo mês, no mesmo dia do mês. Bom para contratos fixos mensais." className={`py-2 rounded-md text-sm font-bold ${repetirTipo === 'mensal' ? 'bg-purple-600 text-white' : 'text-gray-600'}`}>Todo mês</button>
                                </div>
                                <select
                                    id="repetirSemanas"
                                    value={repetirSemanas}
                                    onChange={(e) => setRepetirSemanas(parseInt(e.target.value))}
                                    className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                                >
                                    <option value={0}>Não repetir</option>
                                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(n => (
                                        <option key={n} value={n}>+{n} {repetirTipo === 'mensal' ? (n > 1 ? 'meses' : 'mês') : `semana${n > 1 ? 's' : ''}`} ({n + 1} freelas no total)</option>
                                    ))}
                                </select>
                                <p className="text-xs text-gray-600 mt-1">
                                    {repetirTipo === 'mensal'
                                        ? 'Cria cópias nos próximos meses, no mesmo dia do mês (dia 31 cai no último dia do mês) e horário. O vencimento acompanha. Datas bloqueadas são puladas.'
                                        : 'Cria cópias nas próximas semanas, no mesmo dia e horário. Semanas em datas bloqueadas são puladas.'}
                                </p>
                            </div>
                        )}
                        </div>
                    </>
                )}

                {mostraCamposFreela && (!duasEtapas || etapa === 2) && (
                    <div className="bg-amber-50 border-2 border-amber-200 rounded-lg p-3 space-y-2">
                        <span data-dica="Guarda este freela como modelo. Na próxima vez, você escolhe o favorito e o formulário vem preenchido." className="block text-sm font-bold text-gray-900">⭐ Favorito</span>
                        <div className={`grid gap-1 bg-white border border-amber-200 p-1 rounded-lg ${favoritoUsado ? 'grid-cols-3' : 'grid-cols-2'}`}>
                            <button type="button" onClick={() => setSalvarFav('nao')} aria-pressed={salvarFav === 'nao'} data-dica="Salva só o freela, sem mexer nos favoritos." className={`py-2 rounded-md text-xs font-bold ${salvarFav === 'nao' ? 'bg-amber-500 text-white' : 'text-gray-600'}`}>Não salvar</button>
                            {favoritoUsado && (
                                <button type="button" onClick={() => setSalvarFav('atualizar')} aria-pressed={salvarFav === 'atualizar'} data-dica={`Grava os ajustes por cima do favorito "${favoritoUsado.nome}".`} className={`py-2 rounded-md text-xs font-bold ${salvarFav === 'atualizar' ? 'bg-amber-500 text-white' : 'text-gray-600'}`}>Salvar em cima</button>
                            )}
                            <button type="button" onClick={() => setSalvarFav('novo')} aria-pressed={salvarFav === 'novo'} data-dica="Cria um favorito novo com os dados deste freela." className={`py-2 rounded-md text-xs font-bold ${salvarFav === 'novo' ? 'bg-amber-500 text-white' : 'text-gray-600'}`}>{favoritoUsado ? 'Novo favorito' : 'Salvar como favorito'}</button>
                        </div>
                        {salvarFav === 'novo' && (
                            <div data-dica="Nome curto para achar o favorito depois. Em branco, usa a descrição do freela.">
                                <label htmlFor="nomeFavorito" className={labelClass}>Nome do favorito</label>
                                <input type="text" id="nomeFavorito" value={nomeFav} onChange={(e) => setNomeFav(e.target.value)} maxLength={40} className={inputClass} placeholder={formData.descricao ? `Ex: ${formData.descricao}` : 'Ex: Sábado no Sartori'} />
                            </div>
                        )}
                        <p className="text-xs text-gray-600">
                            {salvarFav === 'atualizar' && favoritoUsado ? `Ao salvar, o favorito "${favoritoUsado.nome}" passa a ter estes dados.`
                                : salvarFav === 'novo' ? 'Ao salvar, este freela também vira um favorito: local, contratante, horário, cachê, despesas e sub.'
                                    : 'Para freelas que se repetem: mesmo local, mesmo contratante, mesmo cachê.'}
                        </p>
                    </div>
                )}

                <div ref={mensagemRef} className="space-y-4 empty:hidden">
                {erro && (
                    <div data-dica="Algo precisa ser corrigido antes de salvar." className="bg-red-50 border-2 border-red-300 text-red-800 rounded-lg p-3 text-sm font-medium" role="alert">
                        🚫 {erro}
                    </div>
                )}

                {aviso && (
                    <div className="bg-amber-50 border-2 border-amber-300 rounded-lg p-3 space-y-3" role="alert">
                        <p data-dica="Aviso do app: leia antes de decidir se continua." className="text-sm text-amber-900 font-medium">⚠️ {aviso}</p>
                        <button type="button" data-dica="Confirma e salva mesmo com o aviso acima." onClick={confirmarAviso} className="w-full bg-amber-500 text-white py-2.5 rounded-lg hover:bg-amber-600 transition-colors font-semibold">
                            Continuar mesmo assim
                        </button>
                    </div>
                )}
                </div>

                {/* As chaves (key) são necessárias: sem elas o React reaproveita o botão "Mais detalhes" como o
                    "Salvar" da etapa 2 no meio do clique, e o toque para avançar acaba salvando o freela. */}
                {duasEtapas ? (
                    <div className="grid grid-cols-2 gap-2 sticky bottom-0 z-10 -mx-6 px-6 py-3 bg-white border-t border-gray-200" style={{ marginBottom: '-1.5rem' }}>
                        {etapa === 1 ? (
                            <>
                                <button key="salvar-1" type="submit" data-dica="Grava este freela na sua agenda, com o que está preenchido." className="bg-blue-600 hover:bg-blue-700 text-white py-3 rounded-lg transition-colors font-semibold">{textoBotao}</button>
                                <button key="avancar" type="button" onClick={() => irParaEtapa(2)} data-dica="Vai para a segunda parte: vencimento, tipo, categoria, observações, despesas, sub, MEI, repetição e favorito." className="bg-gray-100 hover:bg-gray-200 text-gray-800 py-3 rounded-lg transition-colors font-semibold">Mais detalhes ›</button>
                            </>
                        ) : (
                            <>
                                <button key="voltar" type="button" onClick={() => irParaEtapa(1)} data-dica="Volta para a primeira parte, sem perder o que você preencheu." className="bg-gray-100 hover:bg-gray-200 text-gray-800 py-3 rounded-lg transition-colors font-semibold">‹ Voltar</button>
                                <button key="salvar-2" type="submit" data-dica="Grava este freela na sua agenda." className="bg-blue-600 hover:bg-blue-700 text-white py-3 rounded-lg transition-colors font-semibold">{textoBotao}</button>
                            </>
                        )}
                    </div>
                ) : (
                    <button
                        type="submit"
                        data-dica={festivalMode ? 'Grava este festival na sua agenda.' : 'Bloqueia as datas escolhidas na sua agenda.'}
                        className={`w-full text-white py-3 rounded-lg transition-colors font-medium ${festivalMode ? 'bg-violet-600 hover:bg-violet-700' : 'bg-gray-700 hover:bg-gray-800'}`}
                    >
                        {textoBotao}
                    </button>
                )}
            </form>
        </BaseModal>
    );
};

export default FreelaFormModal;
