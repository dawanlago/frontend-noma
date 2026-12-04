import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      // Cores em variáveis (globals.css): o tema escuro e a cor de destaque trocam só as variáveis.
      colors: {
        beige: "hsl(var(--c-beige) / <alpha-value>)",
        tan: "hsl(var(--c-tan) / <alpha-value>)",
        burgundy: "hsl(var(--c-burgundy) / <alpha-value>)",
        charcoal: "hsl(var(--c-ink) / <alpha-value>)",
        ink: "hsl(var(--c-ink) / <alpha-value>)",
        gold: "hsl(var(--c-gold) / <alpha-value>)",
        sage: "hsl(var(--c-sage) / <alpha-value>)",
        surface: "hsl(var(--c-surface) / <alpha-value>)",
        canvas: "hsl(var(--c-canvas) / <alpha-value>)",
        background: "hsl(var(--c-canvas) / <alpha-value>)",
        foreground: "hsl(var(--c-ink) / <alpha-value>)",
        mist: "hsl(var(--c-mist) / <alpha-value>)",
        /** Texto sobre a cor de destaque (botão dourado → texto escuro no tema escuro). */
        "on-accent": "hsl(var(--c-on-accent) / <alpha-value>)",
        /** Pílula selecionada (off-white no escuro) e o texto dela. */
        pill: "hsl(var(--c-pill) / <alpha-value>)",
        "pill-ink": "hsl(var(--c-pill-ink) / <alpha-value>)",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "Inter", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["var(--font-sans)", "Inter", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      boxShadow: {
        soft: "hsla(24, 30%, 5%, 0.10) 0px 4px 16px 0px, hsla(24, 25%, 5%, 0.10) 0px 8px 16px -5px",
        card: "none",
        lift: "hsla(24, 30%, 5%, 0.12) 0px 4px 16px 0px, hsla(24, 25%, 5%, 0.12) 0px 8px 16px -5px",
        glow: "0 0 0 3px hsl(var(--c-tan) / 0.16)",
        nav: "none",
        inset: "none",
      },
      // Cantos generosos, como nos modelos: cartões 14px, blocos 20px, painéis 24px.
      borderRadius: {
        xl: "0.875rem",
        "2xl": "1.25rem",
        "3xl": "1.5rem",
      },
      letterSpacing: {
        label: "0.12em",
      },
      transitionTimingFunction: {
        "out-expo": "cubic-bezier(0.16, 1, 0.3, 1)",
      },
    },
  },
  plugins: [],
};

export default config;
