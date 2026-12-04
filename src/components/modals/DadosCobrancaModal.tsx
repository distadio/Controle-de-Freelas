import React, { useEffect, useState } from 'react';
import BaseModal from './BaseModal';
import MarcaEditor from '../MarcaEditor';
import { useLocalStorage } from '../../hooks/useLocalStorage';
import { PixConfig, TIPOS_CHAVE_PIX, validarChavePix } from '../../services/pixService';
import { Prestador, prestadorComDrt } from '../../services/invoiceService';
import { Perfil, UFS, MAX_DRT, limparDrt, textoDrt } from '../../services/perfilService';
import { Marca, MARCA_PADRAO } from '../../services/marcaService';

// O que se preenche uma vez e vale para todas as invoices: quem emite, a chave PIX e a aparência.
// Fica separado da criação da invoice para ela ter só o que muda de uma cobrança para outra.

export const CHAVE_PRESTADOR = 'controle_freelas_prestador';
export const CHAVE_PIX_PADRAO = 'controle_freelas_pix_padrao';
export const CHAVE_MARCA = 'controle_freelas_marca';
export const PRESTADOR_VAZIO: Prestador = { nome: '', documento: '', contato: '' };

export const pixVazio = (nome = ''): PixConfig => ({ tipo: 'telefone', chave: '', nome, cidade: 'São Paulo' });

// Erro da chave PIX como um todo (chave, favorecido e cidade), ou null se estiver completa
export const erroDoPix = (pix: PixConfig): string | null =>
    validarChavePix(pix.tipo, pix.chave)
    || (!pix.nome.trim() ? 'Informe o nome do favorecido do PIX.' : null)
    || (!pix.cidade.trim() ? 'Informe a cidade do favorecido do PIX.' : null);

export const resumoDoPix = (pix: PixConfig): string =>
    `${TIPOS_CHAVE_PIX.find(t => t.id === pix.tipo)?.label || 'Chave'}: ${pix.chave.trim()}`;

const inputClass = 'w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent text-sm';
const labelClass = 'block text-xs font-medium text-gray-700 mb-1';

// Campos da chave PIX, usados aqui e na troca de chave dentro de uma invoice
export const CamposPix: React.FC<{ pix: PixConfig; onChange: (pix: PixConfig) => void; prefixo: string }> = ({ pix, onChange, prefixo }) => (
    <div className="space-y-3">
        <div data-dica="Qual tipo de chave você cadastrou no banco: CPF ou CNPJ, celular, e-mail ou chave aleatória.">
            <label htmlFor={`${prefixo}Tipo`} className={labelClass}>Tipo de chave</label>
            <select id={`${prefixo}Tipo`} value={pix.tipo} onChange={(e) => onChange({ ...pix, tipo: e.target.value as PixConfig['tipo'] })} className={inputClass}>
                {TIPOS_CHAVE_PIX.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
        </div>
        <div data-dica="A chave PIX que recebe o pagamento. Ela vira o QR Code e o copia e cola do PDF.">
            <label htmlFor={`${prefixo}Chave`} className={labelClass}>Chave PIX</label>
            <input
                id={`${prefixo}Chave`}
                value={pix.chave}
                onChange={(e) => onChange({ ...pix, chave: e.target.value })}
                inputMode={pix.tipo === 'cpf_cnpj' || pix.tipo === 'telefone' ? 'numeric' : pix.tipo === 'email' ? 'email' : 'text'}
                className={inputClass}
                placeholder={TIPOS_CHAVE_PIX.find(t => t.id === pix.tipo)?.placeholder}
            />
        </div>
        <div className="grid grid-cols-2 gap-3">
            <div data-dica="Nome do titular da conta, como aparece no banco. O cliente vê esse nome ao pagar.">
                <label htmlFor={`${prefixo}Favorecido`} className={labelClass}>Favorecido</label>
                <input id={`${prefixo}Favorecido`} value={pix.nome} onChange={(e) => onChange({ ...pix, nome: e.target.value })} className={inputClass} placeholder="Titular da conta" />
            </div>
            <div data-dica="Cidade do titular da conta. O padrão do PIX exige essa informação no QR Code.">
                <label htmlFor={`${prefixo}Cidade`} className={labelClass}>Cidade</label>
                <input id={`${prefixo}Cidade`} value={pix.cidade} onChange={(e) => onChange({ ...pix, cidade: e.target.value })} className={inputClass} />
            </div>
        </div>
    </div>
);

interface DadosCobrancaModalProps {
    isOpen: boolean;
    onClose: () => void;
    aviso?: string | null; // por que a tela foi aberta (ex.: falta o nome para emitir)
}

const DadosCobrancaModal: React.FC<DadosCobrancaModalProps> = ({ isOpen, onClose, aviso }) => {
    const [prestadorSalvo, setPrestadorSalvo] = useLocalStorage<Prestador>(CHAVE_PRESTADOR, PRESTADOR_VAZIO);
    const [pixPadrao, setPixPadrao] = useLocalStorage<PixConfig | null>(CHAVE_PIX_PADRAO, null);
    // Logo e cor valem na hora (a prévia já mostra o resultado)
    const [marca, setMarca] = useLocalStorage<Marca>(CHAVE_MARCA, MARCA_PADRAO);

    const [perfilLocal] = useLocalStorage<Perfil | null>('controle_freelas_perfil', null);
    const [prestador, setPrestador] = useState<Prestador>(() => prestadorComDrt(prestadorSalvo, perfilLocal));
    const [usarPix, setUsarPix] = useState(!!pixPadrao);
    const [pix, setPix] = useState<PixConfig>(pixPadrao || pixVazio(prestadorSalvo.nome));
    const [erro, setErro] = useState<string | null>(null);

    useEffect(() => {
        if (!isOpen) return;
        setPrestador(prestadorComDrt(prestadorSalvo, perfilLocal));
        setUsarPix(!!pixPadrao);
        setPix(pixPadrao || pixVazio(prestadorSalvo.nome));
        setErro(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    const salvar = () => {
        if (!prestador.nome.trim()) return setErro('Informe seu nome ou o nome da sua empresa.');
        if (usarPix) {
            const e = erroDoPix({ ...pix, nome: pix.nome.trim() || prestador.nome.trim() });
            if (e) return setErro(e);
        }
        setPrestadorSalvo({
            nome: prestador.nome.trim(),
            documento: (prestador.documento || '').trim(),
            contato: (prestador.contato || '').trim(),
            drt: limparDrt(prestador.drt),
            drt_uf: limparDrt(prestador.drt) && prestador.drt_uf && UFS.includes(prestador.drt_uf) ? prestador.drt_uf : '',
        });
        setPixPadrao(usarPix ? { ...pix, chave: pix.chave.trim(), nome: pix.nome.trim() || prestador.nome.trim(), cidade: pix.cidade.trim() } : null);
        onClose();
    };

    return (
        <BaseModal isOpen={isOpen} onClose={onClose} title="Meus dados de cobrança" titleIcon="⚙️" maxWidth="sm:max-w-xl" applyPhoneAspectRatio={false}>
            <div className="p-4 space-y-4 bg-gray-50">
                <p className="text-xs text-gray-600" data-dica="Estes dados ficam guardados só neste aparelho e entram sozinhos em cada invoice nova.">
                    Preencha uma vez. Estes dados entram sozinhos em todas as suas invoices.
                </p>
                {aviso && (
                    <div className="bg-amber-50 border border-amber-300 text-amber-900 rounded-lg p-3 text-sm font-medium" role="status">{aviso}</div>
                )}

                {/* Quem emite */}
                <section className="bg-white rounded-xl shadow-sm p-4 space-y-3">
                    <h4 className="text-sm font-bold text-gray-900" data-dica="Quem está cobrando: aparece no bloco Prestador do PDF.">1. Quem emite</h4>
                    <div data-dica="Seu nome, nome artístico ou razão social. Sai em destaque no topo da invoice.">
                        <label htmlFor="dcNome" className={labelClass}>Nome ou empresa *</label>
                        <input id="dcNome" value={prestador.nome} onChange={(e) => setPrestador({ ...prestador, nome: e.target.value })} className={inputClass} placeholder="Ex: Carlos Menezes Áudio" />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div data-dica="Seu CPF ou o CNPJ do MEI. Opcional, mas muitas empresas pedem para lançar o pagamento.">
                            <label htmlFor="dcDoc" className={labelClass}>CPF / CNPJ</label>
                            <input id="dcDoc" value={prestador.documento || ''} onChange={(e) => setPrestador({ ...prestador, documento: e.target.value })} className={inputClass} placeholder="Opcional" />
                        </div>
                        <div data-dica="Telefone ou e-mail para o cliente tirar dúvidas sobre a cobrança.">
                            <label htmlFor="dcContato" className={labelClass}>Contato</label>
                            <input id="dcContato" value={prestador.contato || ''} onChange={(e) => setPrestador({ ...prestador, contato: e.target.value })} className={inputClass} placeholder="Telefone ou e-mail" />
                        </div>
                    </div>
                    <div className="grid grid-cols-[1fr_6rem] gap-3">
                        <div data-dica="Seu registro profissional de artista, técnico em espetáculos de diversões ou radialista (SRTE, antiga DRT). Sai no PDF como responsável técnico. Vem do Meu perfil.">
                            <label htmlFor="dcDrt" className={labelClass}>Registro profissional (DRT / SRTE)</label>
                            <input id="dcDrt" value={prestador.drt || ''} onChange={(e) => setPrestador({ ...prestador, drt: e.target.value })} maxLength={MAX_DRT} autoCapitalize="characters" className={inputClass} placeholder="Opcional" />
                        </div>
                        <div data-dica="Estado da SRTE que emitiu o registro.">
                            <label htmlFor="dcDrtUf" className={labelClass}>Estado</label>
                            <select id="dcDrtUf" value={prestador.drt_uf || ''} onChange={(e) => setPrestador({ ...prestador, drt_uf: e.target.value })} className={inputClass}>
                                <option value="">--</option>
                                {UFS.map(uf => <option key={uf} value={uf}>{uf}</option>)}
                            </select>
                        </div>
                    </div>
                    {textoDrt({ drt: prestador.drt, drt_uf: prestador.drt_uf }) && (
                        <p className="text-xs text-gray-600" data-dica="Como o registro sai no bloco Prestador do PDF.">No PDF: <strong>Responsável técnico · {textoDrt({ drt: prestador.drt, drt_uf: prestador.drt_uf })}</strong></p>
                    )}
                </section>

                {/* Como recebe */}
                <section className="bg-white rounded-xl shadow-sm p-4 space-y-3">
                    <h4 className="text-sm font-bold text-gray-900" data-dica="A chave PIX que entra no QR Code das suas invoices.">2. Como você recebe</h4>
                    <label className="flex items-center gap-3 cursor-pointer" data-dica="Ligado, toda invoice nova já sai com o QR Code do PIX no valor certo.">
                        <input type="checkbox" checked={usarPix} onChange={(e) => setUsarPix(e.target.checked)} className="w-5 h-5" />
                        <span className="text-sm text-gray-800">Receber por PIX (QR Code no PDF)</span>
                    </label>
                    {usarPix && <CamposPix pix={pix} onChange={setPix} prefixo="dcPix" />}
                </section>

                {/* Aparência */}
                <section className="bg-white rounded-xl shadow-sm p-4 space-y-3">
                    <h4 className="text-sm font-bold text-gray-900" data-dica="Logo e cor do cabeçalho do PDF. Sem logo, sai o seu nome no lugar.">3. Aparência da invoice</h4>
                    <MarcaEditor marca={marca} onChange={setMarca} nome={prestador.nome} />
                </section>

                {erro && (
                    <div className="bg-red-50 border-2 border-red-300 text-red-800 rounded-lg p-3 text-sm font-medium" role="alert">{erro}</div>
                )}

                <div className="grid grid-cols-3 gap-2">
                    <button type="button" onClick={onClose} className="bg-gray-100 text-gray-700 py-3 rounded-xl font-semibold text-sm" data-dica="Fecha sem guardar o nome e a chave PIX alterados. Logo e cor já ficam salvos ao escolher.">
                        Cancelar
                    </button>
                    <button type="button" onClick={salvar} className="col-span-2 bg-purple-600 hover:bg-purple-700 text-white py-3 rounded-xl font-semibold text-sm shadow" data-dica="Guarda estes dados para todas as próximas invoices.">
                        Salvar dados
                    </button>
                </div>
            </div>
        </BaseModal>
    );
};

export default DadosCobrancaModal;
