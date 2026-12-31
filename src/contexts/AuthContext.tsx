import React, { createContext, useState, useContext, useEffect, ReactNode, useCallback } from 'react';
import { GoogleUser } from '../types';
import { ehIphone } from '../services/nativoService';
import { googleDisponivelAqui } from '../services/loginIphone';
import { initGoogleClient, signIn as googleSignIn, signOut as googleSignOut, lembrarEmailGoogle, esquecerSessaoGoogle, EVENTO_GOOGLE_CONECTADO } from '../services/googleService';

declare const gapi: any;

interface AuthContextType {
    isLoggedIn: boolean;
    user: GoogleUser | null;
    isLoading: boolean;
    googleDisponivel: boolean; // false só no iPhone sem o ID do Google: o backup na nuvem e a agenda ficam escondidos
    signIn: () => void;
    signOut: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const [isLoggedIn, setIsLoggedIn] = useState(false);
    const [user, setUser] = useState<GoogleUser | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [googleDisponivel, setGoogleDisponivel] = useState(!ehIphone());

    const handleAuthChange = useCallback(async (tokenResponse: any) => {
        setIsLoading(true);
        
        if (tokenResponse && tokenResponse.access_token) {
            gapi.client.setToken(tokenResponse);
            try {
                const response = await gapi.client.request({
                    path: 'https://www.googleapis.com/oauth2/v2/userinfo'
                });
                const profile = response.result;
                
                setUser({
                    email: profile.email || '',
                    name: profile.name || profile.email || 'Usuário',
                    picture: profile.picture || '' // sem foto, as telas mostram as iniciais (FotoDaConta)
                });
                setIsLoggedIn(true);
                lembrarEmailGoogle(profile.email || '');
                // A conta do app aproveita o mesmo login (ver ContaContext)
                window.dispatchEvent(new CustomEvent(EVENTO_GOOGLE_CONECTADO, { detail: tokenResponse.access_token }));
            } catch (error) {
                console.error("❌ Error fetching user info:", error);
                esquecerSessaoGoogle(); // a chave guardada não vale mais
                setIsLoggedIn(false);
                setUser(null);
            }
        } else {
            console.log("⚠️ No valid token response");
            setIsLoggedIn(false);
            setUser(null);
        }
        setIsLoading(false);
    }, []);

    // Prepara o login do Google em segundo plano. Sem internet falha em silêncio
    // (o app funciona offline) e tenta de novo quando a conexão volta.
    useEffect(() => {
        let ativo = true;
        const preparar = () => {
            initGoogleClient(handleAuthChange)
                .catch((error) => console.warn('Google indisponível no momento (sem internet?):', error))
                .finally(() => { if (ativo) setIsLoading(false); });
        };
        const comecar = () => {
            if (!ativo) return;
            preparar();
            window.addEventListener('online', preparar);
        };
        if (ehIphone()) {
            googleDisponivelAqui().then((sim) => {
                if (!ativo) return;
                setGoogleDisponivel(sim);
                if (sim) comecar();
                else setIsLoading(false);
            });
        } else {
            comecar();
        }
        return () => {
            ativo = false;
            window.removeEventListener('online', preparar);
        };
    }, [handleAuthChange]);

    const handleSignIn = () => {
        setIsLoading(true);
        googleSignIn().then((abriu) => { if (!abriu) setIsLoading(false); });
    };

    const handleSignOut = () => {
        console.log("👋 handleSignOut called");
        googleSignOut();
        setIsLoggedIn(false);
        setUser(null);
    };

    return (
        <AuthContext.Provider value={{ isLoggedIn, user, isLoading, googleDisponivel, signIn: handleSignIn, signOut: handleSignOut }}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};