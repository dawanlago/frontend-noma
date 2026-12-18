import { maskPhone } from "@/utils/format";

/* Telefones: Brasil guardado como "(11) 99999-9999"; outros países como "+351 912345678". */

export interface PhoneCountry {
  id: string;
  name: string;
  code: string;
}

export const BRAZIL = "BR";
/** País fora da lista: a pessoa digita o DDI junto do número. */
export const OTHER = "OUTRO";

export const PHONE_COUNTRIES: PhoneCountry[] = [
  { id: BRAZIL, name: "Brasil", code: "55" },
  { id: "PT", name: "Portugal", code: "351" },
  { id: "US", name: "Estados Unidos / Canadá", code: "1" },
  { id: "DE", name: "Alemanha", code: "49" },
  { id: "AO", name: "Angola", code: "244" },
  { id: "AR", name: "Argentina", code: "54" },
  { id: "AU", name: "Austrália", code: "61" },
  { id: "AT", name: "Áustria", code: "43" },
  { id: "BE", name: "Bélgica", code: "32" },
  { id: "BO", name: "Bolívia", code: "591" },
  { id: "CV", name: "Cabo Verde", code: "238" },
  { id: "CL", name: "Chile", code: "56" },
  { id: "CN", name: "China", code: "86" },
  { id: "CO", name: "Colômbia", code: "57" },
  { id: "CR", name: "Costa Rica", code: "506" },
  { id: "DK", name: "Dinamarca", code: "45" },
  { id: "AE", name: "Emirados Árabes", code: "971" },
  { id: "EC", name: "Equador", code: "593" },
  { id: "ES", name: "Espanha", code: "34" },
  { id: "FR", name: "França", code: "33" },
  { id: "NL", name: "Holanda", code: "31" },
  { id: "IN", name: "Índia", code: "91" },
  { id: "IE", name: "Irlanda", code: "353" },
  { id: "IL", name: "Israel", code: "972" },
  { id: "IT", name: "Itália", code: "39" },
  { id: "JP", name: "Japão", code: "81" },
  { id: "LU", name: "Luxemburgo", code: "352" },
  { id: "MX", name: "México", code: "52" },
  { id: "MZ", name: "Moçambique", code: "258" },
  { id: "NO", name: "Noruega", code: "47" },
  { id: "NZ", name: "Nova Zelândia", code: "64" },
  { id: "PA", name: "Panamá", code: "507" },
  { id: "PY", name: "Paraguai", code: "595" },
  { id: "PE", name: "Peru", code: "51" },
  { id: "GB", name: "Reino Unido", code: "44" },
  { id: "SE", name: "Suécia", code: "46" },
  { id: "CH", name: "Suíça", code: "41" },
  { id: "UY", name: "Uruguai", code: "598" },
  { id: "VE", name: "Venezuela", code: "58" },
];

const onlyDigits = (value: string) => value.replace(/\D/g, "");

/** País e número (sem o DDI) de um telefone guardado. */
export function splitPhone(value: string): { country: string; number: string } {
  const text = (value || "").trim();
  if (!text.startsWith("+")) return { country: BRAZIL, number: text };
  const digits = onlyDigits(text);
  const match = PHONE_COUNTRIES.filter((item) => digits.startsWith(item.code)).sort((a, b) => b.code.length - a.code.length)[0];
  if (!match) return { country: OTHER, number: digits ? `+${digits}` : "+" };
  const number = digits.slice(match.code.length);
  return { country: match.id, number: match.id === BRAZIL ? maskPhone(number) : number };
}

/** Telefone para guardar, a partir do país escolhido e do que foi digitado. */
export function joinPhone(country: string, typed: string): string {
  if (country === BRAZIL) return maskPhone(typed);
  const digits = onlyDigits(typed);
  if (!digits) return "";
  if (country === OTHER) return `+${digits.slice(0, 15)}`;
  const code = PHONE_COUNTRIES.find((item) => item.id === country)?.code || "";
  return `+${code} ${digits.slice(0, 15 - code.length)}`;
}
