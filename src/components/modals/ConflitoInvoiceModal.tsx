import React, { useState } from 'react';
import ReactDOM from 'react-dom';
import BaseModal from './BaseModal';
import { Freela } from '../../types';
import { periodoFreelaTexto } from '../../services/bloqueioService';
import { brl } from '../../services/formatoService';

interface ConflitoInvoiceModalProps {
    freela: Freela;
    outras: string[]; // números das invoices em que ele já está
    esta: string; // como chamar a invoice em que a pessoa está mexendo ("nova invoice", "invoice 2026-0004")
    restantes: number; // outros freelas esperando a mesma escolha
    aoEnviar?: boolean; // a troca só vale quando a invoice nova for enviada
    onEscolher: (sairDe: 'esta' | 'outra', todos: boolean) => void;
    onClose: () => void; // fechar sem escolher: nada muda
}

// Um freela só pode ser cobrado em uma invoice: pergunta de qual das duas ele sai
const ConflitoInvoiceModal: React.FC<ConflitoInvoiceModalProps> = ({ freela, outras, esta, restantes, aoEnviar = false, onEscolher, onClose }) => {
    const [todos, setTodos] = useState(false);
    const numeros = outras.join(' e ');
    const plural = outras.length > 1;
    const opcao = 'w-full text-left rounded-xl border-2 border-gray-300 bg-white px-3 py-3 hover:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500';
    return ReactDOM.createPortal(
        <BaseModal isOpen={true} onClose={onClose} title="Freela repetido" titleIcon="🧾" maxWidth="max-w-sm" applyPhoneAspectRatio={false} compacto>
            <div className="p-4 space-y-3">
                <div>
                    <p className="text-sm font-bold text-gray-900 break-words">{freela.descricao}</p>
                    <p className="text-xs text-gray-600">{periodoFreelaTexto(freela)} • {brl(freela.valor)}</p>
                </div>
                <p className="text-sm text-gray-800">
                    Este freela já está {plural ? 'nas invoices' : 'na invoice'} <strong>{numeros}</strong>. Ele só pode ficar em uma. De qual ele deve sair?
                </p>
                <div className="space-y-2">
                    <button type="button" className={opcao} onClick={() => onEscolher('outra', todos)} data-dica={`Tira o freela da invoice ${numeros} e deixa na ${esta}. O que já entrou por ele vai junto.`}>
                        <span className="block text-sm font-bold text-gray-900">Excluir da invoice {numeros}</span>
                        <span className="block text-xs text-gray-600">Fica só na {esta}{aoEnviar ? ', quando ela for enviada' : ''}.</span>
                    </button>
                    <button type="button" className={opcao} onClick={() => onEscolher('esta', todos)} data-dica={`Deixa o freela na invoice ${numeros} e tira da ${esta}.`}>
                        <span className="block text-sm font-bold text-gray-900">Excluir da {esta}</span>
                        <span className="block text-xs text-gray-600">Continua {plural ? 'onde está' : `na invoice ${numeros}`}.</span>
                    </button>
                </div>
                {restantes > 0 && (
                    <label className="flex items-center gap-2 text-xs text-gray-700 cursor-pointer" data-dica="Usa a mesma resposta para os outros freelas repetidos, sem perguntar um por um.">
                        <input type="checkbox" checked={todos} onChange={(e) => setTodos(e.target.checked)} className="w-5 h-5" />
                        Fazer o mesmo com {restantes === 1 ? 'o outro freela repetido' : `os outros ${restantes} freelas repetidos`}
                    </label>
                )}
                <p className="text-[11px] text-gray-500">Se tirar de uma invoice já enviada, mande a 2ª via corrigida ao contratante.</p>
            </div>
        </BaseModal>,
        document.getElementById('modal-root') || document.body,
    );
};

export default ConflitoInvoiceModal;
