import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { HiOutlineArrowDown, HiOutlineArrowUp, HiOutlineGlobeAlt, HiOutlinePencilSquare, HiOutlinePlus, HiOutlineXMark } from "react-icons/hi2";
import HubCard from "@/components/hub/HubCard";
import { allNavItems } from "@/components/layout/navigation";
import Modal from "@/components/ui/Modal";
import { useAuth } from "@/contexts/AuthContext";
import { hrefOf } from "@/lib/baseLibrary";
import { apiError } from "@/lib/errors";
import { myDashboardApi, type Shortcut } from "@/lib/myDashboard";
import { mostUsed } from "@/lib/usage";

const MAX = 16;
const FALLBACK = ["/atividades", "/projetos", "/crm", "/agenda", "/roteiros", "/financeiro", "/propostas", "/contatos"];
const isPage = (href: string) => href.startsWith("/");

function ShortcutIcon({ href }: { href: string }) {
  const Icon = allNavItems.find((item) => item.href === href)?.icon;
  return Icon ? <Icon sx={{ fontSize: 22 }} /> : <HiOutlineGlobeAlt className="h-[22px] w-[22px]" />;
}

/** Acesso rápido: atalhos que cada pessoa escolhe. Sem escolha, mostra as páginas que ela mais usa. */
export default function QuickAccess({ saved, onSaved }: { saved: Shortcut[] | null; onSaved: () => void }) {
  const { user, can, isAdmin } = useAuth() as ReturnType<typeof useAuth> & { isAdmin?: boolean };
  const [editing, setEditing] = useState(false);
  const [used, setUsed] = useState<string[]>([]);
  useEffect(() => setUsed(user?._id ? mostUsed(user._id) : []), [user?._id]);

  const pages = useMemo(
    () => allNavItems.filter((item) => item.href !== "/" && item.href !== "/meu-painel" && (!item.module || can(item.module)) && (!item.adminOnly || isAdmin || user?.role === "admin")),
    [can, isAdmin, user?.role],
  );
  const suggested = useMemo(() => {
    const order = [...new Set([...used, ...FALLBACK])];
    return order.flatMap((href) => pages.filter((item) => item.href === href)).slice(0, 8).map(({ label, href }) => ({ label, href }));
  }, [used, pages]);
  // Página que a pessoa deixou de ter acesso não aparece.
  const shown = (saved || suggested).filter((item) => !isPage(item.href) || !allNavItems.some((nav) => nav.href === item.href) || pages.some((page) => page.href === item.href));

  return (
    <HubCard
      title="Acesso rápido"
      className="flex-1"
      action={
        <button type="button" className="flex items-center gap-1.5 text-[12.5px] font-semibold text-tan hover:underline" onClick={() => setEditing(true)}>
          <HiOutlinePencilSquare className="h-4 w-4" /> Personalizar
        </button>
      }
    >
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 xl:grid-cols-3">
        {shown.map((item) => {
          const className = "flex h-full min-h-[84px] flex-col justify-between rounded-2xl bg-charcoal/[0.05] p-3 text-charcoal/70 transition hover:bg-charcoal/[0.09] hover:text-tan";
          const content = (
            <>
              <ShortcutIcon href={item.href} />
              <span className="mt-2 line-clamp-2 text-[12.5px] font-semibold leading-tight text-charcoal">{item.label}</span>
            </>
          );
          return (
            <li key={item.href}>
              {isPage(item.href) ? (
                <Link href={item.href} className={className}>{content}</Link>
              ) : (
                <a href={item.href} target="_blank" rel="noopener noreferrer" className={className}>{content}</a>
              )}
            </li>
          );
        })}
        {shown.length < MAX ? (
          <li>
            <button type="button" className="flex h-full min-h-[84px] w-full items-center justify-center rounded-2xl border border-dashed border-charcoal/20 text-charcoal/50 transition hover:border-tan/50 hover:text-tan" aria-label="Adicionar atalho" onClick={() => setEditing(true)}>
              <HiOutlinePlus className="h-6 w-6" />
            </button>
          </li>
        ) : null}
      </ul>
      {saved === null ? <p className="mt-3 text-[12px] text-charcoal/50">Sugestões pelo que você mais usa. Em Personalizar, escolha os seus.</p> : null}
      {editing ? (
        <ShortcutsEditor
          initial={shown}
          pages={pages}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            onSaved();
          }}
        />
      ) : null}
    </HubCard>
  );
}

function ShortcutsEditor({ initial, pages, onClose, onSaved }: { initial: Shortcut[]; pages: { label: string; href: string }[]; onClose: () => void; onSaved: () => void }) {
  const [items, setItems] = useState(initial);
  const [label, setLabel] = useState("");
  const [link, setLink] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const available = pages.filter((page) => !items.some((item) => item.href === page.href));
  const full = items.length >= MAX;

  function move(index: number, delta: number) {
    const next = [...items];
    [next[index], next[index + delta]] = [next[index + delta], next[index]];
    setItems(next);
  }

  function addLink() {
    const text = link.trim();
    // Endereço do próprio sistema vira atalho interno (abre na mesma aba).
    const url = text.startsWith("/") ? `${window.location.origin}${text}` : hrefOf(text);
    if (!url || !new URL(url).hostname.includes(".") && !url.startsWith(window.location.origin)) return setError("Confira o endereço do link.");
    const href = url.startsWith(`${window.location.origin}/`) ? url.slice(window.location.origin.length) : url;
    if (items.some((item) => item.href === href)) return setError("Esse atalho já está na lista.");
    setItems([...items, { label: label.trim() || new URL(url).hostname.replace(/^www\./, ""), href }]);
    setLabel("");
    setLink("");
    setError("");
  }

  async function save() {
    setSaving(true);
    setError("");
    try {
      await myDashboardApi.saveShortcuts(items.map((item) => ({ ...item, label: item.label.trim() || "Atalho" })));
      onSaved();
    } catch (err) {
      setError(apiError(err, "Não foi possível salvar os atalhos."));
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="Personalizar acesso rápido"
      description="Só você vê estes atalhos."
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>Cancelar</button>
          <button type="button" className="btn-primary" disabled={saving} onClick={() => void save()}>{saving ? "Salvando…" : "Salvar atalhos"}</button>
        </>
      }
    >
      <div className="space-y-5">
        <ul className="space-y-1.5">
          {items.map((item, index) => (
            <li key={item.href} className="card-muted flex items-center gap-2 px-3 py-2">
              <span className="shrink-0 text-charcoal/60"><ShortcutIcon href={item.href} /></span>
              <input className="min-w-0 flex-1 rounded-md bg-transparent px-1 py-1 text-[13.5px] font-medium text-charcoal outline-none focus:bg-surface" aria-label="Nome do atalho" maxLength={40} value={item.label} onChange={(event) => setItems(items.map((other, at) => (at === index ? { ...other, label: event.target.value } : other)))} />
              <button type="button" className="btn-ghost !h-8 !w-8 !p-0" aria-label={`Subir ${item.label}`} disabled={!index} onClick={() => move(index, -1)}><HiOutlineArrowUp className="h-4 w-4" /></button>
              <button type="button" className="btn-ghost !h-8 !w-8 !p-0" aria-label={`Descer ${item.label}`} disabled={index === items.length - 1} onClick={() => move(index, 1)}><HiOutlineArrowDown className="h-4 w-4" /></button>
              <button type="button" className="btn-ghost !h-8 !w-8 !p-0" aria-label={`Tirar ${item.label}`} onClick={() => setItems(items.filter((_, at) => at !== index))}><HiOutlineXMark className="h-4 w-4" /></button>
            </li>
          ))}
          {!items.length ? <li className="text-[13px] text-charcoal/55">Nenhum atalho. Escolha abaixo.</li> : null}
        </ul>
        {full ? (
          <p className="text-[13px] text-charcoal/60">Você já tem {MAX} atalhos. Tire um para colocar outro.</p>
        ) : (
          <>
            <div>
              <p className="mb-2 text-[13px] font-semibold text-charcoal">Páginas do sistema</p>
              <div className="flex flex-wrap gap-1.5">
                {available.map((page) => (
                  <button key={page.href} type="button" className="pill" onClick={() => setItems([...items, { label: page.label, href: page.href }])}>
                    <HiOutlinePlus className="h-3.5 w-3.5" /> {page.label}
                  </button>
                ))}
              </div>
            </div>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                addLink();
              }}
            >
              <p className="mb-2 text-[13px] font-semibold text-charcoal">Outro link</p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input className="input-search sm:w-44" placeholder="Nome" aria-label="Nome do link" maxLength={40} value={label} onChange={(event) => setLabel(event.target.value)} />
                <input className="input-search flex-1" placeholder="Cole o endereço" aria-label="Endereço do link" value={link} onChange={(event) => setLink(event.target.value)} />
                <button type="submit" className="btn-secondary shrink-0" disabled={!link.trim()}>Adicionar</button>
              </div>
            </form>
          </>
        )}
        {error ? <p className="text-sm text-burgundy">{error}</p> : null}
      </div>
    </Modal>
  );
}
