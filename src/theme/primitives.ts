import { alpha, createTheme } from "@mui/material/styles";
import { inter } from "./font";

/** Escala da cor de destaque a partir dos canais HSL ("210 98% 48%"). */
export function brandScale(channels: string) {
  const [h, sat] = channels.split(" ");
  const tone = (l: number, s = sat) => `hsl(${h}, ${s}, ${l}%)`;
  const main = `hsl(${channels.split(" ").join(", ")})`;
  return {
    50: tone(95, "100%"),
    100: tone(92, "100%"),
    200: tone(80, "100%"),
    300: tone(65, "100%"),
    400: main,
    500: tone(42),
    600: tone(55),
    700: tone(35, "100%"),
    800: tone(16, "100%"),
    900: tone(21, "100%"),
  };
}

export const brand = brandScale("210 98% 48%");

export const gray = {
  50: "hsl(220, 35%, 97%)",
  100: "hsl(220, 30%, 94%)",
  200: "hsl(220, 20%, 88%)",
  300: "hsl(220, 20%, 80%)",
  400: "hsl(220, 20%, 65%)",
  500: "hsl(220, 20%, 42%)",
  600: "hsl(220, 20%, 35%)",
  700: "hsl(220, 20%, 25%)",
  800: "hsl(220, 30%, 6%)",
  900: "hsl(220, 35%, 3%)",
};

export const green = {
  400: "hsl(120, 44%, 53%)",
  500: "hsl(120, 59%, 30%)",
};

export const orange = {
  400: "hsl(45, 90%, 40%)",
  500: "hsl(45, 90%, 35%)",
};

export const red = {
  400: "hsl(0, 90%, 40%)",
  500: "hsl(0, 90%, 30%)",
};

const base = createTheme();

/** Cores do tema escuro quente (as mesmas do globals.css). */
const dark = {
  canvas: "hsl(20, 12%, 8%)",
  paper: "hsl(24, 8%, 18%)",
  /** Menus e janelas: um tom acima do painel, para destacar do fundo. */
  raised: "hsl(24, 8%, 19.5%)",
  muted: "hsl(25, 8%, 22%)",
  line: "hsl(25, 7%, 31%)",
  text: "hsl(36, 33%, 95%)",
  textSoft: "hsl(34, 12%, 72%)",
  onAccent: "hsl(24, 30%, 8%)",
};

/** Tema claro morno (papel). */
const light = {
  canvas: "hsl(36, 25%, 98%)",
  text: "hsl(24, 18%, 9%)",
  textSoft: "hsl(24, 8%, 36%)",
  line: "hsl(30, 14%, 86%)",
  muted: "hsl(34, 24%, 95%)",
};

export function makeNomaTheme(mode: "light" | "dark" = "dark", accent = "41 78% 54%") {
  const brand = brandScale(accent);
  const isDark = mode === "dark";
  const paper = isDark ? dark.paper : "#fff";
  const raised = isDark ? dark.raised : "#fff";
  const line = isDark ? alpha(dark.line, 0.9) : alpha(light.line, 0.9);
  const accentMain = `hsl(${accent.split(" ").join(", ")})`;
  return createTheme({
    // Mesma curva do CSS (--ease-out): menus, colapsos e modais saem rápido e pousam suave.
    transitions: {
      easing: {
        easeOut: "cubic-bezier(0.16, 1, 0.3, 1)",
        easeInOut: "cubic-bezier(0.16, 1, 0.3, 1)",
      },
    },
    palette: {
      mode,
      primary: {
        light: brand[200],
        main: brand[400],
        dark: brand[700],
        contrastText: isDark ? dark.onAccent : "#fff",
      },
      info: {
        light: brand[100],
        main: brand[300],
        dark: brand[600],
        contrastText: gray[50],
      },
      warning: {
        light: "hsl(45, 90%, 65%)",
        main: orange[400],
        dark: "hsl(45, 94%, 20%)",
      },
      error: {
        light: "hsl(0, 90%, 65%)",
        main: red[400],
        dark: "hsl(0, 94%, 18%)",
      },
      success: {
        light: "hsl(120, 61%, 77%)",
        main: green[400],
        dark: "hsl(120, 75%, 16%)",
      },
      grey: gray,
      divider: isDark ? alpha(dark.line, 0.7) : alpha(light.line, 0.7),
      background: {
        default: isDark ? dark.canvas : light.canvas,
        paper,
      },
      text: {
        primary: isDark ? dark.text : light.text,
        secondary: isDark ? dark.textSoft : light.textSoft,
      },
      action: {
        hover: isDark ? alpha(dark.text, 0.06) : alpha(light.text, 0.04),
        selected: isDark ? alpha(accentMain, 0.16) : alpha(accentMain, 0.1),
      },
    },
    typography: {
      fontFamily: inter.style.fontFamily,
      h1: { fontSize: base.typography.pxToRem(48), fontWeight: 600, lineHeight: 1.2, letterSpacing: -0.5 },
      h2: { fontSize: base.typography.pxToRem(36), fontWeight: 600, lineHeight: 1.2 },
      h3: { fontSize: base.typography.pxToRem(30), fontWeight: 600, lineHeight: 1.2 },
      h4: { fontSize: base.typography.pxToRem(24), fontWeight: 600, lineHeight: 1.5 },
      h5: { fontSize: base.typography.pxToRem(20), fontWeight: 600 },
      h6: { fontSize: base.typography.pxToRem(18), fontWeight: 600 },
      subtitle1: { fontSize: base.typography.pxToRem(18) },
      subtitle2: { fontSize: base.typography.pxToRem(14), fontWeight: 500 },
      body1: { fontSize: base.typography.pxToRem(14) },
      body2: { fontSize: base.typography.pxToRem(14), fontWeight: 400 },
      caption: { fontSize: base.typography.pxToRem(12), fontWeight: 400 },
      button: { textTransform: "none", fontWeight: 600 },
    },
    shape: { borderRadius: 8 },
    shadows: [
      "none",
      "hsla(220, 30%, 5%, 0.07) 0px 4px 16px 0px, hsla(220, 25%, 10%, 0.07) 0px 8px 16px -5px",
      ...base.shadows.slice(2),
    ] as typeof base.shadows,
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          html: {
            fontFamily: inter.style.fontFamily,
          },
          "body, #__next": {
            fontFamily: inter.style.fontFamily,
          },
          "button, input, textarea, select": {
            fontFamily: "inherit",
          },
          // Fundo e texto pelas variáveis do CSS (o script do <head> já aplicou o tema): assim a tela de
          // carregamento não pisca o tema errado antes de o React ler a aparência salva.
          body: {
            backgroundColor: "var(--frame-bg)",
            backgroundImage: "var(--frame-image)",
            backgroundAttachment: "fixed",
            backgroundRepeat: "no-repeat",
            color: "hsl(var(--c-ink))",
          },
        },
      },
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: {
          root: {
            borderRadius: 999,
            textTransform: "none",
            fontWeight: 600,
          },
          contained: {
            boxShadow: "none",
            "&:hover": { boxShadow: "none" },
          },
          sizeLarge: {
            padding: "10px 18px",
          },
        },
      },
      MuiCard: {
        styleOverrides: {
          root: {
            borderRadius: 20,
            border: `1px solid ${line}`,
            boxShadow: "none",
            backgroundImage: "none",
          },
        },
      },
      MuiPaper: {
        styleOverrides: {
          root: {
            backgroundImage: "none",
          },
          outlined: {
            borderColor: line,
          },
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: 12,
            backgroundColor: paper,
            "&:hover .MuiOutlinedInput-notchedOutline": {
              borderColor: isDark ? alpha(dark.text, 0.3) : alpha(light.text, 0.3),
            },
            "&.Mui-focused .MuiOutlinedInput-notchedOutline": {
              borderWidth: 1,
              borderColor: brand[400],
              boxShadow: `0 0 0 3px ${alpha(brand[400], 0.16)}`,
            },
          },
          notchedOutline: {
            borderColor: isDark ? alpha(dark.text, 0.12) : alpha(light.text, 0.14),
          },
        },
      },
      MuiDrawer: {
        styleOverrides: {
          paper: {
            borderRight: `1px solid ${line}`,
            backgroundColor: paper,
          },
        },
      },
      MuiAppBar: {
        styleOverrides: {
          root: {
            backgroundColor: alpha(paper, 0.8),
            color: isDark ? dark.text : gray[800],
            boxShadow: "none",
            borderBottom: `1px solid ${line}`,
            backdropFilter: "blur(8px)",
          },
        },
      },
      MuiListItemButton: {
        styleOverrides: {
          root: {
            borderRadius: 10,
            "&.Mui-selected": {
              backgroundColor: alpha(accentMain, 0.14),
              color: isDark ? accentMain : brand[700],
              "&:hover": { backgroundColor: alpha(accentMain, 0.2) },
            },
          },
        },
      },
      MuiChip: {
        styleOverrides: {
          root: { fontWeight: 600 },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          head: {
            fontWeight: 600,
            color: isDark ? dark.textSoft : light.textSoft,
            backgroundColor: isDark ? dark.muted : light.muted,
            borderBottom: `1px solid ${line}`,
          },
          body: {
            borderBottom: `1px solid ${line}`,
          },
        },
      },
      MuiDialog: {
        styleOverrides: {
          paper: {
            borderRadius: 24,
            border: `1px solid ${line}`,
            backgroundColor: raised,
            boxShadow: isDark
              ? "0 30px 80px -20px hsla(0, 0%, 0%, 0.7), inset 0 1px 0 hsla(36, 30%, 95%, 0.05)"
              : "hsla(24, 30%, 10%, 0.06) 0px 5px 15px 0px, hsla(24, 25%, 10%, 0.08) 0px 15px 35px -5px",
          },
        },
      },
      MuiMenu: {
        styleOverrides: {
          paper: {
            borderRadius: 16,
            border: `1px solid ${line}`,
            backgroundColor: raised,
            boxShadow: isDark
              ? "0 18px 40px -12px hsla(0, 0%, 0%, 0.6)"
              : "hsla(24, 30%, 10%, 0.08) 0px 4px 16px 0px, hsla(24, 25%, 10%, 0.08) 0px 8px 16px -5px",
          },
          list: {
            padding: 6,
          },
        },
      },
      MuiMenuItem: {
        styleOverrides: {
          root: {
            borderRadius: 10,
            "&.Mui-selected": {
              backgroundColor: alpha(accentMain, isDark ? 0.16 : 0.1),
              "&:hover, &.Mui-focusVisible": { backgroundColor: alpha(accentMain, isDark ? 0.22 : 0.14) },
            },
          },
        },
      },
      MuiPopover: {
        styleOverrides: {
          paper: {
            backgroundImage: "none",
          },
        },
      },
      MuiAutocomplete: {
        styleOverrides: {
          paper: {
            borderRadius: 16,
            border: `1px solid ${line}`,
            backgroundColor: raised,
          },
        },
      },
      MuiTooltip: {
        styleOverrides: {
          tooltip: {
            borderRadius: 8,
            backgroundColor: isDark ? "hsl(36, 30%, 92%)" : "hsl(24, 18%, 12%)",
            color: isDark ? "hsl(24, 22%, 11%)" : "#fff",
            fontSize: 12,
            fontWeight: 500,
          },
        },
      },
      MuiBackdrop: {
        styleOverrides: {
          root: {
            "&:not(.MuiBackdrop-invisible)": {
              backgroundColor: isDark ? "hsla(20, 20%, 3%, 0.6)" : "hsla(24, 20%, 10%, 0.35)",
              backdropFilter: "blur(4px)",
            },
          },
        },
      },
      MuiSwitch: {
        styleOverrides: {
          switchBase: {
            "&.Mui-checked + .MuiSwitch-track": { opacity: 0.9 },
          },
        },
      },
      MuiTabs: {
        styleOverrides: {
          indicator: { height: 3, borderRadius: 3 },
        },
      },
    },
  });
}

export const nomaTheme = makeNomaTheme();
