import React from 'react';
import BaseModal from './BaseModal';

interface AboutModalProps {
    isOpen: boolean;
    onClose: () => void;
}

const OURO = '#ffbf05';

const AboutModal: React.FC<AboutModalProps> = ({ isOpen, onClose }) => {
    const year = new Date().getFullYear();

    return (
        <BaseModal isOpen={isOpen} onClose={onClose} title="Sobre o Aplicativo" titleIcon="ℹ️" applyPhoneAspectRatio={false} compacto>
            <div className="text-center">
                {/* Faixa da marca, nas cores da Pulo do Gato EAD (igual no modo claro e no escuro) */}
                <div className="px-6 pt-6 pb-5 text-white" style={{ background: 'radial-gradient(120% 90% at 50% 0%, #2b1d00 0%, #0d0d0d 62%)' }}>
                    <img
                        src={`${import.meta.env.BASE_URL}marca/olho.png`}
                        alt="Olho de gato, símbolo da Pulo do Gato EAD"
                        width={256}
                        height={257}
                        className="mx-auto w-20 h-20"
                        style={{ filter: 'drop-shadow(0 0 22px rgba(255,191,5,0.5))' }}
                    />
                    <p className="mt-3 text-[10px] font-bold uppercase tracking-[0.3em]" style={{ color: OURO }}>Pulo do Gato EAD apresenta</p>
                    <h2 className="mt-1 font-marca text-4xl leading-none tracking-[0.03em] uppercase" style={{ color: '#fff8e1' }} aria-label="Controle e Freela">Controle <span style={{ color: OURO }}>&amp;</span> Freela</h2>
                    <p data-dica="Número da versão do aplicativo instalado." className="text-xs text-white/60 mt-2">Versão {__APP_VERSION__}</p>
                </div>

                <div className="p-6">
                    <p className="text-sm text-gray-700">
                        <strong>Controle</strong> das finanças (cobranças, invoices e MEI) e gestão dos <strong>freelas</strong> (agenda,
                        contratantes e oportunidades da sua área) num lugar só. É o seu controle de freelas, com sincronização
                        opcional com Google Agenda e Google Drive.
                    </p>

                    <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-left">
                        <p className="text-sm font-bold text-gray-900">Uma iniciativa Pulo do Gato EAD</p>
                        <p className="text-xs text-gray-700 mt-1">
                            A Pulo do Gato EAD oferece cursos técnicos gratuitos de audiovisual (iluminação, sonorização e multimídia),
                            com profissionais do mercado. O Controle &amp; Freela nasce da mesma ideia: dar a quem vive de eventos as
                            ferramentas para trabalhar melhor.
                        </p>
                        <a
                            href="https://pulodogatoead.com.br"
                            target="_blank"
                            rel="noopener noreferrer"
                            data-dica="Abre o site da Pulo do Gato EAD, com os cursos gratuitos."
                            className="mt-3 inline-block rounded-lg px-4 py-2 text-sm font-bold text-black"
                            style={{ background: OURO }}
                        >
                            Conhecer os cursos gratuitos
                        </a>
                    </div>

                    <div className="border-t border-gray-100 mt-6 pt-4 text-xs text-gray-500 space-y-1">
                        <p>© {year} Pulo do Gato EAD. Todos os direitos reservados.</p>
                        <p>contato@pulodogatoead.com.br</p>
                    </div>
                </div>
            </div>
        </BaseModal>
    );
};

export default AboutModal;
