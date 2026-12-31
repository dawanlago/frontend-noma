import Link from "next/link";
import { useEffect, useState } from "react";
import { HiOutlineCheckCircle, HiOutlineXMark } from "react-icons/hi2";

/*
 * Avisos rápidos no canto da tela (ex.: "Atividade criada · Ver atividade"). Use em qualquer lugar:
 *   showToast({ message: "Atividade criada", action: { label: "Ver atividade", href: "/atividades?tarefa=id" } });
 * O <ToastHost /> fica montado uma vez em _app.
 */

export interface ToastOptions {
  message: string;
  /** Link ("Ver atividade") ou ação na hora ("Desfazer"). */
  action?: { label: string; href: string } | { label: string; onClick: () => void };
  /** Tempo na tela em ms (padrão 6s). */
  duration?: number;
}

interface ToastItem extends ToastOptions {
  id: number;
}

let push: ((toast: ToastOptions) => void) | null = null;

export function showToast(toast: ToastOptions) {
  push?.(toast);
}

let nextId = 1;

export default function ToastHost() {
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => {
    push = (toast) => {
      const item = { ...toast, id: nextId++ };
      setItems((current) => [...current.slice(-2), item]);
      window.setTimeout(() => setItems((current) => current.filter((entry) => entry.id !== item.id)), toast.duration || 6000);
    };
    return () => {
      push = null;
    };
  }, []);

  const dismiss = (id: number) => setItems((current) => current.filter((entry) => entry.id !== id));

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-[1500] flex flex-col items-center gap-2 px-4 pb-[calc(5rem+env(safe-area-inset-bottom))] sm:items-end sm:px-6 sm:pb-24"
    >
      {items.map((item) => (
        <div
          key={item.id}
          role="status"
          className="pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-2xl border border-charcoal/[0.08] bg-surface px-4 py-3 text-sm text-charcoal shadow-lg"
        >
          <HiOutlineCheckCircle className="h-5 w-5 shrink-0 text-sage" aria-hidden />
          <span className="min-w-0 flex-1 font-medium">{item.message}</span>
          {item.action && "onClick" in item.action ? (
            <button
              type="button"
              className="shrink-0 font-semibold text-tan hover:underline"
              onClick={() => {
                if (item.action && "onClick" in item.action) item.action.onClick();
                dismiss(item.id);
              }}
            >
              {item.action.label}
            </button>
          ) : item.action ? (
            <Link href={item.action.href} className="shrink-0 font-semibold text-tan hover:underline" onClick={() => dismiss(item.id)}>
              {item.action.label}
            </Link>
          ) : null}
          <button type="button" className="shrink-0 text-charcoal/40 hover:text-charcoal" aria-label="Fechar aviso" onClick={() => dismiss(item.id)}>
            <HiOutlineXMark className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
