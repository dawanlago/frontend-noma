import { useEffect, useState } from "react";
import { HiOutlineXMark } from "react-icons/hi2";
import EntityAvatar from "@/components/base/Avatar";
import Select from "@/components/ui/Select";
import { apiError } from "@/lib/errors";
import { resources } from "@/lib/resources";
import { scriptsApi, type ScriptPerson } from "@/lib/scripts/api";
import type { User } from "@/types";

const LEVELS = [
  { value: "view", label: "Pode ver" },
  { value: "edit", label: "Pode editar" },
];

/** "Pessoas com acesso": quem da empresa vê ou edita este roteiro. Salva na hora. */
export default function ScriptPeople({ id }: { id: string }) {
  const [people, setPeople] = useState<ScriptPerson[] | null>(null);
  const [ownerId, setOwnerId] = useState("");
  const [users, setUsers] = useState<User[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    Promise.all([scriptsApi.get(id), resources.users.list()])
      .then(([doc, list]) => {
        if (!alive) return;
        setPeople(doc.sharedWith || []);
        setOwnerId(doc.ownerId);
        setUsers(list.filter((user) => user.isActive !== false));
      })
      .catch((err) => alive && setError(apiError(err, "Não foi possível carregar as pessoas.")));
    return () => {
      alive = false;
    };
  }, [id]);

  async function save(next: ScriptPerson[]) {
    const before = people;
    setPeople(next);
    setError("");
    try {
      setPeople(await scriptsApi.setPeople(id, next));
    } catch (err) {
      setPeople(before);
      setError(apiError(err, "Não foi possível salvar o acesso."));
    }
  }

  const byId = new Map(users.map((user) => [user._id, user]));
  const addable = users
    .filter((user) => user._id !== ownerId && !people?.some((person) => person.userId === user._id))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))
    .map((user) => ({ value: user._id, label: user.name }));

  return (
    <section aria-label="Pessoas com acesso">
      <p className="label-caps mb-2">Pessoas da equipe</p>
      {error ? <p className="mb-2 text-[13px] text-burgundy">{error}</p> : null}
      {people === null ? (
        error ? null : (
          <div className="skeleton h-10" />
        )
      ) : (
        <>
          <Select value="" placeholder={addable.length ? "Dar acesso a alguém" : "Todos já têm acesso"} onChange={(userId) => userId && void save([...people, { userId, level: "view" }])} options={addable} />
          <ul className="mt-2.5 space-y-2">
            {people.map((person) => {
              const user = byId.get(person.userId);
              return (
                <li key={person.userId} className="flex items-center gap-2.5">
                  <EntityAvatar name={user?.name || "?"} image={user?.avatarUrl} size={28} />
                  <span className="min-w-0 flex-1 truncate text-[13.5px] text-charcoal">{user?.name || "Pessoa inativa"}</span>
                  <div className="w-36 shrink-0" aria-label={`Acesso de ${user?.name || "pessoa"}`}>
                    <Select value={person.level} onChange={(level) => void save(people.map((item) => (item.userId === person.userId ? { ...item, level: level as ScriptPerson["level"] } : item)))} options={LEVELS} />
                  </div>
                  <button type="button" className="btn-ghost !h-8 !w-8" aria-label={`Tirar o acesso de ${user?.name || "pessoa"}`} onClick={() => void save(people.filter((item) => item.userId !== person.userId))}>
                    <HiOutlineXMark className="h-4 w-4" />
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-xs text-charcoal/50">A pessoa recebe um aviso com o roteiro. Quem criou e quem vê todos os roteiros já têm acesso.</p>
        </>
      )}
    </section>
  );
}
