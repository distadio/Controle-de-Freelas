import React, { useState, useRef, useEffect } from 'react';
import { useFecharComVoltar } from '../hooks/useFecharComVoltar';

interface FABProps {
    onMenuClick: (action: 'mural' | 'rede' | 'perfil' | 'freelaForm' | 'contratantes' | 'semana' | 'lembretes' | 'trabalhos' | 'eventos' | 'caixa' | 'backup' | 'dashboard' | 'invoices' | 'syncGoogle' | 'about' | 'policies' | 'feedback') => void;
    ocultar?: string[]; // itens que não se aplicam agora (ex.: rede sem o servidor das contas)
}

const menuItems = [
    { id: 'mural', icon: '📣', title: 'Mural do Freela', description: 'Cursos, vagas e freelas da sua área', dica: 'Abre o Mural com cursos, vagas e freelas da sua área.', action: () => {} },
    { id: 'rede', icon: '🤝', title: 'Rede de contatos', description: 'Encontre gente e empresas do setor', dica: 'Abre a rede para encontrar pessoas e empresas do setor.', action: () => {} },
    { id: 'trabalhos', icon: '💼', title: 'Trabalhos', description: 'Convites, cobrança, pagamento e avaliação', dica: 'Abre os trabalhos combinados pelo app: convites que você recebeu ou enviou, cobrança, pagamento e avaliação.', action: () => {} },
    { id: 'eventos', icon: '🎪', title: 'Meus eventos', description: 'Para quem contrata: equipe, custos e ocorrências', dica: 'Abre o painel de quem contrata: eventos, equipe por disciplina, custos, ordem do dia e ocorrências.', action: () => {} },
    { id: 'perfil', icon: '👤', title: 'Meu perfil', description: 'Conta, tipo de perfil e área de atuação', dica: 'Abre os dados da sua conta e da sua área de atuação.', action: () => {} },
    { id: 'freelaForm', icon: '📝', title: 'Inserir Novo Freela', description: 'Adicione um novo trabalho', dica: 'Abre o formulário para cadastrar um novo freela.', action: () => {} },
    { id: 'semana', icon: '🗓️', title: 'Minha semana', description: 'Os próximos 7 dias, dia a dia', dica: 'Mostra o que você tem em cada um dos próximos dias: freelas, entregas, compromissos e vencimentos.', action: () => {} },
    { id: 'caixa', icon: '💰', title: 'Meu caixa', description: 'Custos fixos, saldo do mês e quanto preciso fazer', dica: 'Abre o seu caixa: o que entrou dos freelas, seus custos fixos e gastos, o saldo do mês e quantos freelas pagam as contas.', action: () => {} },
    { id: 'contratantes', icon: '🗂️', title: 'Contratantes', description: 'Ficha de cada um: quanto pagou e quanto deve', dica: 'Abre a ficha de cada contratante, com totais, como costuma pagar, contato e anotações.', action: () => {} },
    { id: 'lembretes', icon: '🔔', title: 'Lembretes', description: 'Avisos de freela, vencimento, entrega e DAS', dica: 'Escolha quais avisos o app mostra: freela do dia seguinte, pagamentos a vencer, entregas e o DAS do MEI.', action: () => {} },
    { id: 'backup', icon: '💾', title: 'Backup & Restauração', description: 'Gerencie seus backups', dica: 'Abre a tela para salvar uma cópia dos seus dados ou restaurar uma antiga.', action: () => {} },
    { id: 'dashboard', icon: '📊', title: 'Dashboard', description: 'Visualize estatísticas', dica: 'Abre os gráficos e números dos seus ganhos.', action: () => {} },
    { id: 'invoices', icon: '🧾', title: 'Invoices', description: 'Cobrar, dar baixa e 2ª via', dica: 'Abre suas invoices: criar uma cobrança nova, dar baixa nas pagas e tirar a 2ª via.', action: () => {} },
    { id: 'syncGoogle', icon: '🔄', title: 'Sincronizar com Google', description: 'Exporte para Google Agenda', dica: 'Envia seus freelas para a sua Google Agenda.', action: () => {} },
    { id: 'about', icon: 'ℹ️', title: 'Sobre o Aplicativo', description: 'Versão e direitos autorais', dica: 'Mostra a versão e os direitos autorais do aplicativo.', action: () => {} },
    { id: 'policies', icon: '📜', title: 'Políticas de Privacidade e Uso', description: 'Consulte privacidade e termos', dica: 'Mostra as regras de privacidade e de uso do aplicativo.', action: () => {} },
    { id: 'feedback', icon: '💬', title: 'Enviar Feedback', description: 'Fale com o desenvolvedor no WhatsApp', dica: 'Abre o WhatsApp para você falar com o desenvolvedor.', action: () => {} },
];

const FAB: React.FC<FABProps> = ({ onMenuClick, ocultar = [] }) => {
    const [isOpen, setIsOpen] = useState(false);
    const menuRef = useRef<HTMLDivElement>(null);

    const toggleMenu = () => setIsOpen(!isOpen);
    useFecharComVoltar(isOpen, () => setIsOpen(false));

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (isOpen && menuRef.current && !menuRef.current.contains(event.target as Node)) {
                const fabButton = document.getElementById('fab-button');
                if (fabButton && !fabButton.contains(event.target as Node)) {
                   setIsOpen(false);
                }
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [isOpen]);


    return (
        <>
            <div 
                className={`fixed inset-0 bg-black/30 z-30 transition-opacity duration-300 ${isOpen ? 'opacity-100 visible' : 'opacity-0 invisible'}`}
                onClick={toggleMenu}
            ></div>
            
            <div
                ref={menuRef}
                className={`menu-mais absolute bottom-44 right-4 z-40 transition-all duration-300 ease-[cubic-bezier(0.68,-0.55,0.265,1.55)] origin-bottom-right ${isOpen ? 'opacity-100 scale-100' : 'opacity-0 scale-80 invisible'}`}
            >
                 <div className="bg-white rounded-2xl shadow-2xl min-w-[280px] max-h-[calc(100dvh-13rem)] overflow-y-auto">
                     {menuItems.filter(item => !ocultar.includes(item.id)).map((item, index) => (
                         <div
                             key={item.id}
                             data-dica={item.dica}
                             onClick={(e) => {
                                 e.stopPropagation(); // <-- A CORREÇÃO DEFINITIVA
                                 onMenuClick(item.id as any);
                                 setIsOpen(false);
                             }}
                             className={`flex items-center gap-3 p-4 cursor-pointer hover:bg-gray-100 transition-colors duration-200 ${index > 0 ? 'border-t border-gray-100' : ''}`}
                         >
                            <div className="flex-shrink-0 w-10 h-10 flex items-center justify-center text-2xl rounded-lg bg-[#0d0d0d] border border-[#ffbf05]/60 text-white shadow-md">
                                 {item.icon}
                             </div>
                             <div>
                                 <div className="font-semibold text-gray-800">{item.title}</div>
                                 <div className="text-xs text-gray-500">{item.description}</div>
                             </div>
                         </div>
                     ))}
                 </div>
            </div>

            <button
                id="fab-button"
                onClick={toggleMenu}
                aria-label={isOpen ? 'Fechar menu' : 'Abrir menu'}
                aria-expanded={isOpen}
                data-dica={isOpen ? 'Fecha o menu.' : 'Abre o menu com as opções do aplicativo.'}
                className="absolute bottom-28 right-4 w-14 h-14 rounded-full flex items-center justify-center text-black text-3xl font-normal cursor-pointer hover:scale-110 transition-transform duration-200 z-50 border-2 border-black/20"
                style={{
                    background: 'linear-gradient(135deg, #ffbf05 0%, #ffd24a 55%, #ff9d00 100%)',
                    boxShadow: '0 8px 28px -6px rgba(255,191,5,0.75)',
                }}
            >
                <span className={`transition-transform duration-300 ${isOpen ? 'rotate-45' : 'rotate-0'}`}>+</span>
            </button>
        </>
    );
};

export default FAB;