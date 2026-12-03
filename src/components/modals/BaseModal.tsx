import React from 'react';
import { useFecharComVoltar } from '../../hooks/useFecharComVoltar';

interface BaseModalProps {
    isOpen: boolean;
    onClose: () => void;
    children: React.ReactNode;
    title: string;
    titleIcon?: string;
    headerGradient?: string;
    maxWidth?: string;
    applyPhoneAspectRatio?: boolean;
    // Janelas pequenas (avisos, confirmações) ficam como cartão no meio da tela também no celular.
    // As demais ocupam a tela inteira no celular, como uma tela de app.
    compacto?: boolean;
}

const BaseModal: React.FC<BaseModalProps> = ({
    isOpen,
    onClose,
    children,
    title,
    titleIcon,
    // Mantido por compatibilidade: todas as janelas usam o cabeçalho da marca (preto com filete dourado)
    headerGradient: _semUso = '',
    maxWidth = 'sm:max-w-[450px]',
    applyPhoneAspectRatio = true,
    compacto = false,
}) => {
    // Botão voltar do celular e tecla Esc fecham a janela de cima
    useFecharComVoltar(isOpen, onClose);

    if (!isOpen) return null;

    const telaCheia = !compacto;

    return (
        <div
            className={`fixed inset-0 bg-black/50 flex justify-center z-50 transition-opacity duration-300 ${telaCheia ? 'items-stretch p-0 sm:items-center sm:p-4' : 'items-center p-4'}`}
            // Tocar fora só fecha os avisos pequenos. Nas janelas cheias (formulários, listas) um toque
            // sem querer no fundo fecharia tudo e levaria embora o que a pessoa estava preenchendo.
            onClick={compacto ? onClose : undefined}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-label={title}
                className={`modal-content bg-white w-full shadow-2xl flex flex-col transition-transform duration-300 transform scale-95 animate-modal-in ${telaCheia ? 'h-full sm:h-auto sm:max-h-[90vh] rounded-none sm:rounded-2xl' : 'max-h-[90vh] rounded-2xl'} ${applyPhoneAspectRatio ? 'sm:aspect-[9/16]' : ''} ${maxWidth}`}
                onClick={(e) => e.stopPropagation()}
            >
                <header
                    className={`text-white px-4 pb-3.5 flex items-center justify-between flex-shrink-0 border-b-2 border-[#ffbf05] ${telaCheia ? 'rounded-none sm:rounded-t-2xl' : 'rounded-t-2xl'}`}
                    style={{ background: 'linear-gradient(180deg, #050505 0%, #171204 100%)', paddingTop: telaCheia ? 'max(0.9rem, env(safe-area-inset-top))' : '0.9rem' }}
                >
                    <h3 className="font-marca text-2xl leading-none tracking-[0.04em] uppercase text-[#ffd24a] flex items-center gap-2 min-w-0">
                        {titleIcon && <span className="text-lg font-sans">{titleIcon}</span>}
                        <span className="truncate">{title}</span>
                    </h3>
                    <button onClick={onClose} aria-label="Fechar" data-dica="Fecha esta janela e volta para a tela anterior." className="text-white hover:bg-white/20 p-2 -m-1 rounded-full focus:outline-none focus:ring-2 focus:ring-[#ffbf05]/70 flex-shrink-0">
                        <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" /></svg>
                    </button>
                </header>
                <div className="overflow-y-auto flex-1" style={{ paddingBottom: telaCheia ? 'env(safe-area-inset-bottom)' : undefined }}>
                    {children}
                </div>
            </div>
            <style>{`
                @keyframes modal-in {
                    from { opacity: 0; transform: scale(0.95) translateY(20px); }
                    to { opacity: 1; transform: scale(1) translateY(0); }
                }
                .animate-modal-in {
                    animation: modal-in 0.3s ease-out forwards;
                }
            `}</style>
        </div>
    );
};

export default BaseModal;
