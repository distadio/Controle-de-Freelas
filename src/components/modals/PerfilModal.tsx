import React, { useMemo, useState } from 'react';
import { Freela } from '../../types';
import BaseModal from './BaseModal';
import EntrarNaConta from '../EntrarNaConta';
import { ehIphone } from '../../services/nativoService';
import { useConta } from '../../contexts/ContaContext';
import { nameKey } from '../../services/textService';
import { whatsappNumero } from '../../services/subService';
import {
    Perfil, TipoPerfil, AREAS, CONTEUDOS, MAX_FUNCAO, MAX_SOBRE, UFS, CATEGORIAS_DRT, CategoriaDrt, MAX_DRT, textoDrt,
    perfilVazio, sugerirAreas, normalizarFuncao, ehFuncaoNova, normalizarPerfil,
} from '../../services/perfilService';

interface PerfilModalProps {
    isOpen: boolean;
    onClose: () => void;
    perfil: Perfil | null;
    freelas: Freela[];
    onSave: (perfil: Perfil) => void;
    primeiroAcesso?: boolean; // convite na primeira entrada: mostra as boas-vindas e o "Agora não"
    onVerPublico?: (usuarioId: number) => void; // abre a página de perfil como os outros veem
}

const TIPOS: { id: TipoPerfil; icone: string; titulo: string; desc: string }[] = [
    { id: 'freela', icone: '🎧', titulo: 'Freela', desc: 'Faço freelas e quero oportunidades da minha área' },
    { id: 'parceiro', icone: '🏢', titulo: 'Parceiro', desc: 'Contrato, ensino ou divulgo para o setor' },
];

const inputClass = 'w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent';
const labelClass = 'block text-sm font-medium text-gray-700 mb-1';
const chip = (ativo: boolean) =>
    `px-3 py-2 rounded-full border-2 text-sm font-semibold transition-colors ${ativo ? 'bg-purple-600 border-purple-600 text-white' : 'bg-white border-gray-300 text-gray-700'}`;

const PerfilModal: React.FC<PerfilModalProps> = ({ isOpen, onClose, perfil, freelas, onSave, primeiroAcesso = false, onVerPublico }) => {
    const [p, setP] = useState<Perfil>(() => perfil || perfilVazio());
    const [novaFuncao, setNovaFuncao] = useState<Record<string, string>>({});
    const [desfazerApple, setDesfazerApple] = useState(false); // conta excluída, mas a Apple não confirmou o desligamento
    const [erro, setErro] = useState<string | null>(null);
    const [confirmandoExcluir, setConfirmandoExcluir] = useState(false);
    const conta = useConta();

    const sugestoes = useMemo(() => sugerirAreas(freelas), [freelas]);
    const sugestoesFaltando = sugestoes.filter(s => !p.areas.includes(s.area.id));

    const alterar = (patch: Partial<Perfil>) => {
        setErro(null);
        setP(prev => ({ ...prev, ...patch }));
    };

    const alternarTipo = (t: TipoPerfil) => {
        const tem = p.tipos.includes(t);
        if (tem && p.tipos.length === 1) return; // pelo menos um perfil
        alterar({ tipos: tem ? p.tipos.filter(x => x !== t) : [...p.tipos, t] });
    };

    const alternarArea = (id: string) =>
        alterar({ areas: p.areas.includes(id) ? p.areas.filter(a => a !== id) : [...p.areas, id] });

    const alternarFuncao = (areaId: string, nome: string) => {
        const atuais = p.funcoes[areaId] || [];
        const tem = atuais.some(f => nameKey(f) === nameKey(nome));
        alterar({ funcoes: { ...p.funcoes, [areaId]: tem ? atuais.filter(f => nameKey(f) !== nameKey(nome)) : [...atuais, nome] } });
    };

    const acrescentarFuncao = (areaId: string) => {
        const area = AREAS.find(a => a.id === areaId);
        if (!area) return;
        const nome = normalizarFuncao(area, novaFuncao[areaId] || '');
        if (!nome) return;
        const atuais = p.funcoes[areaId] || [];
        if (!atuais.some(f => nameKey(f) === nameKey(nome))) {
            alterar({ funcoes: { ...p.funcoes, [areaId]: [...atuais, nome] } });
        }
        setNovaFuncao(prev => ({ ...prev, [areaId]: '' }));
    };

    const alternarConteudo = (id: string) =>
        alterar({ conteudos: p.conteudos.includes(id) ? p.conteudos.filter(c => c !== id) : [...p.conteudos, id] });

    const usarSugestao = () => alterar({ areas: [...p.areas, ...sugestoesFaltando.map(s => s.area.id)] });

    const salvar = () => {
        if (p.areas.length === 0) {
            setErro('Escolha pelo menos uma área de atuação.');
            return;
        }
        if (conta.usuario && p.visivel && !p.nome.trim()) {
            setErro('Para aparecer na Rede de contatos, preencha seu nome.');
            return;
        }
        if (conta.usuario && p.whatsapp && !whatsappNumero(p.whatsapp)) {
            setErro('WhatsApp inválido. Use o número com DDD, ex.: 11 99999-0000.');
            return;
        }
        onSave(normalizarPerfil(p));
    };

    // Entrou agora e o servidor já tinha um perfil desta conta (outro aparelho): usa ele
    // se este aparelho ainda não tinha perfil salvo.
    const aoEntrar = (doServidor: Perfil | null) => {
        if (doServidor && !perfil) setP({ ...perfilVazio(), ...doServidor });
    };

    const excluirConta = async () => {
        const { ok, faltaApple } = await conta.excluir();
        setConfirmandoExcluir(false);
        setDesfazerApple(!!faltaApple);
        setErro(ok ? null : 'Não foi possível excluir a conta agora. Verifique a internet e tente de novo.');
    };

    // O texto lista exatamente as áreas que o botão "Marcar" vai marcar
    const itensSugestao = sugestoesFaltando.map(s => `${s.count} de ${s.area.nome}`);
    const textoSugestao = itensSugestao.length <= 1
        ? itensSugestao.join('')
        : `${itensSugestao.slice(0, -1).join(', ')} e ${itensSugestao[itensSugestao.length - 1]}`;

    return (
        <BaseModal isOpen={isOpen} onClose={onClose} title="Meu perfil" titleIcon="👤" headerGradient="from-purple-600 to-indigo-600" applyPhoneAspectRatio={false}>
            <div className="p-5 space-y-5">
                {primeiroAcesso && (
                    <div data-dica="Convite para você contar como atua e receber só o que for da sua área." className="bg-purple-50 border-2 border-purple-200 rounded-lg p-3 text-sm text-gray-700">
                        <strong>Novidade:</strong> conte como você atua. Vem aí o <strong>Mural do Freela</strong>, com cursos, vagas e freelas só da sua área.
                    </div>
                )}

                {/* Entrar vem primeiro: quem já tem conta recebe o perfil preenchido e não digita nada à toa */}
                {conta.disponivel && !conta.usuario && (
                    <EntrarNaConta onEntrou={aoEntrar} motivo={ehIphone() ? 'Comece por aqui. Se você já tem conta, seu perfil vem preenchido; se não tem, ela é criada agora.' : 'Comece por aqui. Se você já tem conta, seu perfil vem preenchido; se não tem, ela é criada agora e o mesmo login já liga o backup no seu Google Drive.'} />
                )}

                <div data-dica="Diz se você faz freelas, se contrata e divulga para o setor, ou os dois.">
                    <span className={labelClass}>Como você usa o app?</span>
                    <div className="grid grid-cols-2 gap-2">
                        {TIPOS.map(t => {
                            const ativo = p.tipos.includes(t.id);
                            return (
                                <button
                                    key={t.id}
                                    type="button"
                                    onClick={() => alternarTipo(t.id)}
                                    aria-pressed={ativo}
                                    data-dica={t.id === 'freela' ? (ativo ? 'Tira o perfil de freela. É preciso manter ao menos um perfil marcado.' : 'Marca que você faz freelas e quer oportunidades da sua área.') : (ativo ? 'Tira o perfil de parceiro. É preciso manter ao menos um perfil marcado.' : 'Marca que você contrata, ensina ou divulga para o setor.')}
                                    className={`p-3 rounded-xl border-2 text-left transition-colors ${ativo ? 'border-purple-600 bg-purple-50' : 'border-gray-200 bg-white'}`}
                                >
                                    <div className="text-2xl">{t.icone}</div>
                                    <div className="text-sm font-bold text-gray-900 mt-1">{t.titulo}{ativo ? ' ✓' : ''}</div>
                                    <div className="text-xs text-gray-600 leading-snug mt-0.5">{t.desc}</div>
                                </button>
                            );
                        })}
                    </div>
                    <p className="text-xs text-gray-500 mt-1">Pode marcar os dois: quem faz freela também pode contratar.</p>
                </div>

                <div data-dica="Seu nome ou o da empresa. Aparece nos seus posts e na Rede de contatos.">
                    <label htmlFor="perfilNome" className={labelClass}>Nome</label>
                    <input id="perfilNome" value={p.nome} onChange={(e) => alterar({ nome: e.target.value })} maxLength={60} className={inputClass} placeholder="Seu nome ou o da empresa" />
                </div>
                <div className="grid grid-cols-[1fr_6rem] gap-3">
                    <div data-dica="Cidade onde você atua. Serve para o filtro Minha região no Mural.">
                        <label htmlFor="perfilCidade" className={labelClass}>Cidade</label>
                        <input id="perfilCidade" value={p.cidade} onChange={(e) => alterar({ cidade: e.target.value })} maxLength={60} className={inputClass} placeholder="Ex: São Paulo" />
                    </div>
                    <div data-dica="Estado onde você atua. Serve para o filtro Minha região no Mural.">
                        <label htmlFor="perfilUf" className={labelClass}>Estado</label>
                        <select id="perfilUf" value={p.uf || ''} onChange={(e) => alterar({ uf: e.target.value })} className={inputClass}>
                            <option value="">--</option>
                            {UFS.map(uf => <option key={uf} value={uf}>{uf}</option>)}
                        </select>
                    </div>
                </div>

                <div data-dica="Marque as áreas em que você trabalha. O Mural mostra só posts dessas áreas.">
                    <span className={labelClass}>Áreas de atuação *</span>
                    {sugestoesFaltando.length > 0 && (
                        <div data-dica="O app olhou os freelas que você já cadastrou e sugere estas áreas." className="bg-blue-50 border-2 border-blue-200 rounded-lg p-3 mb-2 flex items-center gap-3">
                            <p className="flex-1 text-xs text-gray-700">
                                Pelos seus freelas: {textoSugestao}. São suas áreas?
                            </p>
                            <button type="button" onClick={usarSugestao} data-dica="Marca de uma vez as áreas sugeridas pelos seus freelas." className="flex-shrink-0 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-3 py-2 rounded-lg">
                                Marcar
                            </button>
                        </div>
                    )}
                    <div className="flex flex-wrap gap-2">
                        {AREAS.map(a => (
                            <button key={a.id} type="button" onClick={() => alternarArea(a.id)} data-dica={p.areas.includes(a.id) ? `Tira ${a.nome} das suas áreas.` : `Marca que você atua em ${a.nome}.`} aria-pressed={p.areas.includes(a.id)} className={chip(p.areas.includes(a.id))}>
                                {a.icone} {a.nome}
                            </button>
                        ))}
                    </div>
                </div>

                {AREAS.filter(a => p.areas.includes(a.id)).map(area => {
                    const escolhidas = p.funcoes[area.id] || [];
                    const novas = escolhidas.filter(f => ehFuncaoNova(area, f));
                    return (
                        <div key={area.id} className="bg-gray-50 border border-gray-200 rounded-xl p-3">
                            <span data-dica="Funções que você exerce nesta área. Aparecem no seu perfil da Rede de contatos." className="block text-sm font-bold text-gray-900 mb-2">{area.icone} Funções em {area.nome}</span>
                            <div className="flex flex-wrap gap-2">
                                {[...area.funcoes, ...novas].map(f => {
                                    const ativo = escolhidas.some(x => nameKey(x) === nameKey(f));
                                    return (
                                        <button key={f} type="button" onClick={() => alternarFuncao(area.id, f)} data-dica={ativo ? `Tira ${f} das suas funções.` : `Marca que você atua como ${f}.`} aria-pressed={ativo} className={chip(ativo)}>
                                            {f}
                                        </button>
                                    );
                                })}
                            </div>
                            <div className="flex gap-2 mt-3">
                                <input
                                    value={novaFuncao[area.id] || ''}
                                    onChange={(e) => setNovaFuncao(prev => ({ ...prev, [area.id]: e.target.value }))}
                                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); acrescentarFuncao(area.id); } }}
                                    maxLength={MAX_FUNCAO}
                                    aria-label={`Outra função em ${area.nome}`}
                                    data-dica="Escreva uma função que não está na lista e toque em Adicionar ou aperte Enter."
                                    placeholder="Outra função"
                                    className="flex-1 min-w-0 p-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                                />
                                <button
                                    type="button"
                                    onClick={() => acrescentarFuncao(area.id)}
                                    disabled={!(novaFuncao[area.id] || '').trim()}
                                    data-dica="Junta a função digitada à sua lista de funções desta área."
                                    className="flex-shrink-0 bg-purple-600 hover:bg-purple-700 text-white text-sm font-bold px-3 rounded-lg disabled:opacity-40"
                                >
                                    Adicionar
                                </button>
                            </div>
                        </div>
                    );
                })}

                <div data-dica="Número de registro profissional de artista, técnico em espetáculos de diversões ou radialista. Algumas vagas exigem." className="bg-gray-50 border border-gray-200 rounded-xl p-3 space-y-3">
                    <div>
                        <span className="block text-sm font-bold text-gray-900">🪪 Registro profissional (DRT / SRTE) <span className="text-gray-400 font-normal">(opcional)</span></span>
                        <p className="text-xs text-gray-600 mt-0.5">Para artistas, técnicos em espetáculos de diversões e radialistas. Sai na sua fatura como responsável técnico e, com conta, no seu perfil. Algumas vagas só aceitam quem tem o registro.</p>
                    </div>
                    <div className="grid grid-cols-[1fr_6rem] gap-3">
                        <div data-dica="O número do seu registro, como está na carteira ou no certificado da SRTE (antiga DRT).">
                            <label htmlFor="perfilDrt" className={labelClass}>Número</label>
                            <input id="perfilDrt" value={p.drt || ''} onChange={(e) => alterar({ drt: e.target.value })} maxLength={MAX_DRT} autoCapitalize="characters" className={inputClass} placeholder="Ex: 12345" />
                        </div>
                        <div data-dica="Estado da Superintendência Regional do Trabalho (SRTE) que emitiu o registro.">
                            <label htmlFor="perfilDrtUf" className={labelClass}>Estado</label>
                            <select id="perfilDrtUf" value={p.drt_uf || ''} onChange={(e) => alterar({ drt_uf: e.target.value })} className={inputClass}>
                                <option value="">--</option>
                                {UFS.map(uf => <option key={uf} value={uf}>{uf}</option>)}
                            </select>
                        </div>
                    </div>
                    <div data-dica="Em qual categoria o seu registro foi feito.">
                        <span className={labelClass}>Categoria</span>
                        <div className="flex flex-wrap gap-2">
                            {CATEGORIAS_DRT.map(c => {
                                const ativo = p.drt_categoria === c.id;
                                return (
                                    <button key={c.id} type="button" onClick={() => alterar({ drt_categoria: ativo ? '' : c.id as CategoriaDrt })} aria-pressed={ativo} data-dica={ativo ? `Tira a categoria ${c.label}.` : `Marca que o seu registro é de ${c.label}.`} className={chip(ativo)}>
                                        {c.label}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                    {textoDrt(p) && <p data-dica="Como o registro vai aparecer no seu perfil e na fatura." className="text-xs text-gray-600">Vai aparecer assim: <strong>{textoDrt(p)}</strong></p>}
                </div>

                <div data-dica="Escolha os tipos de post que você quer ver no Mural.">
                    <span className={labelClass}>O que você quer receber no Mural?</span>
                    <div className="flex flex-wrap gap-2">
                        {CONTEUDOS.map(c => (
                            <button key={c.id} type="button" onClick={() => alternarConteudo(c.id)} data-dica={p.conteudos.includes(c.id) ? `Deixa de receber: ${c.label}.` : `Passa a receber no Mural: ${c.label}.`} aria-pressed={p.conteudos.includes(c.id)} className={chip(p.conteudos.includes(c.id))}>
                                {c.label}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="space-y-3">
                    <span data-dica="Entrar na conta permite publicar no Mural e fazer contatos. Seus freelas ficam só no aparelho." className="block text-sm font-bold text-gray-900">Conta e Rede de contatos</span>
                    {!conta.disponivel ? (
                        <p className="text-xs text-gray-500">
                            Seu perfil fica salvo neste aparelho. A conta (para publicar no Mural e fazer contatos) não está disponível no momento.
                        </p>
                    ) : !conta.usuario ? (
                        <p className="text-xs text-gray-500">Sem conta, seu perfil fica salvo só neste aparelho e você continua lendo o Mural normalmente. {ehIphone() ? 'Para entrar, use os botões no topo desta tela.' : 'Para entrar, use o botão "Entrar com Google" no topo desta tela.'}</p>
                    ) : (
                        <div className="bg-gray-50 border border-gray-200 rounded-xl p-3 space-y-3">
                            <div className="flex items-center gap-3">
                                {conta.usuario.foto
                                    ? <img src={conta.usuario.foto} alt="" className="w-9 h-9 rounded-full" referrerPolicy="no-referrer" />
                                    : <span className="w-9 h-9 rounded-full bg-purple-200 flex items-center justify-center text-lg">👤</span>}
                                <div className="flex-1 min-w-0">
                                    <p data-dica="Nome da conta conectada. O ✓ indica parceiro verificado pelo administrador." className="text-sm font-semibold text-gray-900 truncate">
                                        {conta.usuario.nome || 'Conta conectada'}{conta.usuario.papel === 'verificado' ? ' ✓' : ''}
                                    </p>
                                    <p className="text-xs text-gray-500">
                                        {conta.usuario.admin ? 'Administração' : conta.usuario.papel === 'verificado' ? 'Parceiro verificado' : 'Conta conectada'}
                                    </p>
                                </div>
                                <button type="button" onClick={() => conta.sair()} data-dica="Desconecta a conta neste aparelho. Seu perfil e seus freelas continuam aqui." className="text-xs font-semibold text-gray-700 bg-white border border-gray-300 px-3 py-2 rounded-lg">Sair</button>
                            </div>

                            <label data-dica="Marcado, outras pessoas do setor encontram você na Rede de contatos. Seu contato só aparece a quem você aceitar." className="flex items-start gap-3 cursor-pointer">
                                <input type="checkbox" checked={!!p.visivel} onChange={(e) => alterar({ visivel: e.target.checked })} className="mt-1 h-5 w-5 rounded text-purple-600 focus:ring-purple-500" />
                                <span>
                                    <span className="block text-sm font-semibold text-gray-900">Aparecer na Rede de contatos</span>
                                    <span className="block text-xs text-gray-600">Outras pessoas do setor encontram você pelo nome, cidade, área e função. Seu contato só aparece para quem você aceitar.</span>
                                </span>
                            </label>

                            {onVerPublico && <button type="button" onClick={() => onVerPublico(conta.usuario!.id)} data-dica="Mostra a sua página de perfil como os outros veem: áreas, funções, links, avaliações e trabalhos pelo app. Salve antes para ver as mudanças." className="w-full bg-white border border-gray-300 text-gray-800 py-2.5 rounded-lg text-sm font-semibold">👁 Ver minha página de perfil</button>}

                            <div data-dica="Uma frase sobre você, que aparece para quem vê seu perfil na Rede.">
                                <label htmlFor="perfilSobre" className={labelClass}>Sobre você <span className="text-gray-400 font-normal">(opcional)</span></label>
                                <textarea id="perfilSobre" value={p.sobre || ''} onChange={(e) => alterar({ sobre: e.target.value })} maxLength={MAX_SOBRE} rows={2} className={inputClass} placeholder="Ex: 10 anos de PA em shows e corporativos." />
                            </div>
                            <div data-dica="Seu número com DDD. Só os contatos que você aceitar conseguem ver.">
                                <label htmlFor="perfilWhats" className={labelClass}>WhatsApp <span className="text-gray-400 font-normal">(opcional)</span></label>
                                <input id="perfilWhats" type="tel" inputMode="tel" value={p.whatsapp || ''} onChange={(e) => alterar({ whatsapp: e.target.value })} maxLength={20} className={inputClass} placeholder="11 99999-0000" />
                                <p className="text-xs text-gray-500 mt-1">Só os contatos que você aceitar veem este número.</p>
                            </div>
                            <div data-dica="Endereço do seu perfil no LinkedIn. Aparece no seu cartão da Rede e para o anunciante quando você registra interesse numa vaga.">
                                <label htmlFor="perfilLinkedin" className={labelClass}>LinkedIn <span className="text-gray-400 font-normal">(opcional)</span></label>
                                <input id="perfilLinkedin" type="url" inputMode="url" autoCapitalize="none" value={p.linkedin || ''} onChange={(e) => alterar({ linkedin: e.target.value })} maxLength={150} className={inputClass} placeholder="linkedin.com/in/seu-nome" />
                            </div>
                            <div data-dica="Seu @ do Instagram, para mostrar seu trabalho. Aparece junto com o LinkedIn.">
                                <label htmlFor="perfilInstagram" className={labelClass}>Instagram <span className="text-gray-400 font-normal">(opcional)</span></label>
                                <input id="perfilInstagram" type="text" autoCapitalize="none" value={p.instagram || ''} onChange={(e) => alterar({ instagram: e.target.value })} maxLength={150} className={inputClass} placeholder="@seuperfil" />
                                <p className="text-xs text-gray-500 mt-1">LinkedIn e Instagram são públicos: aparecem no seu cartão da Rede e para quem recebe o seu "Tenho interesse".</p>
                            </div>
                            {conta.usuario.email_oculto ? (
                                <p data-dica="Você escolheu ocultar o e-mail ao entrar com a Apple. O app não mostra endereço nenhum aos seus contatos." className="text-xs text-gray-600">Seu e-mail está oculto pela Apple e não aparece para ninguém. Para os contatos aceitos falarem com você, preencha o WhatsApp.</p>
                            ) : <label data-dica="Marcado, os contatos que você aceitar também veem o e-mail da sua conta." className="flex items-center gap-3 cursor-pointer">
                                <input type="checkbox" checked={!!p.mostrar_email} onChange={(e) => alterar({ mostrar_email: e.target.checked })} className="h-5 w-5 rounded text-purple-600 focus:ring-purple-500" />
                                <span className="text-sm text-gray-700">Mostrar também meu e-mail aos contatos aceitos</span>
                            </label>}

                            {confirmandoExcluir ? (
                                <div className="bg-red-50 border-2 border-red-300 rounded-lg p-3 space-y-2">
                                    <p className="text-sm text-red-900">
                                        Excluir a conta apaga do servidor seu perfil, seus posts, a lista de interessados e seus contatos.
                                        <strong> Seus freelas não são afetados.</strong> Não dá para desfazer.
                                    </p>
                                    <div className="grid grid-cols-2 gap-2">
                                        <button type="button" onClick={excluirConta} data-dica="Apaga de vez do servidor seu perfil, posts e contatos. Seus freelas não são afetados." className="bg-red-600 hover:bg-red-700 text-white py-2 rounded-lg text-sm font-semibold">Excluir conta</button>
                                        <button type="button" onClick={() => setConfirmandoExcluir(false)} data-dica="Desiste de excluir. Sua conta continua como está." className="bg-white border border-gray-300 text-gray-700 py-2 rounded-lg text-sm font-semibold">Cancelar</button>
                                    </div>
                                </div>
                            ) : (
                                <button type="button" onClick={() => setConfirmandoExcluir(true)} data-dica="Pede para confirmar a exclusão da conta. Nada é apagado ainda." className="text-xs font-semibold text-red-600 underline">
                                    Excluir minha conta
                                </button>
                            )}
                        </div>
                    )}
                </div>

                {desfazerApple && (
                    <div className="bg-amber-50 border-2 border-amber-300 text-gray-800 rounded-lg p-3 text-sm" role="status">
                        <strong>Conta excluída.</strong> Falta só desligar o app da sua Conta Apple: em <strong>Ajustes › seu nome › Iniciar sessão com a Apple › Controle &amp; Freela</strong>, toque em <strong>Deixar de usar</strong>.
                    </div>
                )}

                {erro && (
                    <div className="bg-red-50 border-2 border-red-300 text-red-800 rounded-lg p-3 text-sm font-medium" role="alert">🚫 {erro}</div>
                )}

                <div className="space-y-2">
                    <button type="button" onClick={salvar} data-dica="Guarda seu perfil. Com conta conectada, ele também vai para o servidor." className="w-full bg-purple-600 hover:bg-purple-700 text-white py-3 rounded-lg transition-colors font-semibold">
                        Salvar perfil
                    </button>
                    {primeiroAcesso && (
                        <button type="button" onClick={onClose} data-dica="Fecha sem preencher agora. Você pode fazer isso depois, em Meu perfil." className="w-full bg-gray-100 hover:bg-gray-200 text-gray-700 py-2.5 rounded-lg transition-colors font-semibold">
                            Agora não
                        </button>
                    )}
                </div>
            </div>
        </BaseModal>
    );
};

export default PerfilModal;
