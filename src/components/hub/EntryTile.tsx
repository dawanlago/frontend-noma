import Link from "next/link";
import type { ReactNode } from "react";
import { HiOutlineArrowRight } from "react-icons/hi2";

/** Atalho grande do hub ("Entrada no CRM", "Entrada em projetos"). */
export default function EntryTile({
  href,
  icon,
  title,
  hint,
  accent,
}: {
  href: string;
  icon: ReactNode;
  title: string;
  hint: ReactNode;
  /** Ícone em destaque (dourado). */
  accent?: boolean;
}) {
  return (
    <Link
      href={href}
      className="panel-glass group flex min-h-[150px] min-w-0 flex-col justify-between p-5 transition hover:bg-charcoal/[0.04]"
    >
      <span
        className={`flex h-10 w-10 items-center justify-center rounded-xl ${accent ? "bg-tan text-on-accent" : "bg-charcoal/[0.07] text-charcoal/70"}`}
        aria-hidden
      >
        {icon}
      </span>
      <span className="mt-4 block">
        <span className="block text-[20px] font-semibold leading-tight tracking-tight text-charcoal">{title}</span>
        <span className="mt-1 flex items-center justify-between gap-2 text-[12.5px] text-charcoal/50">
          <span className="truncate">{hint}</span>
          <HiOutlineArrowRight className="h-4 w-4 shrink-0 text-charcoal/70 transition group-hover:translate-x-0.5" />
        </span>
      </span>
    </Link>
  );
}
