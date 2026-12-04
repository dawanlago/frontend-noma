import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { useAppearance } from "@/contexts/AppearanceContext";

interface LogoMarkProps {
  size?: "sm" | "md" | "lg";
  /** Mostra "Produtora" abaixo da logo. */
  withWordmark?: boolean;
  /** Versão branca, para fundos escuros. */
  inverted?: boolean;
}

/** Altura da logo (a largura acompanha a proporção do arquivo). */
const heights = {
  sm: 16,
  md: 22,
  lg: 30,
};

export const LOGO_RED = "/brand/noma-vermelho.png";
export const LOGO_WHITE = "/brand/noma-branco.png";
/** Versão clara usada no tema escuro. */
export const LOGO_DARK_THEME = "/brand/noma-claro.png";
/** O "n" da logo, recortado com fundo transparente; usado como máscara para herdar a cor do texto. */
export const LOGO_GLYPH = "/brand/noma-n.png";

/** Só o "n" da Noma, sem fundo: pinta com a cor atual do texto (`currentColor`), então funciona no claro e no escuro. */
export function LogoGlyph({ size = 24, className = "" }: { size?: number; className?: string }) {
  const mask = `url(${LOGO_GLYPH}) center / contain no-repeat`;
  return (
    <span
      role="img"
      aria-label="Noma"
      className={`inline-block shrink-0 bg-current ${className}`}
      style={{ width: size, height: size, WebkitMask: mask, mask }}
    />
  );
}

export default function LogoMark({ size = "sm", withWordmark = false, inverted = false }: LogoMarkProps) {
  const { mode } = useAppearance();
  return (
    <Box sx={{ display: "inline-flex", flexDirection: "column", alignItems: "flex-start", gap: 0.5 }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={inverted ? LOGO_WHITE : mode === "dark" ? LOGO_DARK_THEME : LOGO_RED} alt="Noma" style={{ height: heights[size], width: "auto", display: "block" }} />
      {withWordmark ? (
        <Typography
          variant="caption"
          sx={{
            display: "block",
            letterSpacing: 2,
            textTransform: "uppercase",
            fontSize: size === "lg" ? 10.5 : 9,
            fontWeight: 500,
            lineHeight: 1.2,
            color: inverted ? "rgba(255,255,255,0.5)" : "text.secondary",
            opacity: inverted ? 1 : 0.75,
          }}
        >
          Produtora
        </Typography>
      ) : null}
    </Box>
  );
}
