import React, { useMemo, useState } from 'react';
import { Freela } from '../../types';
import BaseModal from './BaseModal';
import { nameKey } from '../../services/textService';
import {
    Perfil, TipoPerfil, AREAS, CONTEUDOS, MAX_FUNCAO,
    perfilVazio, sugerirAreas, normalizarFuncao, ehFuncaoNova, normalizarPerfil,
} from '../../services/perfilService';

interface PerfilModalProps {
    isOpen: boolean;
    onClose: () => void;
    perfil: Perfil | null;
    freelas: Freela[];
    onSave: (perfil: Perfil) => void;
    primeiroAcesso?: boolean; // convite na primeira entrada: mostra as boas-vindas e o "Agora não"
}

const TIPOS: { id: TipoPerfil; icone: string; titulo: string; desc: string }[] = [
    { id: 'freela', icone: '🎧', titulo: 'Freela', desc: 'Faço freelas e quero oportunidades da minha área' },
    { id: 'parceiro', icone: '🏢', titulo: 'Parceiro', desc: 'Contrato, ensino ou divulgo para o setor' },
];

const inputClass = 'w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent';
const labelClass = 'block text-sm font-medium text-gray-700 mb-1';
const chip = (ativo: boolean) =>
    `px-3 py-2 rounded-full border-2 text-sm font-semibold transition-colors ${ativo ? 'bg-purple-600 border-purple-600 text-white' : 'bg-white border-gray-300 text-gray-700'}`;

const PerfilModal: React.FC<PerfilModalProps> = ({ isOpen, onClose, perfil, freelas, onSave, primeiroAcesso = false }) => {
    const [p, setP] = useState<Perfil>(() => perfil || perfilVazio());
    const [novaFuncao, setNovaFuncao] = useState<Record<string, string>>({});
    const [erro, setErro] = useState<string | null>(null);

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
        onSave(normalizarPerfil(p));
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
                    <div className="bg-purple-50 border-2 border-purple-200 rounded-lg p-3 text-sm text-gray-700">
                        <strong>Novidade:</strong> conte como você atua. Vem aí o <strong>Mural do Freela</strong>, com cursos, vagas e freelas só da sua área.
                    </div>
                )}

                <div>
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

                <div className="grid grid-cols-2 gap-3">
                    <div>
                        <label htmlFor="perfilNome" className={labelClass}>Nome</label>
                        <input id="perfilNome" value={p.nome} onChange={(e) => alterar({ nome: e.target.value })} maxLength={60} className={inputClass} placeholder="Seu nome" />
                    </div>
                    <div>
                        <label htmlFor="perfilCidade" className={labelClass}>Cidade</label>
                        <input id="perfilCidade" value={p.cidade} onChange={(e) => alterar({ cidade: e.target.value })} maxLength={60} className={inputClass} placeholder="Ex: São Paulo" />
                    </div>
                </div>

                <div>
                    <span className={labelClass}>Áreas de atuação *</span>
                    {sugestoesFaltando.length > 0 && (
                        <div className="bg-blue-50 border-2 border-blue-200 rounded-lg p-3 mb-2 flex items-center gap-3">
                            <p className="flex-1 text-xs text-gray-700">
                                Pelos seus freelas: {textoSugestao}. São suas áreas?
                            </p>
                            <button type="button" onClick={usarSugestao} className="flex-shrink-0 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-3 py-2 rounded-lg">
                                Marcar
                            </button>
                        </div>
                    )}
                    <div className="flex flex-wrap gap-2">
                        {AREAS.map(a => (
                            <button key={a.id} type="button" onClick={() => alternarArea(a.id)} aria-pressed={p.areas.includes(a.id)} className={chip(p.areas.includes(a.id))}>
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
                            <span className="block text-sm font-bold text-gray-900 mb-2">{area.icone} Funções em {area.nome}</span>
                            <div className="flex flex-wrap gap-2">
                                {[...area.funcoes, ...novas].map(f => {
                                    const ativo = escolhidas.some(x => nameKey(x) === nameKey(f));
                                    return (
                                        <button key={f} type="button" onClick={() => alternarFuncao(area.id, f)} aria-pressed={ativo} className={chip(ativo)}>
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
                                    placeholder="Outra função"
                                    className="flex-1 min-w-0 p-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                                />
                                <button
                                    type="button"
                                    onClick={() => acrescentarFuncao(area.id)}
                                    disabled={!(novaFuncao[area.id] || '').trim()}
                                    className="flex-shrink-0 bg-purple-600 hover:bg-purple-700 text-white text-sm font-bold px-3 rounded-lg disabled:opacity-40"
                                >
                                    Adicionar
                                </button>
                            </div>
                        </div>
                    );
                })}

                <div>
                    <span className={labelClass}>O que você quer receber no Mural?</span>
                    <div className="flex flex-wrap gap-2">
                        {CONTEUDOS.map(c => (
                            <button key={c.id} type="button" onClick={() => alternarConteudo(c.id)} aria-pressed={p.conteudos.includes(c.id)} className={chip(p.conteudos.includes(c.id))}>
                                {c.label}
                            </button>
                        ))}
                    </div>
                </div>

                <p className="text-xs text-gray-500">
                    Por enquanto seu perfil fica salvo só neste aparelho. O Mural do Freela e a Rede de contatos ainda não estão disponíveis.
                </p>

                {erro && (
                    <div className="bg-red-50 border-2 border-red-300 text-red-800 rounded-lg p-3 text-sm font-medium" role="alert">🚫 {erro}</div>
                )}

                <div className="space-y-2">
                    <button type="button" onClick={salvar} className="w-full bg-purple-600 hover:bg-purple-700 text-white py-3 rounded-lg transition-colors font-semibold">
                        Salvar perfil
                    </button>
                    {primeiroAcesso && (
                        <button type="button" onClick={onClose} className="w-full bg-gray-100 hover:bg-gray-200 text-gray-700 py-2.5 rounded-lg transition-colors font-semibold">
                            Agora não
                        </button>
                    )}
                </div>
            </div>
        </BaseModal>
    );
};

export default PerfilModal;
