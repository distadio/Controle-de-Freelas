import React from 'react';
import BaseModal from './BaseModal';

interface AvisoAppleModalProps {
    onClose: () => void;
    emailOculto: boolean;
    googleDisponivel: boolean;
    onConectarGoogle: () => void;
    onAbrirBackup: () => void;
}

// Só no iPhone: quem entra pela Apple precisa saber que o backup na nuvem e a agenda são do Google,
// e como guardar uma cópia dos dados sem ele.
const AvisoAppleModal: React.FC<AvisoAppleModalProps> = ({ onClose, emailOculto, googleDisponivel, onConectarGoogle, onAbrirBackup }) => (
    <BaseModal isOpen={true} onClose={onClose} title="Conta Apple" titleIcon="🔐" compacto applyPhoneAspectRatio={false}>
        <div className="p-5 space-y-4">
            <div data-dica="O que a sua conta da Apple libera no app.">
                <p className="text-sm font-bold text-gray-900">Funciona com a sua conta da Apple</p>
                <ul className="mt-1 text-sm text-gray-700 space-y-1">
                    <li>✓ Publicar e comentar no Mural</li>
                    <li>✓ Rede de contatos, Trabalhos e Meus eventos</li>
                    <li>✓ Agenda, faturas, caixa e lembretes, como sempre, neste iPhone</li>
                </ul>
            </div>
            <div data-dica="O backup na nuvem usa o Google Drive e a sincronização usa a Google Agenda: os dois pedem uma conta Google." className="bg-amber-50 border-2 border-amber-300 rounded-xl p-3">
                <p className="text-sm font-bold text-gray-900">{googleDisponivel ? 'Precisa de uma conta Google' : 'Não vai para a nuvem'}</p>
                <p className="mt-1 text-sm text-gray-700">
                    {googleDisponivel
                        ? <>O <strong>backup na nuvem</strong> (Google Drive) e a <strong>sincronização da agenda</strong> (Google Agenda). Se quiser usar, conecte o Google; sua conta da Apple continua a mesma.</>
                        : <>Seus freelas e valores ficam só neste iPhone.</>}
                </p>
                <p className="mt-2 text-sm text-gray-700">
                    {googleDisponivel ? 'Sem o Google' : 'Para não perder nada'}, guarde uma cópia em <strong>Backup › Exportar Dados</strong> e escolha <strong>Salvar em Arquivos</strong>.
                </p>
            </div>
            {emailOculto && (
                <p data-dica="A Apple criou um endereço só para este app. O app não mostra esse endereço a ninguém." className="text-xs text-gray-600">
                    Você ocultou o seu e-mail. As outras pessoas do app não veem endereço nenhum: para receber contatos, informe o WhatsApp no seu perfil.
                </p>
            )}
            <p data-dica="Fora do app de iPhone, a entrada na conta é pelo Google." className="text-xs text-gray-600">
                Fora do iPhone (no site, por exemplo), a entrada é pelo Google. {emailOculto ? 'Como o seu e-mail está oculto, esta conta abre só pela Apple.' : 'Com o mesmo e-mail, você cai nesta mesma conta.'}
            </p>
            <div className="space-y-2">
                <button type="button" onClick={onClose} data-dica="Fecha este aviso e continua no app." className="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-3 rounded-lg font-semibold">Entendi</button>
                <div className={googleDisponivel ? 'grid grid-cols-2 gap-2' : ''}>
                    {googleDisponivel && <button type="button" onClick={onConectarGoogle} data-dica="Abre o login do Google para ligar o backup na nuvem e a agenda." className="w-full bg-white border border-gray-300 text-gray-800 py-2.5 rounded-lg text-sm font-semibold">Conectar o Google</button>}
                    <button type="button" onClick={onAbrirBackup} data-dica="Abre a tela de backup, onde você exporta uma cópia dos seus dados." className="w-full bg-white border border-gray-300 text-gray-800 py-2.5 rounded-lg text-sm font-semibold">Abrir o Backup</button>
                </div>
            </div>
        </div>
    </BaseModal>
);

export default AvisoAppleModal;
