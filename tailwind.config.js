import plugin from 'tailwindcss/plugin'

/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
    "./src/**/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        // Letreiro condensado, no estilo do "EAD" do logo Pulo do Gato
        marca: ['"Marca Amp"', '"Bebas Neue"', 'Impact', '"Arial Narrow"', 'sans-serif'],
      },
      animation: {
        'bounce-slow': 'bounce 2s ease-in-out infinite',
        'pulse-slow': 'pulse 2s ease-in-out infinite',
        'slide-down': 'slide-down 0.3s ease-out forwards',
      },
      keyframes: {
        bounce: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-10px)' },
        },
        pulse: {
          '0%, 100%': { opacity: '1', transform: 'scale(1)' },
          '50%': { opacity: '0.7', transform: 'scale(1.05)' },
        },
        'slide-down': {
          from: {
            opacity: '0',
            transform: 'translateY(-10px)',
          },
          to: {
            opacity: '1',
            transform: 'translateY(0)',
          },
        },
      },
    },
  },
  plugins: [
    // Só no app instalado (classe app-nativo, posta em src/index.tsx): janela larga do Samsung DeX e tablets.
    // No site, a tela do computador continua como sempre foi.
    plugin(({ addVariant }) => {
      addVariant('amplo', '@media (min-width: 640px) { .app-nativo & }')
      addVariant('dex', '@media (min-width: 900px) { .app-nativo & }')
    }),
  ],
}