import type { ReactNode } from "react";

/** Painel arredondado do hub (título pequeno, ação opcional à direita). */
export default function HubCard({
  title,
  action,
  children,
  className = "",
  as: Tag = "section",
}: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  as?: "section" | "div";
}) {
  return (
    <Tag className={`panel-glass flex min-w-0 flex-col p-5 ${className}`} aria-label={typeof title === "string" ? title : undefined}>
      {title || action ? (
        <header className="mb-4 flex min-h-[32px] flex-wrap items-center justify-between gap-x-3 gap-y-2">
          {title ? <h2 className="min-w-0 text-[14px] font-semibold text-charcoal">{title}</h2> : <span />}
          {action}
        </header>
      ) : null}
      {children}
    </Tag>
  );
}

/** Controle segmentado em pílula ("Semana | Mês | Ano"): a opção ativa fica clara. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div role="tablist" aria-label={label} className="seg shrink-0 max-w-full">
      {options.map((option) => {
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={option.value === value}
            onClick={() => onChange(option.value)}
            className="seg-item px-3 py-1 text-[12px]"
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
