
import React, { useState } from 'react';
import { GoogleUser } from '../types';

interface HeaderProps {
    currentDate: Date;
    onPrevMonth: () => void;
    onNextMonth: () => void;
    onGoToday: () => void;
    onOpenReport: () => void;
    onOpenMural: () => void;
    muralNovos: number;
    theme: 'light' | 'dark';
    onToggleTheme: () => void;
    user: GoogleUser | null;
    isLoggedIn: boolean;
    onLoginClick: () => void;
    onLogoutClick: () => void;
}

const Header: React.FC<HeaderProps> = ({ currentDate, onPrevMonth, onNextMonth, onGoToday, onOpenReport, onOpenMural, muralNovos, theme, onToggleTheme, user, isLoggedIn, onLoginClick, onLogoutClick }) => {
    const [showLogout, setShowLogout] = useState(false);
    const monthName = currentDate.toLocaleString('pt-BR', { month: 'long' });
    const year = currentDate.getFullYear();
    const formattedMonth = monthName.charAt(0).toUpperCase() + monthName.slice(1);

    const handleProfileClick = () => {
        if (isLoggedIn) {
            setShowLogout(!showLogout);
        } else {
            onLoginClick();
        }
    }

    return (
        <header className="text-white px-2 max-[399px]:px-1 py-3 flex items-center justify-between relative shadow-md border-b-2 border-[#ffbf05]" style={{ background: 'linear-gradient(180deg, #050505 0%, #171204 100%)' }}>
            <button onClick={onPrevMonth} aria-label="Mês anterior" data-dica="Mostra o mês anterior no calendário." className="relative z-10 p-2 max-[399px]:p-1.5 hover:bg-white/20 rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-[#ffbf05]/70">
                <svg width="20" height="20" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M12.707 5.293a1 1 0 010 1.414L9.414 10l3.293 3.293a1 1 0 01-1.414 1.414l-4-4a1 1 0 010-1.414l4-4a1 1 0 011.414 0z" clipRule="evenodd" /></svg>
            </button>
            {/* Abaixo de 400px o título não cabe ao lado dos botões: encolhe o miolo em dois degraus
                (<400px: fonte e espaços menores; <360px: sem o olho) para não ficar por baixo do sino. */}
            <div className="flex-1 min-w-0 flex items-center justify-center gap-2 max-[399px]:gap-1.5">
                <img src={`${import.meta.env.BASE_URL}marca/olho.png`} alt="" width={256} height={257} className="w-7 h-7 max-[399px]:w-6 max-[399px]:h-6 max-[359px]:hidden flex-shrink-0" style={{ filter: 'drop-shadow(0 0 8px rgba(255,191,5,0.55))' }} />
                <h1
                    className="relative z-10 font-marca text-2xl max-[399px]:text-xl max-[359px]:text-lg leading-none tracking-[0.04em] uppercase text-[#ffd24a] cursor-pointer select-none whitespace-nowrap"
                    onClick={onGoToday}
                    data-dica="Volta o calendário para o mês de hoje."
                >
                    {formattedMonth} <span className="text-white">{year}</span>
                </h1>
            </div>
             <div className="flex items-center gap-0.5 relative z-10">
                <button
                    onClick={onOpenMural}
                    className={`relative p-1.5 hover:bg-white/20 rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-[#ffbf05]/70 ${muralNovos > 0 ? 'text-red-500 sino-avisando' : ''}`}
                    data-dica={muralNovos > 0 ? `Abre o Mural do Freela, com ${muralNovos} ${muralNovos === 1 ? 'novidade' : 'novidades'} para você ver.` : 'Abre o Mural do Freela, onde aparecem vagas e avisos de trabalho.'}
                    aria-label={muralNovos > 0 ? `Mural do Freela: ${muralNovos} ${muralNovos === 1 ? 'novidade' : 'novidades'}` : 'Mural do Freela'}
                >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                        <path d="M10 2a6 6 0 00-6 6v3.586l-.707.707A1 1 0 004 14h12a1 1 0 00.707-1.707L16 11.586V8a6 6 0 00-6-6zM10 18a3 3 0 01-3-3h6a3 3 0 01-3 3z" />
                    </svg>
                    {muralNovos > 0 && (
                        <>
                            <span className="sino-onda absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-red-500" aria-hidden="true" />
                            <span data-dica="Quantidade de novidades e avisos que você ainda não viu: posts do Mural, pedidos de contato, interessados e trabalhos." className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[10px] font-bold leading-4 text-center ring-1 ring-black/40">
                                {muralNovos > 9 ? '9+' : muralNovos}
                            </span>
                        </>
                    )}
                </button>
                <button
                    onClick={onToggleTheme}
                    className="p-1.5 hover:bg-white/20 rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-[#ffbf05]/70 text-lg leading-none"
                    data-dica={theme === 'dark' ? 'Deixa o aplicativo com fundo claro.' : 'Deixa o aplicativo com fundo escuro.'}
                    aria-label={theme === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'}
                >
                    {theme === 'dark' ? '☀️' : '🌙'}
                </button>
                <button onClick={onOpenReport} className="p-1.5 hover:bg-white/20 rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-[#ffbf05]/70" data-dica="Abre o relatório com os ganhos e freelas do mês.">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                        <path d="M2 10.5a1.5 1.5 0 113 0v6a1.5 1.5 0 01-3 0v-6zM6 10.333v6.167a1.5 1.5 0 01-3 0V10.333a1.5 1.5 0 013 0zM10 3.5a1.5 1.5 0 013 0v13a1.5 1.5 0 01-3 0v-13zM14 8.5a1.5 1.5 0 013 0v8a1.5 1.5 0 01-3 0v-8z" />
                    </svg>
                </button>
                 <div className="relative">
                    <button onClick={handleProfileClick} onBlur={() => setTimeout(() => setShowLogout(false), 200)} className="p-1 hover:bg-white/20 rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-[#ffbf05]/70" data-dica={isLoggedIn ? 'Mostra sua conta e a opção de sair.' : 'Entra com sua conta Google para guardar seus dados.'}>
                       {isLoggedIn && user ? (
                           <img src={user.picture} alt={user.name} className="w-7 h-7 rounded-full" />
                       ) : (
                           <div className="w-7 h-7 rounded-full bg-white/20 flex items-center justify-center">
                             <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                                <path fillRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clipRule="evenodd" />
                            </svg>
                           </div>
                       )}
                    </button>
                    {isLoggedIn && showLogout && (
                         <div className="absolute top-full right-0 mt-2 w-48 bg-white rounded-md shadow-lg py-1 z-20">
                            <div className="px-4 py-2 text-sm text-gray-700 border-b">
                                <p className="font-semibold truncate">{user?.name}</p>
                                <p className="text-xs text-gray-500 truncate">{user?.email}</p>
                            </div>
                            <a href="#" data-dica="Sai da sua conta neste aparelho." onClick={(e) => { e.preventDefault(); onLogoutClick(); setShowLogout(false); }} className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100">
                                Sair
                            </a>
                        </div>
                    )}
                </div>
            </div>
            <button onClick={onNextMonth} aria-label="Próximo mês" data-dica="Mostra o próximo mês no calendário." className="relative z-10 p-2 max-[399px]:p-1.5 hover:bg-white/20 rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-[#ffbf05]/70">
                <svg width="20" height="20" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clipRule="evenodd" /></svg>
            </button>
        </header>
    );
};

export default Header;