import { ALL_MODULE_KEYS, MODULES, SCOPED_MODULES } from "@/lib/modules";
import type { AccessLevel, ModuleKey, UserRole } from "@/types";

export type Access = Record<ModuleKey, AccessLevel>;

/** Acesso sugerido por papel (mesma regra do servidor): admin vê tudo; os demais, só o que criaram. */
export function roleDefaults(role: UserRole): Access {
  return Object.fromEntries(
    ALL_MODULE_KEYS.map((key) => {
      if (role === "admin") return [key, "all"];
      const blocked = key === "configuracoes" || key === "planejamento" || (role === "seller" && key === "financeiro");
      // Módulos sem "dono" de registro são só liberado/bloqueado.
      return [key, blocked ? "none" : SCOPED_MODULES.includes(key) ? "own" : "all"];
    }),
  ) as Access;
}

export const everything = (level: AccessLevel) => Object.fromEntries(ALL_MODULE_KEYS.map((key) => [key, level])) as Access;
export const allowedCount = (access: Access) => ALL_MODULE_KEYS.filter((key) => access[key] && access[key] !== "none").length;

const LEVELS: { value: AccessLevel; label: string }[] = [
  { value: "none", label: "Sem acesso" },
  { value: "own", label: "Só os dele" },
  { value: "all", label: "Todos" },
];

/** Atalhos "Liberar tudo" / "Bloquear tudo" acima da matriz. */
export function AccessShortcuts({ onChange }: { onChange: (next: Access) => void }) {
  return (
    <div className="mb-2 flex flex-wrap justify-end gap-3 text-xs font-semibold">
      <button type="button" className="text-tan hover:underline" onClick={() => onChange(everything("all"))}>
        Liberar tudo
      </button>
      <button type="button" className="text-charcoal/50 hover:underline" onClick={() => onChange(everything("none"))}>
        Bloquear tudo
      </button>
    </div>
  );
}

/** Níveis por área (usado no usuário e na função). */
export default function AccessEditor({ value, onChange }: { value: Access; onChange: (next: Access) => void }) {
  return (
    <ul className="divide-y divide-charcoal/[0.06] rounded-lg border border-charcoal/10 bg-surface">
      {MODULES.map((item) => {
        const level = value[item.key] || "none";
        const scoped = SCOPED_MODULES.includes(item.key);
        // Sem "dono" de registro: só bloqueado ou liberado.
        const options = scoped ? LEVELS : [LEVELS[0], { value: "all" as AccessLevel, label: "Com acesso" }];
        const current = !scoped && level === "own" ? "all" : level;
        return (
          <li key={item.key} className="flex flex-col gap-2 px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-charcoal">{item.label}</span>
              <span className="block text-xs text-charcoal/55">{item.description}</span>
            </span>
            <div role="radiogroup" aria-label={`Acesso a ${item.label}`} className="inline-flex shrink-0 gap-0.5 self-start rounded-lg bg-beige p-0.5 sm:self-auto">
              {options.map((option) => {
                const active = current === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onChange({ ...value, [item.key]: option.value })}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                      active ? (option.value === "none" ? "bg-surface text-charcoal/70 shadow-soft" : "bg-surface text-tan shadow-soft") : "text-charcoal/50 hover:text-charcoal"
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
