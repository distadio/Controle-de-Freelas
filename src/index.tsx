
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { AuthProvider } from './contexts/AuthContext';
import { ContaProvider } from './contexts/ContaContext';
import ErrorBoundary from './components/ErrorBoundary';
import Dicas from './components/Dicas';
import '@fontsource/bebas-neue/latin-400.css'; // letreiro da marca (vai junto com o app: funciona sem internet)
import './index.css';
import { ehIphone, ehNativo } from './services/nativoService';
import { restaurarDoCofre, pedirArmazenamentoPersistente } from './services/cofreService';

// Aplica o tema salvo antes do primeiro render para evitar "flash" claro.
try {
  if (JSON.parse(localStorage.getItem('controle_freelas_theme') || '"light"') === 'dark') {
    document.documentElement.classList.add('dark');
  }
} catch { /* tema padrão claro */ }

// App instalado: libera o layout de janela larga (variantes amplo: e dex: do tailwind.config.js)
if (ehNativo()) document.documentElement.classList.add('app-nativo');
// iPhone: ajustes de tela próprios (index.css) e sem a aproximação automática ao tocar num campo de letra pequena
if (ehIphone()) {
  document.documentElement.classList.add('app-iphone');
  document.querySelector('meta[name="viewport"]')?.setAttribute('content', 'width=device-width, initial-scale=1.0, maximum-scale=1.0, viewport-fit=cover');
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);

// Antes de abrir: devolve ao aparelho o que só o cofre (IndexedDB) tem. Se o cofre demorar, o app abre assim mesmo.
const iniciar = async () => {
  await Promise.race([restaurarDoCofre(), new Promise(resolve => setTimeout(resolve, 1500))]);
  pedirArmazenamentoPersistente();
  renderizar();
};

const renderizar = () => root.render(
  <React.StrictMode>
    <ErrorBoundary>
      <AuthProvider>
        <ContaProvider>
          <App />
          <Dicas />
        </ContaProvider>
      </AuthProvider>
    </ErrorBoundary>
  </React.StrictMode>
);

iniciar();
