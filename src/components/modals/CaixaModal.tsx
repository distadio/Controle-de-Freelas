import React, { useMemo, useState } from 'react';
import BaseModal from './BaseModal';
import { Freela } from '../../types';
import { brl, mascararValor, textoDoValor, valorDoTexto } from '../../services/formatoService';
import { hojeLocal } from '../../services/statusService';
import {
    CustoFixo, GastoAvulso, CUSTOS_COMUNS, custoNoMes, equilibrio, mediaPorFreela, mesDe, normalizarCusto, projecao, resumoDoMes, somarMeses,
} from '../../services/caixaService';

interface CaixaModalProps {
    isOpen: boolean;
    onClose: () => void;
    freelas: Freela[];
    custos: CustoFixo[];
    setCustos: (v: CustoFixo[] | ((p: CustoFixo[]) => CustoFixo[])) => void;
    gastos: GastoAvulso[];
    setGastos: (v: GastoAvulso[] | ((p: GastoAvulso[]) => GastoAvulso[])) => void;
    meta: number;
    setMeta: (v: number) => void;
    showToast: (message: string, type?: 'success' | 'error') => void;
}

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const nomeDoMes = (mes: string, curto = false) => `${curto ? MESES[parseInt(mes.slice(5)) - 1].slice(0, 3) : MESES[parseInt(mes.slice(5)) - 1]} ${curto ? mes.slice(2, 4) : mes.slice(0, 4)}`;
const inputClass = 'w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent';
const labelClass = 'block text-sm font-medium text-gray-700 mb-1';

const Linha: React.FC<{ rotulo: string; valor: number; dica: string; sinal?: '+' | '-' }> = ({ rotulo, valor, dica, sinal }) => (
    <div data-dica={dica} className="flex justify-between text-sm py-1">
        <span className="text-gray-700">{rotulo}</span>
        <span className={`font-semibold ${sinal === '+' ? 'text-emerald-700' : sinal === '-' ? 'text-red-600' : 'text-gray-900'}`}>{sinal === '-' && valor > 0 ? '− ' : ''}{brl(valor)}</span>
    </div>
);

const FORM_VAZIO = { nome: '', valor: '', periodo: 'mensal' as 'mensal' | 'anual', dia: '' };

const CaixaModal: React.FC<CaixaModalProps> = ({ isOpen, onClose, freelas, custos, setCustos, gastos, setGastos, meta, setMeta, showToast }) => {
    const mesAtual = mesDe(hojeLocal());
    const [mes, setMes] = useState(mesAtual);
    const [form, setForm] = useState<{ id?: string; nome: string; valor: string; periodo: 'mensal' | 'anual'; dia: string } | null>(null);
    const [avulso, setAvulso] = useState<{ descricao: string; valor: string } | null>(null);
    const [metaTexto, setMetaTexto] = useState(textoDoValor(meta));
    const [removendo, setRemovendo] = useState<string | null>(null);

    const r = useMemo(() => resumoDoMes(freelas, custos, gastos, mes), [freelas, custos, gastos, mes]);
    const media = useMemo(() => mediaPorFreela(freelas, mesAtual), [freelas, mesAtual]);
    const eq = equilibrio(r, meta, media.media);
    const proximos = useMemo(() => projecao(freelas, custos, gastos, somarMeses(mes, 1), 3), [freelas, custos, gastos, mes]);
    const ativos = custos.filter(c => custoNoMes(c, mes) > 0).sort((a, b) => custoNoMes(b, mes) - custoNoMes(a, mes));
    const encerrados = custos.filter(c => c.fim && c.fim < mes);
    const doMes = gastos.filter(g => mesDe(g.data) === mes).sort((a, b) => b.data.localeCompare(a.data));
    const futuro = mes > mesAtual;

    const salvarCusto = () => {
        if (!form) return;
        const antigo = custos.find(c => c.id === form.id);
        const novo = normalizarCusto({ ...antigo, id: form.id, nome: form.nome, valor: valorDoTexto(form.valor), periodo: form.periodo, dia: parseInt(form.dia) || null }, mes < mesAtual ? mes : mesAtual);
        if (!novo) return showToast('Informe o nome e o valor do custo.', 'error');
        setCustos(prev => (antigo ? prev.map(c => (c.id === novo.id ? novo : c)) : [...prev, novo]));
        setForm(null);
        showToast(antigo ? 'Custo atualizado.' : 'Custo fixo adicionado.');
    };

    // Encerrar guarda o histórico: o custo para de contar a partir do mês seguinte ao que está na tela
    const encerrar = (c: CustoFixo) => {
        const fim = somarMeses(mes, -1);
        if (fim < c.inicio) setCustos(prev => prev.filter(x => x.id !== c.id));
        else setCustos(prev => prev.map(x => (x.id === c.id ? { ...x, fim, updated_at: new Date().toISOString() } : x)));
        setRemovendo(null);
        showToast(fim < c.inicio ? 'Custo removido.' : `"${c.nome}" deixa de contar a partir de ${nomeDoMes(mes).toLowerCase()}.`);
    };

    const salvarAvulso = () => {
        if (!avulso) return;
        const valor = valorDoTexto(avulso.valor);
        const descricao = avulso.descricao.trim().slice(0, 60);
        if (!descricao || !(valor > 0)) return showToast('Informe o que foi e o valor.', 'error');
        const data = mes === mesAtual ? hojeLocal() : `${mes}-01`;
        setGastos(prev => [...prev, { id: `ga_${Date.now()}`, descricao, valor, data, updated_at: new Date().toISOString() }]);
        setAvulso(null);
        showToast('Gasto lançado.');
    };

    const gravarMeta = () => {
        const v = valorDoTexto(metaTexto);
        if (v !== meta) { setMeta(v); showToast(v > 0 ? 'Retirada mensal atualizada.' : 'Retirada mensal removida.'); }
    };

    const corSaldo = (v: number) => (v > 0 ? 'text-emerald-700' : v < 0 ? 'text-red-600' : 'text-gray-900');
    const maiorBarra = Math.max(1, ...proximos.map(p => Math.max(p.entra, p.sai)));

    return (
        <BaseModal isOpen={isOpen} onClose={onClose} title="Meu caixa" titleIcon="💰" maxWidth="sm:max-w-3xl" applyPhoneAspectRatio={false}>
            <div className="p-4 space-y-3 bg-gray-50 min-h-full">
                <div className="flex items-center justify-between bg-white rounded-xl shadow-sm px-2 py-1.5">
                    <button type="button" onClick={() => setMes(somarMeses(mes, -1))} aria-label="Mês anterior" data-dica="Mostra o caixa do mês anterior." className="w-10 h-10 rounded-full hover:bg-gray-100 text-xl font-bold text-gray-700">‹</button>
                    <div className="text-center">
                        <p className="text-base font-black text-gray-900">{nomeDoMes(mes)}</p>
                        {mes !== mesAtual && <button type="button" onClick={() => setMes(mesAtual)} data-dica="Volta para o mês em que estamos." className="text-[11px] font-semibold text-indigo-600 underline">voltar para este mês</button>}
                    </div>
                    <button type="button" onClick={() => setMes(somarMeses(mes, 1))} aria-label="Próximo mês" data-dica="Mostra o caixa do próximo mês." className="w-10 h-10 rounded-full hover:bg-gray-100 text-xl font-bold text-gray-700">›</button>
                </div>

                {/* Saldo do mês */}
                <section className="bg-white rounded-xl shadow-sm p-4">
                    <div className="flex items-end justify-between gap-3">
                        <div data-dica="O que entrou menos o que saiu neste mês, até agora.">
                            <p className="text-[11px] uppercase tracking-wide text-gray-500">{futuro ? 'Saldo previsto' : 'Saldo do mês'}</p>
                            <p className={`text-3xl font-black leading-tight ${corSaldo(futuro ? r.previsto : r.saldo)}`}>{brl(futuro ? r.previsto : r.saldo)}</p>
                        </div>
                        {!futuro && r.aReceber > 0 && (
                            <div data-dica="Como fica o saldo se tudo o que vence neste mês for pago." className="text-right">
                                <p className="text-[11px] uppercase tracking-wide text-gray-500">Se receber tudo</p>
                                <p className={`text-lg font-black ${corSaldo(r.previsto)}`}>{brl(r.previsto)}</p>
                            </div>
                        )}
                    </div>
                    <div className="mt-3 pt-2 border-t border-gray-100 divide-y divide-gray-50">
                        <Linha rotulo="Entrou dos freelas" valor={r.entrou} sinal="+" dica="Pagamentos que você recebeu neste mês, pela data em que entraram." />
                        {r.aReceber > 0 && <Linha rotulo="Ainda a receber neste mês" valor={r.aReceber} dica="Freelas que vencem neste mês e ainda não foram pagos." />}
                        <Linha rotulo="Custos fixos" valor={r.fixos} sinal="-" dica="Soma dos custos fixos que contam neste mês. Os anuais entram como 1/12." />
                        {r.avulsos > 0 && <Linha rotulo="Gastos avulsos" valor={r.avulsos} sinal="-" dica="Gastos lançados à mão neste mês, logo abaixo." />}
                        {r.despesasFreelas > 0 && <Linha rotulo="Despesas dos freelas" valor={r.despesasFreelas} sinal="-" dica="Transporte, alimentação e outros gastos lançados dentro dos freelas deste mês." />}
                        {r.subs > 0 && <Linha rotulo="Pago a substitutos" valor={r.subs} sinal="-" dica="Repasses que você pagou a subs neste mês." />}
                    </div>
                </section>

                {/* Ponto de equilíbrio */}
                <section className="bg-white rounded-xl shadow-sm p-4 space-y-3">
                    <div className="flex items-baseline justify-between gap-2">
                        <h3 className="text-sm font-black text-gray-900">🎯 Quanto preciso fazer no mês</h3>
                        <p className="text-lg font-black text-gray-900">{brl(eq.necessario)}</p>
                    </div>
                    {eq.necessario === 0 ? (
                        <p className="text-sm text-gray-600">Cadastre seus custos fixos e, se quiser, quanto pretende tirar para você. O app mostra quanto precisa entrar no mês e quantos freelas isso representa.</p>
                    ) : (
                        <>
                            <div data-dica="Quanto do necessário já está garantido: o que entrou mais o que vence neste mês, sem subs e despesas dos freelas.">
                                <div className="h-3 rounded-full bg-gray-200 overflow-hidden"><div className={`h-full ${eq.percentual >= 100 ? 'bg-emerald-500' : eq.percentual >= 60 ? 'bg-yellow-400' : 'bg-red-500'}`} style={{ width: `${eq.percentual}%` }} /></div>
                                <p className="mt-1 text-xs text-gray-700">
                                    {eq.falta === 0
                                        ? <strong className="text-emerald-700">Mês coberto. Sobra {brl(eq.coberto - eq.necessario)} além do necessário.</strong>
                                        : <>Garantido <strong>{brl(eq.coberto)}</strong> ({eq.percentual}%). Faltam <strong className="text-red-600">{brl(eq.falta)}</strong>{eq.faltamFreelas ? <> — cerca de <strong>{eq.faltamFreelas} freela{eq.faltamFreelas > 1 ? 's' : ''}</strong> como os seus.</> : '.'}</>}
                                </p>
                            </div>
                            {eq.freelas !== null && <p data-dica="Calculado com o que sobrou, em média, de cada freela seu nos últimos 6 meses, já sem sub e despesas." className="text-xs text-gray-600">Na sua média de <strong>{brl(media.media)}</strong> por freela ({media.quantos} nos últimos 6 meses), o mês se paga com <strong>{eq.freelas} freela{eq.freelas > 1 ? 's' : ''}</strong>.</p>}
                        </>
                    )}
                    <div data-dica="Quanto você quer tirar para você todo mês, além de pagar os custos. Entra na conta do quanto precisa fazer.">
                        <label htmlFor="caixaMeta" className={labelClass}>Quanto quero tirar por mês <span className="text-gray-400 font-normal">(opcional)</span></label>
                        <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 text-sm">R$</span>
                            <input id="caixaMeta" type="text" inputMode="decimal" autoComplete="off" value={metaTexto} onChange={(e) => setMetaTexto(mascararValor(e.target.value, metaTexto))} onBlur={gravarMeta} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} className={`${inputClass} pl-11`} placeholder="0,00" />
                        </div>
                    </div>
                </section>

                {/* Custos fixos */}
                <section className="bg-white rounded-xl shadow-sm p-4 space-y-2">
                    <div className="flex items-baseline justify-between gap-2">
                        <h3 className="text-sm font-black text-gray-900">📌 Custos fixos</h3>
                        <p className="text-sm font-bold text-gray-900">{brl(r.fixos)} <span className="font-normal text-gray-500">/ mês</span></p>
                    </div>
                    {ativos.length === 0 && !form && <p className="text-sm text-gray-600">O que você paga todo mês para trabalhar: internet, celular, DAS, assinaturas, aluguel, parcela de equipamento.</p>}
                    <ul className="divide-y divide-gray-100">
                        {ativos.map(c => (
                            <li key={c.id} className="py-2 flex items-center gap-2">
                                <div className="flex-1 min-w-0">
                                    <p className="text-sm font-semibold text-gray-900 truncate">{c.nome}</p>
                                    <p className="text-[11px] text-gray-500">{c.periodo === 'anual' ? `${brl(c.valor)} por ano` : 'todo mês'}{c.dia ? ` • vence dia ${c.dia}` : ''}</p>
                                </div>
                                <span className="text-sm font-bold text-gray-900">{brl(custoNoMes(c, mes))}</span>
                                {removendo === c.id ? (
                                    <button type="button" onClick={() => encerrar(c)} onBlur={() => setRemovendo(null)} data-dica="Confirma: este custo deixa de contar a partir do mês que está na tela. Os meses anteriores continuam como estavam." className="text-xs font-semibold bg-red-600 text-white rounded px-2 py-1.5">Confirmar</button>
                                ) : (
                                    <>
                                        <button type="button" onClick={() => setForm({ id: c.id, nome: c.nome, valor: textoDoValor(c.valor), periodo: c.periodo, dia: c.dia ? String(c.dia) : '' })} aria-label={`Editar ${c.nome}`} data-dica="Muda o nome, o valor ou o dia do vencimento." className="text-gray-500 hover:text-indigo-600 px-1.5 py-1">✏️</button>
                                        <button type="button" onClick={() => setRemovendo(c.id)} aria-label={`Encerrar ${c.nome}`} data-dica="Cancelei este custo: ele deixa de contar a partir do mês que está na tela." className="text-gray-400 hover:text-red-600 text-lg leading-none px-1.5">×</button>
                                    </>
                                )}
                            </li>
                        ))}
                    </ul>
                    {form ? (
                        <div className="border-2 border-indigo-200 rounded-lg p-3 space-y-3">
                            <div data-dica="O que é este custo. Toque numa sugestão ou escreva.">
                                <label htmlFor="cfNome" className={labelClass}>Custo *</label>
                                <input id="cfNome" value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} maxLength={40} className={inputClass} placeholder="Ex.: Internet" />
                                {!form.id && <div className="mt-2 flex flex-wrap gap-1.5">{CUSTOS_COMUNS.filter(n => !custos.some(c => c.nome === n && !c.fim)).map(n => <button key={n} type="button" onClick={() => setForm({ ...form, nome: n })} data-dica={`Preenche o nome com "${n}".`} className={`text-xs rounded-full px-2.5 py-1 border ${form.nome === n ? 'bg-indigo-600 border-indigo-600 text-white' : 'bg-white border-gray-300 text-gray-700'}`}>{n}</button>)}</div>}
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div data-dica="Quanto custa. Se for anual, ponha o valor do ano inteiro.">
                                    <label htmlFor="cfValor" className={labelClass}>Valor (R$) *</label>
                                    <input id="cfValor" type="text" inputMode="decimal" autoComplete="off" value={form.valor} onChange={(e) => setForm({ ...form, valor: mascararValor(e.target.value, form.valor) })} className={inputClass} placeholder="0,00" />
                                </div>
                                <div data-dica="Dia do mês em que costuma vencer. Só para você lembrar.">
                                    <label htmlFor="cfDia" className={labelClass}>Vence dia</label>
                                    <input id="cfDia" type="number" inputMode="numeric" min="1" max="31" value={form.dia} onChange={(e) => setForm({ ...form, dia: e.target.value })} className={inputClass} placeholder="opcional" />
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-2" role="group" aria-label="De quanto em quanto tempo">
                                <button type="button" onClick={() => setForm({ ...form, periodo: 'mensal' })} aria-pressed={form.periodo === 'mensal'} data-dica="Você paga este valor todo mês." className={`py-2 rounded-lg border-2 text-sm font-semibold ${form.periodo === 'mensal' ? 'bg-indigo-600 border-indigo-600 text-white' : 'bg-white border-gray-300 text-gray-700'}`}>Todo mês</button>
                                <button type="button" onClick={() => setForm({ ...form, periodo: 'anual' })} aria-pressed={form.periodo === 'anual'} data-dica="Você paga uma vez por ano. O app divide por 12 para mostrar quanto reservar por mês." className={`py-2 rounded-lg border-2 text-sm font-semibold ${form.periodo === 'anual' ? 'bg-indigo-600 border-indigo-600 text-white' : 'bg-white border-gray-300 text-gray-700'}`}>Uma vez por ano</button>
                            </div>
                            {form.periodo === 'anual' && valorDoTexto(form.valor) > 0 && <p className="text-xs text-gray-600">Entra no mês como {brl(valorDoTexto(form.valor) / 12)}: é o que você precisa reservar.</p>}
                            <div className="grid grid-cols-2 gap-2">
                                <button type="button" onClick={salvarCusto} data-dica="Grava este custo fixo." className="bg-indigo-600 text-white py-2.5 rounded-lg text-sm font-semibold">{form.id ? 'Salvar' : 'Adicionar'}</button>
                                <button type="button" onClick={() => setForm(null)} data-dica="Volta sem gravar." className="bg-gray-100 text-gray-700 py-2.5 rounded-lg text-sm font-semibold">Cancelar</button>
                            </div>
                        </div>
                    ) : (
                        <button type="button" onClick={() => setForm({ ...FORM_VAZIO })} data-dica="Cadastra algo que você paga todo mês ou todo ano para trabalhar." className="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-2.5 rounded-lg text-sm font-semibold">+ Adicionar custo fixo</button>
                    )}
                    {encerrados.length > 0 && <p className="text-[11px] text-gray-500">Encerrados antes deste mês: {encerrados.map(c => c.nome).join(', ')}.</p>}
                </section>

                {/* Gastos avulsos */}
                <section className="bg-white rounded-xl shadow-sm p-4 space-y-2">
                    <div className="flex items-baseline justify-between gap-2">
                        <h3 className="text-sm font-black text-gray-900">🧾 Gastos avulsos de {nomeDoMes(mes).split(' ')[0].toLowerCase()}</h3>
                        <p className="text-sm font-bold text-gray-900">{brl(r.avulsos)}</p>
                    </div>
                    {doMes.length === 0 && !avulso && <p className="text-sm text-gray-600">Compras e gastos do trabalho que não se repetem: um cabo, um conserto, um curso. Gasto de um freela específico vai dentro do freela.</p>}
                    <ul className="divide-y divide-gray-100">
                        {doMes.map(g => (
                            <li key={g.id} className="py-2 flex items-center gap-2">
                                <p className="flex-1 min-w-0 text-sm text-gray-900 truncate">{g.descricao} <span className="text-[11px] text-gray-500">• {g.data.slice(8, 10)}/{g.data.slice(5, 7)}</span></p>
                                <span className="text-sm font-bold text-gray-900">{brl(g.valor)}</span>
                                <button type="button" onClick={() => { setGastos(prev => prev.filter(x => x.id !== g.id)); showToast('Gasto apagado.'); }} aria-label={`Apagar ${g.descricao}`} data-dica="Apaga este gasto." className="text-gray-400 hover:text-red-600 text-lg leading-none px-1.5">×</button>
                            </li>
                        ))}
                    </ul>
                    {avulso ? (
                        <div className="border-2 border-indigo-200 rounded-lg p-3 space-y-2">
                            <div className="grid grid-cols-[1fr_7.5rem] gap-2">
                                <input value={avulso.descricao} onChange={(e) => setAvulso({ ...avulso, descricao: e.target.value })} maxLength={60} aria-label="O que foi" data-dica="O que você comprou ou pagou." className={inputClass} placeholder="O que foi" />
                                <input type="text" inputMode="decimal" autoComplete="off" value={avulso.valor} onChange={(e) => setAvulso({ ...avulso, valor: mascararValor(e.target.value, avulso.valor) })} aria-label="Valor do gasto em reais" data-dica="Quanto custou." className={inputClass} placeholder="R$ 0,00" />
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                                <button type="button" onClick={salvarAvulso} data-dica="Lança este gasto no mês que está na tela." className="bg-indigo-600 text-white py-2.5 rounded-lg text-sm font-semibold">Lançar</button>
                                <button type="button" onClick={() => setAvulso(null)} data-dica="Volta sem lançar." className="bg-gray-100 text-gray-700 py-2.5 rounded-lg text-sm font-semibold">Cancelar</button>
                            </div>
                        </div>
                    ) : (
                        <button type="button" onClick={() => setAvulso({ descricao: '', valor: '' })} data-dica="Lança um gasto do trabalho que não se repete todo mês." className="w-full bg-white border border-gray-300 text-gray-800 py-2.5 rounded-lg text-sm font-semibold">+ Lançar gasto</button>
                    )}
                </section>

                {/* Próximos meses */}
                <section className="bg-white rounded-xl shadow-sm p-4 space-y-2">
                    <h3 className="text-sm font-black text-gray-900">🔭 Próximos meses</h3>
                    <div className="grid grid-cols-3 gap-2">
                        {proximos.map(p => (
                            <button key={p.mes} type="button" onClick={() => setMes(p.mes)} data-dica={`${nomeDoMes(p.mes)}: ${brl(p.entra)} já combinados para entrar, ${brl(p.sai)} de custos. Toque para abrir o mês.`} className="bg-gray-50 rounded-lg p-2 text-left">
                                <p className="text-[11px] font-bold uppercase text-gray-500">{nomeDoMes(p.mes, true)}</p>
                                <div className="mt-1 flex items-end gap-1 h-10" aria-hidden="true">
                                    <span className="flex-1 bg-emerald-400 rounded-t" style={{ height: `${Math.max(4, (p.entra / maiorBarra) * 100)}%` }} />
                                    <span className="flex-1 bg-red-400 rounded-t" style={{ height: `${Math.max(4, (p.sai / maiorBarra) * 100)}%` }} />
                                </div>
                                <p className={`mt-1 text-sm font-black ${corSaldo(p.saldo)}`}>{brl(p.saldo)}</p>
                            </button>
                        ))}
                    </div>
                    <p className="text-[11px] text-gray-500"><span className="inline-block w-2 h-2 bg-emerald-400 rounded-sm align-middle" /> já combinado para entrar <span className="inline-block w-2 h-2 bg-red-400 rounded-sm align-middle ml-2" /> custos conhecidos. Mês no vermelho pede mais freelas na agenda.</p>
                </section>

                <p className="text-[11px] text-gray-500 text-center">🔒 Seu caixa fica só no seu aparelho e no seu backup. Nada disto vai para o servidor.</p>
            </div>
        </BaseModal>
    );
};

export default CaixaModal;
