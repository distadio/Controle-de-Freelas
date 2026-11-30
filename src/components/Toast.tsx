
import React, { useState, useEffect } from 'react';

interface ToastProps {
    message: string;
    type: 'success' | 'error';
    duracao?: number; // ms na tela
    acao?: { rotulo: string; onClick: () => void }; // ex.: Desfazer
}

const Toast: React.FC<ToastProps> = ({ message, type, duracao = 3000, acao }) => {
    const [visible, setVisible] = useState(false);

    useEffect(() => {
        setVisible(true);
        const timer = setTimeout(() => {
            setVisible(false);
        }, Math.max(500, duracao - 300));
        return () => clearTimeout(timer);
    }, [message, type, duracao]);

    const bgColor = type === 'success' ? 'bg-green-600' : 'bg-red-600';

    return (
        <div 
            role={type === 'error' ? 'alert' : 'status'}
            className={`absolute bottom-56 left-1/2 -translate-x-1/2 w-max max-w-[90%] text-center px-6 py-3 rounded-lg text-white shadow-lg z-[1001] transition-transform duration-300 ${bgColor} ${visible ? 'translate-y-0' : 'translate-y-20 opacity-0'}`}
        >
            {message}
            {acao && (
                <button type="button" onClick={acao.onClick} data-dica="Volta atrás no que você acabou de fazer, enquanto este aviso estiver na tela." className="ml-3 underline font-bold">
                    {acao.rotulo}
                </button>
            )}
        </div>
    );
};

export default Toast;
