import Link from "next/link";
import { HiOutlineStar, HiStar } from "react-icons/hi2";
import EntityAvatar from "@/components/base/Avatar";
import { useAsyncData } from "@/hooks/useAsyncData";
import { diaryApi, type DiaryArea } from "@/lib/diary";
import type { NoteSpace, NoteSpacePerson, PresenceStatus, SpacesLive } from "@/types";

/* Quem está online no espaço (automático, pela presença no site) e o diário de bordo de hoje. */

export function PresenceDot({ status, className = "" }: { status: PresenceStatus; className?: string }) {
  const tone = status === "online" ? "bg-sage" : status === "away" ? "bg-gold" : "bg-charcoal/30";
  return <span className={`block h-2.5 w-2.5 rounded-full border-2 border-surface ${tone} ${className}`} aria-hidden />;
}

export const statusOf = (live: SpacesLive | null, userId: string): PresenceStatus => live?.people[userId]?.status || "offline";

function statusText(live: SpacesLive | null, userId: string) {
  const entry = live?.people[userId];
  if (!entry) return "offline";
  if (entry.status === "online") return entry.since ? `online desde ${new Date(entry.since).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` : "online";
  const minutes = entry.at ? Math.max(1, Math.round((Date.now() - new Date(entry.at).getTime()) / 60_000)) : 0;
  if (entry.status === "away") return minutes ? `ausente há ${minutes} min` : "ausente";
  if (!entry.at) return "offline";
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(entry.at).setHours(0, 0, 0, 0)) / 86_400_000);
  return days === 0 ? `visto às ${new Date(entry.at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` : days === 1 ? "visto ontem" : `visto há ${days} dias`;
}

export function DiaryTodayCard({ area, className = "" }: { area: DiaryArea; className?: string }) {
  const { data } = useAsyncData(() => diaryApi.card(area), [area]);
  const [, month, day] = (data?.date || "").split("-");
  return (
    <Link href={`/diario?area=${area}`} className={`block rounded-2xl border border-tan/35 bg-tan/[0.07] px-3.5 py-3 transition hover:bg-tan/15 ${className}`}>
      <span className="block text-[13.5px] font-semibold text-charcoal">Diário de bordo{day ? ` · ${day}/${month}` : ""}</span>
      <span className="mt-0.5 block text-[12px] text-charcoal/60">
        {data ? (data.total ? `${data.done} de ${data.total} para hoje · abrir ›` : "Nada marcado para hoje · abrir ›") : "abrir ›"}
      </span>
    </Link>
  );
}

interface Props {
  space: NoteSpace;
  live: SpacesLive | null;
  currentUserId: string;
  area: DiaryArea;
  onFavorite: (userId: string, on: boolean) => void;
}

export default function PresencePanel({ space, live, currentUserId, area, onFavorite }: Props) {
  const people: NoteSpacePerson[] = space.people || space.members.map((member) => ({ ...member, role: "editor" as const }));
  const favorites = new Set(live?.favorites || []);
  const pinned = people.filter((person) => favorites.has(person._id));
  const rest = people.filter((person) => !favorites.has(person._id));
  const groups = [
    { label: "Fixados", list: pinned },
    { label: "Online agora", list: rest.filter((person) => statusOf(live, person._id) !== "offline") },
    { label: "Offline", list: rest.filter((person) => statusOf(live, person._id) === "offline") },
  ].filter((group) => group.list.length);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-1">
        {groups.map((group) => (
          <section key={group.label}>
            <p className="label-caps mb-1.5 px-2">{group.label}</p>
            <ul>
              {group.list.map((person) => {
                const fixed = favorites.has(person._id);
                return (
                  <li key={person._id} className="group flex items-center gap-2.5 rounded-xl px-2 py-1.5 hover:bg-charcoal/[0.04]">
                    <span className="relative shrink-0">
                      <EntityAvatar name={person.name} image={person.avatarUrl} size={30} />
                      <PresenceDot status={statusOf(live, person._id)} className="absolute -bottom-0.5 -right-0.5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium text-charcoal">{person._id === currentUserId ? "Você" : person.name}</span>
                      <span className="block truncate text-[11.5px] text-charcoal/50">{statusText(live, person._id)}</span>
                    </span>
                    <button
                      type="button"
                      aria-pressed={fixed}
                      aria-label={fixed ? `Desafixar ${person.name}` : `Fixar ${person.name}`}
                      title={fixed ? "Desafixar" : "Fixar no topo"}
                      className={`shrink-0 rounded-md p-1 transition ${fixed ? "text-tan" : "text-charcoal/30 hover:text-charcoal lg:opacity-0 lg:focus:opacity-100 lg:group-hover:opacity-100"}`}
                      onClick={() => onFavorite(person._id, !fixed)}
                    >
                      {fixed ? <HiStar className="h-4 w-4" /> : <HiOutlineStar className="h-4 w-4" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      <p className="label-caps mb-1.5 mt-3 px-2">Diário de hoje</p>
      <DiaryTodayCard area={area} />
    </div>
  );
}
