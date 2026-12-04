import InputAdornment from "@mui/material/InputAdornment";
import TextField from "@mui/material/TextField";
import { maskCurrencyBRL } from "@/utils/format";

interface MoneyInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  /** "lg": campo grande (valor principal de um formulário). */
  size?: "md" | "lg";
  autoFocus?: boolean;
  ariaLabel?: string;
}

export default function MoneyInput({
  value,
  onChange,
  placeholder = "0,00",
  required,
  size = "md",
  autoFocus,
  ariaLabel,
}: MoneyInputProps) {
  return (
    <TextField
      fullWidth
      size="small"
      required={required}
      value={value}
      placeholder={placeholder}
      inputMode="numeric"
      autoComplete="off"
      autoFocus={autoFocus}
      onChange={(event) => {
        const digits = event.target.value.replace(/\D/g, "").slice(0, 13);
        onChange(digits ? maskCurrencyBRL(digits) : "");
      }}
      slotProps={{
        input: {
          startAdornment: <InputAdornment position="start">R$</InputAdornment>,
          ...(size === "lg" ? { sx: { fontSize: 24, fontWeight: 600, fontVariantNumeric: "tabular-nums", py: 0.75 } } : {}),
        },
        htmlInput: ariaLabel ? { "aria-label": ariaLabel } : undefined,
      }}
    />
  );
}
