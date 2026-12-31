import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import {
  HiOutlineArrowTopRightOnSquare,
  HiOutlineCalendarDays,
  HiOutlineCheck,
  HiOutlineChevronDown,
  HiOutlineChevronLeft,
  HiOutlineChevronRight,
  HiOutlineEllipsisHorizontal,
  HiOutlineLink,
  HiOutlineLockClosed,
  HiOutlinePlus,
} from "react-icons/hi2";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { DayPanel, FreeTimes, NextDays, WeekSummary } from "@/components/agenda/AgendaAside";
import AgendaGrid from "@/components/agenda/AgendaGrid";
import CloseAgendaDialog from "@/components/agenda/CloseAgendaDialog";
import DayTimeline, { shiftDate, type DayColumn } from "@/components/agenda/DayTimeline";
import EventCard, { type EventDraft } from "@/components/agenda/EventCard";
import EventPopover from "@/components/agenda/EventPopover";
import SchedulingPanel from "@/components/agenda/SchedulingPanel";
import { TeamWeek, WeekColumns } from "@/components/agenda/WeekViews";
import EntityAvatar from "@/components/base/Avatar";
import { confirmDialog } from "@/components/ui/DialogHost";
import { useAuth } from "@/contexts/AuthContext";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { useAsyncData } from "@/hooks/useAsyncData";
import { useGoogleCalendarSync } from "@/hooks/useGoogleCalendarSync";
import { useGoogleConnection } from "@/hooks/useGoogleConnection";
import { BUSY, fromGoogle, involves, PERSONAL, toTime, typeColor, type AgendaData, type AgendaItem, type GoogleAgendaItem } from "@/lib/agenda";
import { apiError } from "@/lib/errors";
import { resources } from "@/lib/resources";

type View = "mes" | "semana" | "dia";
type Scope = "minha" | "equipe";
const VIEWS: { value: View; label: string }[] = [
  { value: "dia", label: "Dia" },
  { value: "semana", label: "Semana" },
  { value: "mes", label: "Mês" },
];
/** Linha/coluna dos compromissos da empresa na agenda da equipe. */
const COMPANY = "empresa";
const MONTHS = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const isView = (value: unknown): value is View => VIEWS.some((item) => item.value === value);
const isIsoDate = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);

function iso(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function fromIso(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}
const text = (value: string, options: Intl.DateTimeFormatOptions) => fromIso(value).toLocaleDateString("pt-BR", options).replace(/\./g, "");
/** "28 dez" */
const dayMonth = (value: string) => `${Number(value.slice(8))} ${text(value, { month: "short" })}`;
const statusOf = (item: AgendaItem) => (item.done ? "done" : item.status || "todo");
const byTime = (a: AgendaItem, b: AgendaItem) => (a.time || "99:99").localeCompare(b.time || "99:99");

/** Semanas completas (domingo a sábado) do mês AAAA-MM. */
function monthDays(month: string) {
  const first = `${month}-01`;
  const start = shiftDate(first, -fromIso(first).getDay());
  const last = fromIso(first);
  last.setMonth(last.getMonth() + 1, 0);
  const total = Math.ceil((fromIso(first).getDay() + last.getDate()) / 7) * 7;
  return Array.from({ length: total }, (_, index) => shiftDate(start, index));
}

function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (value: T) => void }) {
  return (
    <div role="tablist" aria-label={label} className="inline-flex rounded-full border border-charcoal/[0.13] bg-charcoal/[0.05] p-[3px]">
      {options.map((item) => (
        <button
          key={item.value}
          type="button"
          role="tab"
          aria-selected={value === item.value}
          onClick={() => onChange(item.value)}
          className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition ${value === item.value ? "bg-[hsl(var(--c-pill))] text-[hsl(var(--c-pill-ink))] shadow-sm" : "text-charcoal/60 hover:text-charcoal"}`}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

interface Editor {
  item: AgendaItem | null;
  draft: EventDraft;
  anchor: DOMRect | null;
}

export default function AgendaPage() {
  const { user, switchOrg } = useAuth();
  const { labelOf, optionsOf } = useWorkspace();
  const router = useRouter();
  const meId = user?._id || "";
  const canSeeTeam = Boolean(user?.teamAgenda);
  const [wanted, setWanted] = useState<Scope>("equipe");
  const scope: Scope = canSeeTeam ? wanted : "minha";
  const team = scope === "equipe";

  // Cada agenda fica guardada à parte: trocar de uma para a outra nunca mistura os compromissos.
  const [loaded, setLoaded] = useState<Partial<Record<Scope, AgendaData>>>({});
  const { error, reload } = useAsyncData(async () => {
    const result = await resources.agenda(team ? "team" : undefined);
    setLoaded((current) => ({ ...current, [scope]: result }));
    return result;
  }, [scope]);
  const data = loaded[scope];
  const isLoading = !data && !error;

  // Reuniões marcadas pelo link chegam a qualquer momento: atualiza ao voltar para a aba.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh.current();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [reload]);
  // Alterações feitas direto no Google Agenda (horário, título...) voltam para o Noma.
  const refresh = useRef<() => unknown>(reload);
  useGoogleCalendarSync(() => refresh.current());

  const leads = useAsyncData(() => resources.leads.list().catch(() => []));
  const contacts = useAsyncData(() => resources.contacts.list().catch(() => []));
  const today = iso(new Date());
  const [selectedDate, setSelectedDate] = useState(today);
  const [view, setViewState] = useState<View>("semana");
  const [picked, setPicked] = useState<string[]>([]);
  const [pickedTypes, setPickedTypes] = useState<string[]>([]);
  const [closeOpen, setCloseOpen] = useState(false);
  /** Agenda individual de um colega, aberta pela foto na agenda da equipe. */
  const [personId, setPersonId] = useState("");
  const [editor, setEditor] = useState<Editor | null>(null);
  // Mantém o conteúdo enquanto o cartão some.
  const lastEditor = useRef<Editor | null>(null);
  if (editor) lastEditor.current = editor;
  const [editorKey, setEditorKey] = useState(0);
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const google = useGoogleConnection();
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const [typeAnchor, setTypeAnchor] = useState<HTMLElement | null>(null);
  const [schedulingOpen, setSchedulingOpen] = useState(false);
  const month = selectedDate.slice(0, 7);

  // Eventos do Google Agenda em volta do mês aberto (os de colegas chegam só como "Ocupado").
  const [googleItems, setGoogleItems] = useState<Record<string, GoogleAgendaItem[]>>({});
  const googleKey = `${scope}:${month}`;
  const loadGoogle = useCallback(async () => {
    const grid = monthDays(month);
    const list = await resources.agendaGoogle(shiftDate(grid[0], -7), shiftDate(grid[grid.length - 1], 7), team ? "team" : undefined).catch(() => null);
    if (list) setGoogleItems((current) => ({ ...current, [googleKey]: list }));
  }, [month, team, googleKey]);
  useEffect(() => {
    void loadGoogle();
  }, [loadGoogle, google.connected]);
  refresh.current = () => Promise.all([reload(), loadGoogle()]);

  // A visão, o dia e a agenda ficam no endereço: dá para voltar, recarregar e compartilhar.
  // Configurações → "Link de agendamento" abre já com o painel (/agenda?agendamento=1).
  useEffect(() => {
    if (!router.isReady) return;
    const { view: queryView, data: queryDate, agenda, agendamento, pessoa } = router.query;
    setViewState(isView(queryView) ? queryView : "semana");
    setPersonId(agenda !== "minha" && typeof pessoa === "string" ? pessoa : "");
    if (isIsoDate(queryDate)) setSelectedDate(queryDate);
    setWanted(agenda === "minha" ? "minha" : "equipe");
    if (agendamento === "1") setSchedulingOpen(true);
  }, [router.isReady, router.query]);

  function replaceQuery(patch: Record<string, string | undefined>) {
    const query = Object.fromEntries(Object.entries({ ...router.query, ...patch }).filter(([, value]) => value !== undefined));
    void router.replace({ pathname: router.pathname, query }, undefined, { shallow: true, scroll: false });
  }
  function navigate(nextView: View, nextDate: string) {
    setViewState(nextView);
    setSelectedDate(nextDate);
    replaceQuery({ view: nextView, data: nextDate });
  }
  function changeScope(next: Scope) {
    setWanted(next);
    setPicked([]);
    setPersonId("");
    replaceQuery({ agenda: next === "minha" ? "minha" : undefined, pessoa: undefined, view });
  }
  /** Foto de alguém: abre a agenda individual (a própria, se for a de quem está logado). */
  function openPerson(id: string) {
    if (id === meId) return changeScope("minha");
    setPersonId(id);
    replaceQuery({ agenda: undefined, pessoa: id || undefined, view });
  }

  /** Quem está logado vem primeiro. */
  const people = useMemo(() => [...(data?.people || [])].sort((a, b) => Number(b._id === meId) - Number(a._id === meId)), [data, meId]);
  const nameOf = (entry: { _id: string; name: string }) => (entry._id === meId ? "Você" : entry.name.split(" ")[0]);
  const typeOptions = optionsOf("taskType");
  const colorOfType = useCallback((type: string) => typeColor(type, typeOptions), [typeOptions]);
  const colorOf = useCallback((item: AgendaItem) => colorOfType(item.type || ""), [colorOfType]);
  const typeLabel = useCallback((type: string) => (type === PERSONAL ? "Pessoal" : type === BUSY ? "Ocupado" : labelOf("taskType", type)), [labelOf]);
  const person = team ? people.find((entry) => entry._id === personId) : undefined;
  /** Equipe inteira na tela (e não a agenda individual de alguém). */
  const crowd = team && !person;

  const closedBy = useMemo(() => new Map((data?.closures || []).map((entry) => [entry.userId, new Set(entry.dates)])), [data]);
  const isClosed = useCallback((userId: string, date: string) => Boolean(closedBy.get(userId)?.has(date)), [closedBy]);
  /** O que aparece na agenda de uma pessoa: dia fechado não mostra nada para os outros. */
  const itemsOf = useCallback(
    (list: AgendaItem[], userId: string) => list.filter((item) => involves(item, userId) && (userId === meId || !isClosed(userId, item.dueDate))),
    [isClosed, meId],
  );

  /** Tudo da agenda aberta, sem o filtro de tipo (os horários livres contam com isso). */
  const allItems = useMemo(() => {
    const fromCalendar = (googleItems[googleKey] || []).map((event) => {
      const owner = people.find((entry) => entry._id === event.userId);
      return { ...fromGoogle(event, meId), ownerName: owner?.name || "", ownerAvatar: owner?.avatarUrl || "" };
    });
    const all: AgendaItem[] = [...(data?.tasks || []), ...fromCalendar];
    if (person)
      return [
        ...itemsOf(all, person._id),
        ...all.filter((item) => item.companyWide && !involves(item, person._id) && (person._id === meId || !isClosed(person._id, item.dueDate))),
      ];
    return team && picked.length ? all.filter((item) => item.companyWide || picked.some((id) => involves(item, id))) : all;
  }, [data, googleItems, googleKey, people, team, picked, person, itemsOf, isClosed, meId]);
  const items = useMemo(() => (pickedTypes.length ? allItems.filter((item) => pickedTypes.includes(item.type || "")) : allItems), [allItems, pickedTypes]);
  const byDay = useMemo(() => {
    const map = new Map<string, AgendaItem[]>();
    for (const item of items) map.set(item.dueDate, [...(map.get(item.dueDate) || []), item]);
    map.forEach((list) => list.sort(byTime));
    return map;
  }, [items]);
  const itemsOn = (date: string) => byDay.get(date) || [];

  /** Aniversários por "MM-DD" (29/02 cai em 28/02 nos anos não bissextos). */
  const birthdaysByDay = useMemo(() => {
    const map = new Map<string, { _id: string; name: string; year: number }[]>();
    (contacts.data || []).forEach((contact) => {
      const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(contact.birthDate || "");
      if (!match) return;
      const key = `${match[2]}-${match[3]}`;
      map.set(key, [...(map.get(key) || []), { _id: contact._id, name: contact.name, year: Number(match[1]) }]);
    });
    return map;
  }, [contacts.data]);
  const birthdaysOn = (date: string) => {
    const key = date.slice(5);
    const leap = new Date(Number(date.slice(0, 4)), 1, 29).getDate() === 29;
    return [...(birthdaysByDay.get(key) || []), ...(key === "02-28" && !leap ? birthdaysByDay.get("02-29") || [] : [])];
  };

  /** Semana de segunda a sexta; sábado e domingo entram quando têm algo marcado. */
  const days = useMemo(() => {
    if (view === "mes") return monthDays(month);
    const start = shiftDate(selectedDate, -((fromIso(selectedDate).getDay() + 6) % 7));
    const weekend = [5, 6].map((offset) => shiftDate(start, offset));
    const used = weekend.map((date) => date === selectedDate || date === today || byDay.has(date));
    const length = used[1] ? 7 : used[0] ? 6 : 5;
    return Array.from({ length }, (_, index) => shiftDate(start, index));
  }, [view, month, selectedDate, today, byDay]);
  const shownPeople = picked.length ? people.filter((entry) => picked.includes(entry._id)) : people;
  const companyItems = items.filter((item) => item.companyWide);
  const inView = view === "dia" ? [selectedDate] : days;
  const hasCompany = companyItems.some((item) => inView.includes(item.dueDate));
  const whoId = person ? person._id : meId;
  const closedOn = (date: string) => isClosed(whoId, date);
  /** Contam nas horas: só aquilo de que a pessoa participa. */
  const counted = (list: AgendaItem[]) => list.filter((item) => (person ? involves(item, person._id) : item.mine !== false));
  function closedLabel(date: string) {
    if (!crowd) return closedOn(date) ? "Agenda fechada" : "";
    const names = shownPeople.filter((entry) => isClosed(entry._id, date)).map((entry) => entry.name.split(" ")[0]);
    return names.length ? `Fechada: ${names.join(", ")}` : "";
  }
  const columns: DayColumn[] = crowd
    ? [
        ...shownPeople.map((entry) => ({ id: entry._id, person: entry, title: nameOf(entry), items: itemsOf(itemsOn(selectedDate), entry._id), closed: isClosed(entry._id, selectedDate) })),
        ...(hasCompany ? [{ id: COMPANY, title: "Empresa", items: companyItems.filter((item) => item.dueDate === selectedDate) }] : []),
      ]
    : [{ id: whoId, items: itemsOn(selectedDate), closed: closedOn(selectedDate) }];
  const dayItems = itemsOn(selectedDate);
  const dayBirthdays = birthdaysOn(selectedDate);
  const nowTime = toTime(new Date().getHours() * 60 + new Date().getMinutes());
  const nextItem = counted(items)
    .filter((item) => !item.done && item.time && (item.dueDate > today || (item.dueDate === today && item.time >= nowTime)))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || byTime(a, b))[0];

  /** Mesmo dia em outro mês (ou o último, se o mês for mais curto). */
  function goToMonth(targetYear: number, monthIndex: number) {
    const lastDay = new Date(targetYear, monthIndex + 1, 0).getDate();
    navigate(view, iso(new Date(targetYear, monthIndex, Math.min(fromIso(selectedDate).getDate(), lastDay))));
  }
  function step(offset: number) {
    if (view === "dia") return navigate("dia", shiftDate(selectedDate, offset));
    if (view === "semana") return navigate("semana", shiftDate(selectedDate, offset * 7));
    const date = fromIso(selectedDate);
    goToMonth(date.getFullYear(), date.getMonth() + offset);
  }
  const unit = view === "dia" ? ["Dia anterior", "Próximo dia"] : view === "semana" ? ["Semana anterior", "Próxima semana"] : ["Mês anterior", "Próximo mês"];
  const year = Number(month.slice(0, 4));
  const thisYear = Number(today.slice(0, 4));
  const monthName = (value: string) => `${MONTHS[Number(value.slice(5, 7)) - 1]}${Number(value.slice(0, 4)) === thisYear ? "" : ` ${value.slice(0, 4)}`}`;
  const lastDay = days[days.length - 1];
  const period =
    view === "mes"
      ? monthName(month)
      : view === "dia"
        ? `${text(selectedDate, { weekday: "short" }).replace(/^./, (letter) => letter.toUpperCase())}, ${dayMonth(selectedDate)}${year === thisYear ? "" : ` ${year}`}`
        : `${days[0].slice(0, 7) === lastDay.slice(0, 7) ? Number(days[0].slice(8)) : dayMonth(days[0])} – ${dayMonth(lastDay)}`;
  /** Meses do seletor, em volta do que está aberto. */
  const monthOptions = Array.from({ length: 37 }, (_, index) => iso(new Date(year, Number(month.slice(5)) - 1 + index - 18, 1)).slice(0, 7));
  const showsToday = view === "mes" ? month === today.slice(0, 7) : inView.includes(today);

  function openEditor(next: Editor) {
    setFormError("");
    setEditorKey((key) => key + 1);
    setEditor(next);
  }
  function openCreate(date: string, anchor: DOMRect | null, time = "10:00", forId = "", withIds: string[] = []) {
    const owner = forId || person?._id || (team && picked.length === 1 ? picked[0] : meId);
    if (date !== selectedDate) navigate(view, date);
    openEditor({
      item: null,
      anchor,
      draft: {
        title: "",
        type: "",
        date,
        time,
        duration: 60,
        notes: "",
        leadId: "",
        status: "todo",
        ownerId: owner,
        assigneeIds: withIds.filter((id) => id !== owner),
        companyWide: false,
      },
    });
  }
  function openItem(item: AgendaItem, anchor: HTMLElement) {
    if (item.google) {
      // Evento pessoal: só o dono abre, e no próprio Google Agenda.
      if (item.google === "own") window.open(`https://calendar.google.com/calendar/r/day/${item.dueDate.split("-").map(Number).join("/")}`, "_blank", "noopener");
      return;
    }
    openEditor({
      item,
      anchor: anchor.getBoundingClientRect(),
      draft: {
        title: item.title,
        type: item.type || "",
        date: item.dueDate,
        time: item.time || "",
        duration: item.duration || 60,
        notes: item.notes || "",
        leadId: item.leadId || "",
        status: statusOf(item),
        // Quem só vê a própria agenda não recebe o responsável: o cartão trata como dele.
        ownerId: item.ownerId || meId,
        assigneeIds: item.assigneeIds || [],
        companyWide: Boolean(item.companyWide),
      },
    });
  }

  async function handleSave() {
    if (!editor) return;
    const { item, draft } = editor;
    if (!draft.title.trim() || !draft.date) {
      setFormError("Informe o nome e a data.");
      return;
    }
    setBusy(true);
    setFormError("");
    try {
      const payload: Record<string, unknown> = {
        title: draft.title.trim(),
        type: draft.type,
        dueDate: draft.date,
        time: draft.time,
        duration: draft.duration,
        leadId: draft.leadId,
        notes: draft.notes,
        // O servidor aplica as regras da agenda (dia fechado e convites), mesmo sem horário.
        fromAgenda: true,
      };
      if (item && draft.status !== statusOf(item)) payload.status = draft.status;
      // Pessoas só vão junto quando quem edita pode escolhê-las e mudou algo.
      if (people.length) {
        if (draft.ownerId !== (item ? item.ownerId : meId)) payload.ownerId = draft.ownerId;
        if (draft.assigneeIds.join() !== (item?.assigneeIds || []).join()) payload.assigneeIds = draft.assigneeIds;
        if (draft.companyWide !== Boolean(item?.companyWide)) payload.companyWide = draft.companyWide;
      }
      const saved = item ? await resources.tasks.update(item._id, payload) : await resources.tasks.create(payload);
      setEditor(null);
      navigate(view, draft.date);
      if ((saved as { offlinePending?: boolean }).offlinePending) {
        // Sem internet a lista salva ainda não tem a mudança: mostra na tela até o envio.
        const local: AgendaItem = { ...(item || {}), ...saved, canEdit: true };
        setLoaded((current) => {
          const now = current[scope];
          if (!now) return current;
          const exists = now.tasks.some((task) => task._id === local._id);
          return { ...current, [scope]: { ...now, tasks: exists ? now.tasks.map((task) => (task._id === local._id ? local : task)) : [...now.tasks, local] } };
        });
      } else await reload();
    } catch (err) {
      setFormError(apiError(err, "Não foi possível salvar o compromisso."));
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    const item = editor?.item;
    if (!item) return;
    if (!(await confirmDialog({ title: `Excluir o compromisso "${item.title}"?`, confirmLabel: "Excluir", danger: true }))) return;
    setBusy(true);
    try {
      await resources.tasks.remove(item._id);
      setEditor(null);
      await reload();
    } catch (err) {
      setFormError(apiError(err, "Não foi possível excluir o compromisso."));
    } finally {
      setBusy(false);
    }
  }

  const shown = editor || lastEditor.current;
  const myClosed = [...(closedBy.get(meId) || [])];
  const birthdayRows = dayBirthdays.length ? (
    <ul className="border-t border-charcoal/[0.13] py-2 text-[13px] text-charcoal">
      {dayBirthdays.map((entry) => (
        <li key={entry._id} className="py-0.5">
          🎂{" "}
          <Link href={`/contatos/${entry._id}`} className="font-medium hover:underline">
            {entry.name}
          </Link>
          <span className="text-xs text-charcoal/65"> faz {Number(selectedDate.slice(0, 4)) - entry.year} anos</span>
        </li>
      ))}
    </ul>
  ) : null;
  const splitLayout = "grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_270px]";
  const dots = (pickedTypes.length ? pickedTypes : typeOptions.slice(0, 4).map((option) => option.value)).slice(0, 4);
  const arrow = "flex h-8 w-7 items-center justify-center rounded-full text-charcoal/70 transition hover:bg-charcoal/[0.08] hover:text-charcoal";
  const nav = (
    <span className="flex shrink-0 items-center">
      {[-1, 1].map((offset, index) => (
        <button key={offset} type="button" aria-label={unit[index]} title={unit[index]} onClick={() => step(offset)} className={arrow}>
          {offset < 0 ? <HiOutlineChevronLeft className="h-4 w-4" /> : <HiOutlineChevronRight className="h-4 w-4" />}
        </button>
      ))}
    </span>
  );
  const monthPicker =
    view === "mes" ? (
      <select
        aria-label="Escolher o mês"
        value={month}
        onChange={(event) => goToMonth(Number(event.target.value.slice(0, 4)), Number(event.target.value.slice(5)) - 1)}
        className="absolute inset-0 cursor-pointer opacity-0"
      >
        {monthOptions.map((value) => (
          <option key={value} value={value}>
            {MONTHS[Number(value.slice(5)) - 1]} {value.slice(0, 4)}
          </option>
        ))}
      </select>
    ) : null;
  const ownerOfPage = person || (user ? { _id: meId, name: user.name, avatarUrl: user.avatarUrl } : undefined);
  const closeMenu = (action: () => void) => () => {
    setMenuAnchor(null);
    action();
  };

  return (
    <>
      <Head>
        <title>Agenda | Noma</title>
      </Head>
      <header className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        {crowd ? (
          <div className="flex min-w-0 items-center gap-2">
            <h1 className="relative whitespace-nowrap text-[26px] font-bold leading-tight tracking-tight text-charcoal sm:text-[28px]">
              {period}
              {monthPicker}
            </h1>
            {nav}
            {showsToday ? null : (
              <button type="button" className="px-1 text-[13px] font-semibold text-tan hover:underline" onClick={() => navigate(view, today)}>
                Hoje
              </button>
            )}
          </div>
        ) : (
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            {ownerOfPage ? <EntityAvatar name={ownerOfPage.name} image={ownerOfPage.avatarUrl} size={40} /> : null}
            <h1 className="min-w-0 truncate pl-1 text-[24px] font-bold leading-tight tracking-tight text-charcoal sm:text-[28px]">{person ? `Agenda de ${person.name.split(" ")[0]}` : "Minha agenda"}</h1>
            {nav}
            <span className="relative whitespace-nowrap text-[13.5px] text-charcoal/75">
              {period}
              {monthPicker}
            </span>
            {showsToday ? null : (
              <button type="button" className="px-1 text-[13px] font-semibold text-tan hover:underline" onClick={() => navigate(view, today)}>
                Hoje
              </button>
            )}
          </div>
        )}

        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {crowd ? (
            <>
              <div className="flex min-w-0 items-center gap-1.5" role="group" aria-label="Filtrar por pessoa">
                <button
                  type="button"
                  aria-pressed={!picked.length}
                  onClick={() => setPicked([])}
                  className={`rounded-full border px-3.5 py-2 text-[13px] font-semibold text-charcoal transition ${picked.length ? "border-charcoal/[0.13] hover:border-charcoal/30" : "border-tan bg-tan/[0.14]"}`}
                >
                  Todos
                </button>
                <span className="noma-scroll flex max-w-[232px] items-center gap-1.5 overflow-x-auto p-0.5">
                  {people.map((entry) => {
                    const active = picked.includes(entry._id);
                    return (
                      <button
                        key={entry._id}
                        type="button"
                        aria-pressed={active}
                        aria-label={`Filtrar por ${entry.name}`}
                        title={`Filtrar por ${entry.name}`}
                        onClick={() => setPicked((current) => (active ? current.filter((id) => id !== entry._id) : [...current, entry._id]))}
                        className={`shrink-0 rounded-full transition ${active ? "ring-2 ring-tan" : picked.length ? "opacity-55 hover:opacity-100" : "hover:opacity-80"}`}
                      >
                        <EntityAvatar name={entry.name} image={entry.avatarUrl} size={36} />
                      </button>
                    );
                  })}
                </span>
              </div>
              <span className="hidden h-6 w-px bg-charcoal/[0.15] sm:block" aria-hidden />
            </>
          ) : canSeeTeam ? (
            <button type="button" className="rounded-full border border-charcoal/[0.18] px-3.5 py-2 text-[13px] font-semibold text-charcoal transition hover:border-charcoal/40" onClick={() => changeScope("equipe")}>
              Ver equipe
            </button>
          ) : null}
          {crowd || pickedTypes.length ? (
            <button
              type="button"
              aria-haspopup="menu"
              onClick={(event) => setTypeAnchor(event.currentTarget)}
              className={`flex items-center gap-2 rounded-full border px-3.5 py-2 text-[13px] font-semibold text-charcoal transition ${pickedTypes.length ? "border-tan bg-tan/[0.14]" : "border-charcoal/[0.18] hover:border-charcoal/40"}`}
            >
              <span className="flex gap-1" aria-hidden>
                {dots.map((value) => (
                  <span key={value} className="h-[7px] w-[7px] rounded-full" style={{ background: colorOfType(value) }} />
                ))}
              </span>
              Tipo <HiOutlineChevronDown className="h-3.5 w-3.5" />
            </button>
          ) : null}
          {!crowd && !person ? (
            <button type="button" className="rounded-full border border-charcoal/[0.25] px-3.5 py-2 text-[13px] font-semibold text-charcoal transition hover:border-charcoal/50" onClick={() => setCloseOpen(true)}>
              Fechar agenda
            </button>
          ) : null}
          <Segmented label="Visão do calendário" value={view} options={VIEWS} onChange={(next) => navigate(next, selectedDate)} />
          <button
            type="button"
            aria-label="Mais opções da agenda"
            aria-haspopup="menu"
            onClick={(event) => setMenuAnchor(event.currentTarget)}
            className="flex h-[38px] w-[38px] items-center justify-center rounded-full border border-charcoal/[0.18] text-charcoal transition hover:border-charcoal/40"
          >
            <HiOutlineEllipsisHorizontal className="h-5 w-5" />
          </button>
          <button type="button" className="btn-primary" onClick={(event) => openCreate(selectedDate, event.currentTarget.getBoundingClientRect())}>
            <HiOutlinePlus className="h-4 w-4" /> Novo
          </button>
        </div>
      </header>

      <Menu anchorEl={typeAnchor} open={Boolean(typeAnchor)} onClose={() => setTypeAnchor(null)} slotProps={{ paper: { sx: { minWidth: 200, mt: 0.5 } } }}>
        {typeOptions.map((option) => {
          const active = pickedTypes.includes(option.value);
          return (
            <MenuItem
              key={option._id}
              role="menuitemcheckbox"
              aria-checked={active}
              onClick={() => setPickedTypes((current) => (active ? current.filter((value) => value !== option.value) : [...current, option.value]))}
            >
              <span className="mr-2.5 h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: colorOfType(option.value) }} aria-hidden />
              <span className="flex-1">{option.label}</span>
              {active ? <HiOutlineCheck className="ml-3 h-4 w-4" /> : null}
            </MenuItem>
          );
        })}
        {pickedTypes.length ? (
          <MenuItem
            onClick={() => {
              setPickedTypes([]);
              setTypeAnchor(null);
            }}
          >
            Mostrar todos os tipos
          </MenuItem>
        ) : null}
      </Menu>
      <Menu anchorEl={menuAnchor} open={Boolean(menuAnchor)} onClose={() => setMenuAnchor(null)} slotProps={{ paper: { sx: { minWidth: 230, mt: 0.5 } } }}>
        {team ? (
          <MenuItem onClick={closeMenu(() => changeScope("minha"))}>
            <HiOutlineCalendarDays className="mr-2.5 h-4 w-4" /> Minha agenda
          </MenuItem>
        ) : null}
        {crowd && picked.length === 1 && picked[0] !== meId ? (
          <MenuItem onClick={closeMenu(() => openPerson(picked[0]))}>
            <HiOutlineArrowTopRightOnSquare className="mr-2.5 h-4 w-4" /> Abrir a agenda de {people.find((entry) => entry._id === picked[0])?.name.split(" ")[0]}
          </MenuItem>
        ) : null}
        <MenuItem onClick={closeMenu(() => setCloseOpen(true))}>
          <HiOutlineLockClosed className="mr-2.5 h-4 w-4" /> Fechar minha agenda
        </MenuItem>
        <MenuItem onClick={closeMenu(() => setSchedulingOpen(true))}>
          <HiOutlineLink className="mr-2.5 h-4 w-4" /> Agendamento externo
        </MenuItem>
        {google.configured ? (
          <MenuItem disabled={google.busy} onClick={closeMenu(() => void (google.connected ? google.disconnect() : google.connect()))}>
            <HiOutlineCalendarDays className="mr-2.5 h-4 w-4 shrink-0" />
            <span className="min-w-0">
              {google.connected ? "Desconectar Google Agenda" : "Conectar Google Agenda"}
              {google.connected && google.email ? <span className="block truncate text-xs opacity-70">{google.email}</span> : null}
            </span>
          </MenuItem>
        ) : null}
      </Menu>

      {error ? <p className="mb-4 text-sm text-burgundy">{error}</p> : null}
      {google.configured && !google.connected && !crowd && !person ? (
        <p className="mb-3 text-[13px] text-charcoal/75">
          Seus eventos do Google podem aparecer aqui. Os outros só veem “Ocupado”.{" "}
          <button type="button" disabled={google.busy} className="font-semibold text-tan hover:underline" onClick={() => void google.connect()}>
            {google.busy ? "Abrindo o Google…" : "Conectar Google Agenda"}
          </button>
        </p>
      ) : null}

      <section aria-label="Calendário">
        {isLoading ? (
          <div className={`grid gap-1.5 ${view === "mes" ? "grid-cols-7" : "grid-cols-5"}`}>
            {Array.from({ length: view === "mes" ? 35 : 5 }).map((_, index) => (
              <div key={index} className={`skeleton rounded-2xl ${view === "mes" ? "h-[54px] sm:h-[118px]" : "h-[440px]"}`} />
            ))}
          </div>
        ) : view === "dia" ? (
          <div className={splitLayout}>
            <div className="min-w-0">
              {crowd ? null : birthdayRows}
              <DayTimeline
                date={selectedDate}
                columns={columns}
                colorOf={colorOf}
                typeLabel={typeLabel}
                onSelect={openItem}
                onCreateAt={(time, anchor, columnId) => openCreate(selectedDate, anchor, time, columnId === COMPANY ? "" : columnId)}
                onOpenPerson={openPerson}
              />
            </div>
            {crowd ? (
              <FreeTimes
                date={selectedDate}
                columns={columns.map((column) => (column.person ? { ...column, items: itemsOf(allItems, column.id).filter((item) => item.dueDate === selectedDate) } : column))}
                nameOf={nameOf}
                onPick={(minutes, id, anchor) => {
                  // "Todos juntos": já abre com quem está na tela.
                  const everyone = shownPeople.filter((entry) => !isClosed(entry._id, selectedDate)).map((entry) => entry._id);
                  const owner = id || (everyone.includes(meId) ? meId : everyone[0]);
                  openCreate(selectedDate, anchor.getBoundingClientRect(), toTime(minutes), owner, id ? [] : everyone);
                }}
              />
            ) : (
              <NextDays
                date={selectedDate}
                count={dayItems.length}
                days={Array.from({ length: 7 }, (_, index) => shiftDate(selectedDate, index + 1))}
                itemsOn={itemsOn}
                closedOn={closedOn}
                colorOf={colorOf}
                onOpenDay={(date) => navigate("dia", date)}
              />
            )}
          </div>
        ) : view === "semana" ? (
          crowd ? (
            <TeamWeek
              days={days}
              today={today}
              rows={[
                ...shownPeople.map((entry) => ({
                  id: entry._id,
                  person: entry,
                  title: nameOf(entry),
                  itemsOn: (date: string) => itemsOf(itemsOn(date), entry._id),
                  closedOn: (date: string) => isClosed(entry._id, date),
                })),
                ...(hasCompany ? [{ id: COMPANY, title: "Empresa", itemsOn: (date: string) => companyItems.filter((item) => item.dueDate === date).sort(byTime), closedOn: () => false }] : []),
              ]}
              colorOf={colorOf}
              onOpen={openItem}
              onOpenDay={(date) => navigate("dia", date)}
              onOpenPerson={openPerson}
              onCreate={(date, id, anchor) => openCreate(date, anchor.getBoundingClientRect(), undefined, id === COMPANY ? "" : id)}
            />
          ) : (
            <div className={splitLayout}>
              <WeekColumns
                days={days}
                today={today}
                itemsOn={itemsOn}
                hoursOf={counted}
                closedOn={closedOn}
                birthdaysOn={birthdaysOn}
                typeLabel={typeLabel}
                colorOf={colorOf}
                onOpen={openItem}
                onOpenDay={(date) => navigate("dia", date)}
                onCreate={(date, anchor) => openCreate(date, anchor.getBoundingClientRect())}
              />
              <WeekSummary next={nextItem} today={today} weekItems={counted(days.flatMap(itemsOn))} colorOf={colorOf} colorOfType={colorOfType} typeLabel={typeLabel} onOpen={openItem} />
            </div>
          )
        ) : (
          <div className={splitLayout}>
            <AgendaGrid
              days={days}
              month={month}
              today={today}
              selected={selectedDate}
              itemsOn={itemsOn}
              birthdaysOn={birthdaysOn}
              colorOf={colorOf}
              summary={crowd ? { typeLabel, colorOfType, order: typeOptions.map((option) => option.value) } : undefined}
              closedLabel={closedLabel}
              onPickDay={(date) => navigate("mes", date)}
              onOpenDay={(date) => navigate("dia", date)}
              onOpen={openItem}
              onCreate={(date, anchor) => openCreate(date, anchor.getBoundingClientRect())}
            />
            <DayPanel date={selectedDate} items={dayItems} closed={closedLabel(selectedDate)} team={crowd} birthdays={birthdayRows} colorOf={colorOf} onOpen={openItem} onOpenDay={(date) => navigate("dia", date)} />
          </div>
        )}
      </section>

      <EventPopover open={Boolean(editor)} anchor={shown?.anchor || null} onClose={() => (busy ? undefined : setEditor(null))}>
        {shown ? (
          <EventCard
            key={editorKey}
            item={shown.item}
            draft={shown.draft}
            onChange={(draft) => setEditor((current) => (current ? { ...current, draft } : current))}
            people={people}
            leads={leads.data || []}
            meId={meId}
            googleConnected={google.connected}
            busy={busy}
            error={formError}
            onSave={() => void handleSave()}
            onDelete={() => void handleDelete()}
            onClose={() => setEditor(null)}
            onOpenOrg={switchOrg}
          />
        ) : null}
      </EventPopover>
      <CloseAgendaDialog open={closeOpen} date={selectedDate} today={today} closed={myClosed} onClose={() => setCloseOpen(false)} onChanged={reload} />
      <SchedulingPanel open={schedulingOpen} onClose={() => setSchedulingOpen(false)} />
    </>
  );
}
