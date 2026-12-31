import React, { useState } from 'react';
import { useConta } from '../contexts/ContaContext';
import { useAuth } from '../contexts/AuthContext';
import { ehIphone } from '../services/nativoService';
import type { Perfil } from '../services/perfilService';

interface EntrarNaContaProps {
    motivo?: string; // por que entrar, no contexto de quem chama
    onEntrou?: (perfilDoServidor: Perfil | null) => void;
}

// Convite para entrar na conta do Mural. Aparece onde a conta é necessária
// (publicar, ver interessados, Rede de contatos). Quem não quiser, não entra: o resto do app não muda.
const EntrarNaConta: React.FC<EntrarNaContaProps> = ({ motivo, onEntrou }) => {
    const { entrar, entrarApple, appleDisponivel, entrarComoTeste, entrando, teste, disponivel } = useConta();
    const { user, googleDisponivel } = useAuth();
    const [erro, setErro] = useState<string | null>(null);
    const [abrindo, setAbrindo] = useState<'Apple' | 'Google'>('Google');
    const iphone = ehIphone();

    if (!disponivel || (!googleDisponivel && !appleDisponivel)) {
        return (
            <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 text-sm text-gray-600 text-center">
                As contas não estão disponíveis agora. Verifique a internet e tente de novo mais tarde.
            </div>
        );
    }

    const tentar = async (pedido: () => ReturnType<typeof entrar>) => {
        setErro(null);
        const r = await pedido();
        if (r.ok) onEntrou?.(r.perfil);
        else setErro(r.mensagem);
    };

    return (
        <div className="bg-purple-50 border-2 border-purple-200 rounded-xl p-4 space-y-3">
            <div>
                <p className="text-sm font-bold text-gray-900" data-dica="Com a conta você publica no Mural, vê interessados e usa a Rede de contatos.">Entre na sua conta</p>
                <p className="text-sm text-gray-700 mt-1">
                    {motivo || 'Com a conta você publica no Mural, vê quem se interessou e faz contatos na rede.'}
                </p>
            </div>
            {/* No iPhone a Apple vem primeiro e com o mesmo destaque (App Store, regra 4.8) */}
            {appleDisponivel && (
                <button
                    type="button"
                    onClick={() => { setAbrindo('Apple'); tentar(entrarApple); }}
                    disabled={entrando}
                    data-dica="Entra na sua conta do app com a Conta Apple deste iPhone. Você pode ocultar o seu e-mail."
                    className="w-full bg-black text-white border border-black dark:border-white/40 py-3 rounded-lg font-semibold disabled:opacity-60"
                >
                    {entrando && abrindo === 'Apple' ? 'Abrindo a Apple...' : <><span className="font-[system-ui] mr-1.5" aria-hidden="true">{'\uF8FF'}</span>Continuar com a Apple</>}
                </button>
            )}
            {googleDisponivel && <button
                type="button"
                onClick={() => { setAbrindo('Google'); tentar(() => entrar(user?.email)); }}
                disabled={entrando}
                data-dica="Abre o login do Google uma vez só: entra na sua conta do app e já liga o backup no seu Google Drive."
                className="w-full bg-purple-600 hover:bg-purple-700 text-white py-3 rounded-lg font-semibold disabled:opacity-60"
            >
                {entrando && abrindo === 'Google' ? 'Abrindo o Google...' : iphone ? 'Continuar com o Google' : 'Entrar com Google'}
            </button>}
            <ul className="text-xs text-gray-600 space-y-1">
                <li>✓ Seu perfil (nome, cidade, áreas e funções) fica guardado no servidor do app.</li>
                <li>✓ Seus freelas, valores e clientes <strong>não saem do seu aparelho</strong>.</li>
                {iphone ? (
                    <>
                        {appleDisponivel && <li>✓ Com a Apple, você pode ocultar o seu e-mail.</li>}
                        {googleDisponivel && <li>✓ Com o Google, o mesmo acesso liga o backup no seu Google Drive e a sua Google Agenda.{appleDisponivel ? ' Com a Apple, esses dois ficam desligados até você conectar o Google.' : ''}</li>}
                    </>
                ) : <li>✓ Um login só: o mesmo acesso liga o backup no seu Google Drive e a sua agenda.</li>}
                <li>✓ Este aparelho lembra do seu login, para você não entrar de novo a cada visita.</li>
                <li>✓ Você pode sair ou excluir a conta quando quiser, em Meu perfil.</li>
            </ul>
            {teste && (
                <div className="border-t border-purple-200 pt-2">
                    <p className="text-[11px] text-gray-500 mb-1">Só no computador de desenvolvimento:</p>
                    <div className="flex flex-wrap gap-2">
                        {[
                            ['admin@dev.local', 'Admin Teste'],
                            ['parceiro@dev.local', 'Parceiro Teste'],
                            ['freela@dev.local', 'Freela Teste'],
                        ].map(([email, nome]) => (
                            <button key={email} type="button" disabled={entrando} data-dica={`Entra como ${nome}, uma conta de teste que só existe no computador de desenvolvimento.`} onClick={() => tentar(() => entrarComoTeste(email, nome))} className="text-xs font-semibold bg-white border border-purple-300 text-purple-700 px-2 py-1 rounded-lg">
                                {nome}
                            </button>
                        ))}
                    </div>
                </div>
            )}
            {erro && <p className="text-sm text-red-700 font-medium" role="alert">🚫 {erro}</p>}
        </div>
    );
};

export default EntrarNaConta;
