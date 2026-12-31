import React, { useState } from 'react';
import BaseModal from './BaseModal';
import { Freela } from '../../types';
import { ConfigLembretes, Lembrete, permissaoDeAvisos, pedirPermissaoDeAvisos, avisarNoSistema } from '../../services/lembreteService';
import { ehIphone, ehNativo } from '../../services/nativoService';

interface LembretesModalProps {
    isOpen: boolean;
    onClose: () => void;
    config: ConfigLembretes;
    onMudar: (config: ConfigLembretes) => void;
    lembretes: Lembrete[]; // os de hoje, já com a configuração aplicada
    freelas: Freela[];
    onAbrirFreela: (freela: Freela) => void;
    showToast: (message: string, type?: 'success' | 'error', duracao?: number) => void;
}

const OPCOES: { chave: 'freela' | 'vencimento' | 'entrega' | 'das'; icone: string; titulo: string; desc: string }[] = [
    { chave: 'freela', icone: '🎧', titulo: 'Freela de hoje e de amanhã', desc: 'Para você não ser pego de surpresa.' },
    { chave: 'vencimento', icone: '💰', titulo: 'Pagamento vencendo', desc: 'Quando um pagamento vence hoje ou amanhã e ainda não entrou.' },
    { chave: 'entrega', icone: '📦', titulo: 'Prazo de entrega', desc: 'A partir de 3 dias antes do prazo, e enquanto estiver atrasado.' },
    { chave: 'das', icone: '🧾', titulo: 'DAS do MEI', desc: 'Nos 5 dias antes do vencimento (dia 20). Só se você declara freelas no MEI.' },
];

const LembretesModal: React.FC<LembretesModalProps> = ({ isOpen, onClose, config, onMudar, lembretes, freelas, onAbrirFreela, showToast }) => {
    const nativo = ehNativo();
    const [permissao, setPermissao] = useState(permissaoDeAvisos());

    const alternarSistema = async () => {
        if (config.sistema) {
            onMudar({ ...config, sistema: false });
            return;
        }
        if (permissao === 'denied') {
            showToast('As notificações estão bloqueadas para este site. Libere nas configurações do navegador e tente de novo.', 'error', 7000);
            return;
        }
        const ok = await pedirPermissaoDeAvisos();
        setPermissao(ok && nativo ? 'granted' : permissaoDeAvisos());
        if (!ok) {
            showToast(ehIphone()
                ? 'As notificações do app estão desligadas. Ligue em Ajustes › Notificações › Controle & Freela.'
                : 'Sem permissão, os lembretes continuam aparecendo só dentro do app.', 'error', ehIphone() ? 7000 : 5000);
            return;
        }
        onMudar({ ...config, sistema: true });
        avisarNoSistema('Lembretes ligados', 'Ao abrir o app, os avisos do dia aparecem também aqui.');
    };

    return (
        <BaseModal isOpen={isOpen} onClose={onClose} title="Lembretes" titleIcon="🔔" headerGradient="from-amber-500 to-orange-600" applyPhoneAspectRatio={false}>
            <div className="p-4 space-y-3 bg-gray-50 min-h-full">
                <section className="bg-white rounded-xl shadow-sm p-3 space-y-2">
                    <h3 className="text-sm font-bold text-gray-900">Hoje</h3>
                    {lembretes.length === 0 ? (
                        <p className="text-sm text-gray-500">Nada para lembrar hoje. 👌</p>
                    ) : lembretes.map(l => {
                        const freela = l.freelaId ? freelas.find(f => f.id === l.freelaId) : undefined;
                        const conteudo = (
                            <>
                                <span className="text-xl flex-shrink-0">{l.icone}</span>
                                <span className="min-w-0">
                                    <span className="block text-sm font-semibold text-gray-900">{l.titulo}</span>
                                    <span className="block text-xs text-gray-600">{l.detalhe}</span>
                                </span>
                            </>
                        );
                        return freela ? (
                            <button key={l.id} type="button" onClick={() => onAbrirFreela(freela)} data-dica="Abre o freela deste lembrete." className="w-full text-left flex items-start gap-3 bg-amber-50 hover:bg-amber-100 rounded-lg p-2">{conteudo}</button>
                        ) : (
                            <div key={l.id} className="flex items-start gap-3 bg-amber-50 rounded-lg p-2">{conteudo}</div>
                        );
                    })}
                </section>

                <section className="bg-white rounded-xl shadow-sm p-3 space-y-1">
                    <h3 className="text-sm font-bold text-gray-900 mb-1">O que lembrar</h3>
                    {OPCOES.map(o => (
                        <label key={o.chave} data-dica={o.desc} className="flex items-center gap-3 py-2 cursor-pointer">
                            <span className="text-xl flex-shrink-0">{o.icone}</span>
                            <span className="flex-1 min-w-0">
                                <span className="block text-sm font-semibold text-gray-900">{o.titulo}</span>
                                <span className="block text-xs text-gray-600">{o.desc}</span>
                            </span>
                            <input type="checkbox" checked={config[o.chave]} onChange={(e) => onMudar({ ...config, [o.chave]: e.target.checked })} className="h-5 w-5 rounded text-orange-600 focus:ring-orange-500" />
                        </label>
                    ))}
                </section>

                <section className="bg-white rounded-xl shadow-sm p-3 space-y-2">
                    <label data-dica="Além do aviso dentro do app, mostra uma notificação do celular ou do computador quando você abre o app." className="flex items-center gap-3 cursor-pointer">
                        <span className="text-xl flex-shrink-0">📲</span>
                        <span className="flex-1 min-w-0">
                            <span className="block text-sm font-semibold text-gray-900">Notificação do aparelho</span>
                            <span className="block text-xs text-gray-600">
                                {permissao === 'indisponivel' ? 'Este navegador não tem notificações. No iPhone, adicione o app à Tela de Início primeiro.' : 'Mostra os avisos também como notificação do sistema.'}
                            </span>
                        </span>
                        <input type="checkbox" checked={config.sistema && (nativo || permissao === 'granted')} disabled={permissao === 'indisponivel'} onChange={alternarSistema} className="h-5 w-5 rounded text-orange-600 focus:ring-orange-500" />
                    </label>
                    <p className="text-xs text-gray-600 bg-gray-50 rounded-lg p-2">
                        {nativo
                            ? <>Com a notificação do aparelho ligada, os lembretes tocam <strong>mesmo com o app fechado</strong>: a véspera do freela às 18h, e às 9h o dia do freela, do vencimento, da entrega e do DAS.</>
                            : <>Os lembretes aparecem <strong>quando você abre o app</strong>. Para ser avisado com o app fechado, instale o app pela loja ou use "Sincronizar com Google" no menu: o Google Agenda avisa na hora certa.</>}
                    </p>
                </section>
            </div>
        </BaseModal>
    );
};

export default LembretesModal;
