import { useMemo, useState } from "react";
import Head from "next/head";
import { HiOutlineArrowTopRightOnSquare, HiOutlineMagnifyingGlass, HiOutlinePlus, HiOutlineVideoCamera } from "react-icons/hi2";
import EquipmentForm from "@/components/baselib/EquipmentForm";
import { OverflowMenu } from "@/components/projects/BoardKit";
import { alertDialog } from "@/components/ui/DialogHost";
import HideValuesToggle from "@/components/ui/HideValuesToggle";
import Select from "@/components/ui/Select";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { useAsyncData } from "@/hooks/useAsyncData";
import { hostOf, hrefOf } from "@/lib/baseLibrary";
import { EQUIPMENT_STATUS, equipmentApi, isOut, type Equipment, type EquipmentStatus } from "@/lib/equipment";
import { apiError } from "@/lib/errors";
import { formatCurrencyBRL, formatDateOnly } from "@/utils/format";
import { localDay } from "@/lib/time";

const fold = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

const ALL = "*";
/** Padrão da lista: tudo que ainda é da produtora (sem as baixas). */
const ACTIVE = "ativos";

function EquipmentCard({ item, categoryLabel, onEdit, onStatus }: { item: Equipment; categoryLabel: string; onEdit: () => void; onStatus: (status: EquipmentStatus) => void }) {
  const status = EQUIPMENT_STATUS[item.status];
  const late = isOut(item.status) && Boolean(item.returnDate) && item.returnDate < localDay();
  const link = item.links[0];
  return (
    <li className="card group flex min-w-0 flex-col overflow-hidden transition hover:border-charcoal/[0.16]">
      <button type="button" className="relative block aspect-[16/11] w-full overflow-hidden bg-charcoal/[0.05] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-tan" onClick={onEdit} aria-label={`Abrir ${item.name}`}>
        {item.photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.photo} alt="" loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]" />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-charcoal/20">
            <HiOutlineVideoCamera className="h-12 w-12" />
          </span>
        )}
        <span className="absolute left-3 top-3 rounded-full bg-surface">
          <span className={`chip ${status.tone}`}>{status.label}</span>
        </span>
        {item.quantity > 1 ? <span className="absolute right-3 top-3 rounded-full bg-surface px-2.5 py-1 text-[11.5px] font-bold tabular-nums text-charcoal">×{item.quantity}</span> : null}
      </button>
      <div className="flex min-w-0 flex-1 flex-col p-4">
        <div className="flex items-start gap-2">
          <button type="button" className="min-w-0 flex-1 text-left" onClick={onEdit}>
            <span className="label-caps block truncate">{[item.brand, item.line].filter(Boolean).join(" · ") || categoryLabel || "Equipamento"}</span>
            <span className="mt-0.5 block text-[15px] font-semibold leading-snug text-charcoal">{item.name}</span>
          </button>
          <span className="-mr-1.5 -mt-1.5">
            <OverflowMenu
              plain
              label={`Ações de ${item.name}`}
              items={[
                { label: "Editar", onClick: onEdit },
                item.status !== "available" && { label: "Marcar como disponível", onClick: () => onStatus("available") },
                item.status !== "maintenance" && item.status !== "retired" && { label: "Mandar para manutenção", onClick: () => onStatus("maintenance") },
                Boolean(link) && { label: "Abrir link", onClick: () => void window.open(hrefOf(link!.url), "_blank", "noopener,noreferrer") },
              ]}
            />
          </span>
        </div>
        {item.tags.length ? (
          <div className="mt-2 flex flex-wrap gap-1">
            {item.tags.slice(0, 4).map((tag) => (
              <span key={tag} className="chip bg-charcoal/[0.06] text-charcoal/65">
                {tag}
              </span>
            ))}
          </div>
        ) : null}
        {isOut(item.status) && (item.holder || item.returnDate) ? (
          <p className={`mt-2 text-[12px] ${late ? "font-semibold text-burgundy" : "text-charcoal/60"}`}>
            {[item.holder ? `Com ${item.holder}` : "", item.returnDate ? `${late ? "era para voltar" : "volta"} em ${formatDateOnly(item.returnDate)}` : ""].filter(Boolean).join(" · ")}
          </p>
        ) : null}
        <div className="mt-auto flex items-end justify-between gap-3 pt-4">
          <div className="min-w-0">
            <p className="text-[11px] text-charcoal/50">Valor unitário</p>
            <p className="truncate text-[16px] font-semibold tabular-nums text-charcoal" data-money>
              {item.unitValue ? formatCurrencyBRL(item.unitValue) : "—"}
            </p>
          </div>
          {item.dailyRate ? (
            <div className="shrink-0 text-right">
              <p className="text-[11px] text-charcoal/50">Diária</p>
              <p className="text-[13px] font-semibold tabular-nums text-charcoal/80" data-money>
                {formatCurrencyBRL(item.dailyRate)}
              </p>
            </div>
          ) : null}
        </div>
        {link ? (
          <a href={hrefOf(link.url)} target="_blank" rel="noopener noreferrer" className="mt-3 flex items-center gap-1.5 truncate border-t border-charcoal/[0.07] pt-3 text-[12px] font-semibold text-tan hover:underline">
            <HiOutlineArrowTopRightOnSquare className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{link.label || hostOf(link.url)}</span>
          </a>
        ) : null}
      </div>
    </li>
  );
}

/** Base de dados → Inventário: equipamentos da produtora, por categoria, com valor, situação e com quem estão. */
export default function InventoryPage() {
  const { labelOf, optionsOf } = useWorkspace();
  const { data, error, isLoading, reload } = useAsyncData(() => equipmentApi.list());
  const [category, setCategory] = useState(ALL);
  const [status, setStatus] = useState<string>(ACTIVE);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Equipment | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  const items = useMemo(() => data?.data || [], [data]);
  const summary = data?.summary;

  const matching = useMemo(() => {
    const term = fold(search.trim());
    return items.filter((item) => {
      if (status === ACTIVE ? item.status === "retired" : status !== ALL && item.status !== status) return false;
      return !term || fold(`${item.name} ${item.brand} ${item.line} ${item.serial} ${item.holder} ${item.tags.join(" ")}`).includes(term);
    });
  }, [items, search, status]);
  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    matching.forEach((item) => counts.set(item.category, (counts.get(item.category) || 0) + 1));
    // Só as categorias com equipamento, na ordem das Configurações.
    const known = optionsOf("equipmentCategory").map((option) => option.value).filter((value) => items.some((item) => item.category === value));
    const all = [...known, ...[...new Set(items.map((item) => item.category))].filter((value) => value && !known.includes(value))];
    return all.map((value) => ({ value, label: labelOf("equipmentCategory", value), count: counts.get(value) || 0 }));
  }, [matching, items, labelOf, optionsOf]);
  const shown = category === ALL ? matching : matching.filter((item) => item.category === category);
  const tags = useMemo(() => [...new Set(items.flatMap((item) => item.tags))].sort((a, b) => a.localeCompare(b, "pt-BR")), [items]);

  function openForm(item: Equipment | null) {
    setEditing(item);
    setFormOpen(true);
  }

  async function changeStatus(item: Equipment, next: EquipmentStatus) {
    try {
      await equipmentApi.update(item._id, { status: next });
      await reload();
    } catch (err) {
      await alertDialog({ title: "Não foi possível", message: apiError(err, "Tente de novo.") });
    }
  }

  return (
    <>
      <Head>
        <title>Inventário | Noma</title>
      </Head>

      <section className="panel-glass mb-6 grid gap-6 p-6 sm:p-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:items-end">
        <div>
          <p className="eyebrow">Inventário</p>
          <h1 className="mt-2 max-w-xl text-[26px] font-semibold leading-[1.15] tracking-tight text-charcoal sm:text-[34px]">Os equipamentos que colocam seus projetos de pé.</h1>
          <p className="mt-2 max-w-lg text-[14px] text-charcoal/60">O que vocês têm, quanto vale, o que está disponível e com quem está o resto.</p>
          <div className="mt-5 flex flex-wrap gap-2">
            <button type="button" className="btn-primary" onClick={() => openForm(null)}>
              <HiOutlinePlus className="h-4 w-4" /> Adicionar equipamento
            </button>
            <HideValuesToggle />
          </div>
        </div>
        <div className="lg:text-right">
          <p className="text-[12.5px] text-charcoal/55">Patrimônio total</p>
          <p className="mt-0.5 break-words text-[32px] font-semibold leading-none tracking-tight tabular-nums text-charcoal sm:text-[42px]" data-money>
            {formatCurrencyBRL(summary?.patrimony || 0)}
          </p>
          <dl className="mt-5 flex flex-wrap gap-x-7 gap-y-3 lg:justify-end">
            {[
              ["Unidades", summary?.active || 0, ""],
              ["Disponíveis", summary?.available || 0, ""],
              ["Com alguém", summary?.out || 0, summary?.overdue ? `${summary.overdue} com atraso` : ""],
              ["Manutenção", summary?.maintenance || 0, ""],
            ].map(([label, value, hint]) => (
              <div key={label} className="flex flex-col-reverse justify-end">
                <dt className="text-[11.5px] text-charcoal/55">
                  {label}
                  {hint ? <span className="block font-semibold text-burgundy">{hint}</span> : null}
                </dt>
                <dd className="text-[20px] font-semibold tabular-nums text-charcoal">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <label className="relative min-w-[220px] flex-1 sm:max-w-sm">
          <span className="sr-only">Buscar equipamento</span>
          <HiOutlineMagnifyingGlass className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal/45" aria-hidden />
          <input className="input-search !py-2 !pl-9" placeholder="Buscar por nome, marca ou linha" value={search} onChange={(event) => setSearch(event.target.value)} />
        </label>
        <div className="w-full sm:w-52">
          <Select
            value={status}
            onChange={setStatus}
            options={[
              { value: ACTIVE, label: "Todas as situações" },
              ...(Object.keys(EQUIPMENT_STATUS) as EquipmentStatus[]).map((key) => ({ value: key, label: EQUIPMENT_STATUS[key].label })),
              { value: ALL, label: "Incluir baixas" },
            ]}
          />
        </div>
      </div>
      <div className="-mx-1 mb-5 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none]" role="tablist" aria-label="Categorias">
        {[{ value: ALL, label: "Todos", count: matching.length }, ...categories].map((option) => (
          <button key={option.value} type="button" role="tab" aria-selected={category === option.value} className={`pill shrink-0 ${category === option.value ? "is-active" : ""}`} onClick={() => setCategory(option.value)}>
            {option.label}
            {option.count ? <span className="tabular-nums opacity-60">{option.count}</span> : null}
          </button>
        ))}
      </div>

      {error ? <p className="card mb-4 p-4 text-sm text-burgundy">{error}</p> : null}
      {isLoading && !data ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {[0, 1, 2, 3].map((n) => (
            <div key={n} className="skeleton h-72" />
          ))}
        </div>
      ) : shown.length ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {shown.map((item) => (
            <EquipmentCard key={item._id} item={item} categoryLabel={item.category ? labelOf("equipmentCategory", item.category) : ""} onEdit={() => openForm(item)} onStatus={(next) => void changeStatus(item, next)} />
          ))}
        </ul>
      ) : !error ? (
        <div className="card-muted px-4 py-12 text-center">
          <p className="text-sm text-charcoal/60">{items.length ? "Nenhum equipamento aqui com esse filtro." : "Nenhum equipamento cadastrado ainda."}</p>
          <button type="button" className="btn-secondary mt-4" onClick={() => openForm(null)}>
            <HiOutlinePlus className="h-4 w-4" /> Adicionar equipamento
          </button>
        </div>
      ) : null}

      <EquipmentForm
        open={formOpen}
        item={editing}
        category={category === ALL ? "" : category}
        tagSuggestions={tags}
        onClose={() => setFormOpen(false)}
        onSaved={() => {
          setFormOpen(false);
          void reload();
        }}
      />
    </>
  );
}
