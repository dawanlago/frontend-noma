import { useState } from "react";
import { HiOutlineXMark } from "react-icons/hi2";
import EntityAvatar from "@/components/base/Avatar";
import { apiError } from "@/lib/errors";
import { resources } from "@/lib/resources";
import type { NoteSpace, NoteSpacePerson, User } from "@/types";

/*
 * Pessoas do espaço (aba Pessoas do painel direito e botão "Pessoas" do cabeçalho da página).
 * Administrador: admins da empresa, fixos em todo espaço (não mudam nem saem).
 * Pode editar / Só leitura: chave por pessoa. Convite enviado: e-mail sem usuário na empresa (entra como Só leitura).
 * "Adicionar ao espaço" lista quem da equipe ainda não está; "Convidar por e-mail" exige "@" e ponto.
 * Só quem criou o espaço ou um administrador muda as pessoas; os demais só veem a lista.
 */

export const isInviteEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

const ROLE_LABEL = { admin: "Administrador", editor: "Pode editar", viewer: "Só leitura" } as const;

interface Props {
  space: NoteSpace;
  users: User[];
  currentUserId: string;
  onChange: (space: NoteSpace) => void;
}

export default function SpacePeople({ space, users, currentUserId, onChange }: Props) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState("");
  const manage = space.canManage;
  const people: NoteSpacePerson[] = space.people || space.members.map((member) => ({ ...member, role: "editor" as const }));
  const inSpace = new Set(people.map((person) => person._id));
  // Administradores já estão em todo espaço: não aparecem para adicionar.
  const candidates = users.filter((user) => user.isActive !== false && user.role !== "admin" && !inSpace.has(user._id));

  async function run(key: string, action: () => Promise<NoteSpace>, message = "") {
    setBusy(key);
    setError("");
    setNotice("");
    try {
      onChange(await action());
      if (message) setNotice(message);
    } catch (err) {
      setError(apiError(err, "Não foi possível alterar as pessoas do espaço."));
    } finally {
      setBusy("");
    }
  }

  async function invite() {
    const value = email.trim().toLowerCase();
    if (!isInviteEmail(value)) {
      setError("Informe um e-mail com @ e ponto (ex.: nome@empresa.com).");
      return;
    }
    setBusy("invite");
    setError("");
    setNotice("");
    try {
      const result = await resources.notes.spaceMembers.invite(space._id, value);
      onChange(result.data);
      setEmail("");
      setNotice(
        result.meta?.added
          ? "Essa pessoa já é da equipe: entrou no espaço como Só leitura."
          : result.meta?.emailSent
            ? "Convite enviado por e-mail. A pessoa entra como Só leitura ao acessar o Noma."
            : "Convite registrado. A pessoa entra como Só leitura quando tiver acesso ao Noma com esse e-mail.",
      );
    } catch (err) {
      setError(apiError(err, "Não foi possível convidar."));
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="space-y-5">
      <section>
        <p className="label-caps mb-2">
          Pessoas · {people.length + (space.invites?.length || 0)}
        </p>
        <ul className="space-y-1.5">
          {people.map((person) => (
            <li key={person._id} className="flex items-center gap-2.5 rounded-xl bg-charcoal/[0.04] px-3 py-2">
              <EntityAvatar name={person.name || "?"} image={person.avatarUrl} size={28} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-semibold text-charcoal">
                  {person.name || "Usuário removido"}
                  {person._id === currentUserId ? <span className="font-normal text-charcoal/40"> · você</span> : null}
                </span>
                {person.email ? <span className="block truncate text-[11.5px] text-charcoal/45">{person.email}</span> : null}
              </span>
              {person.role === "admin" || !manage ? (
                <span className={`chip shrink-0 ${person.role === "admin" ? "bg-tan/15 text-tan" : "bg-charcoal/[0.06] text-charcoal/60"}`}>{ROLE_LABEL[person.role]}</span>
              ) : (
                <div className="seg shrink-0" role="radiogroup" aria-label={`Papel de ${person.name}`}>
                  {(["editor", "viewer"] as const).map((role) => (
                    <button
                      key={role}
                      type="button"
                      role="radio"
                      aria-checked={person.role === role}
                      disabled={Boolean(busy)}
                      className="seg-item whitespace-nowrap px-2.5 py-1 text-[11.5px]"
                      onClick={() => person.role !== role && void run(`role-${person._id}`, () => resources.notes.spaceMembers.setRole(space._id, person._id, role))}
                    >
                      {ROLE_LABEL[role]}
                    </button>
                  ))}
                </div>
              )}
              {manage && person.role !== "admin" ? (
                <button
                  type="button"
                  className="shrink-0 rounded-md p-1 text-charcoal/35 transition hover:text-burgundy disabled:opacity-40"
                  aria-label={`Remover ${person.name} do espaço`}
                  disabled={Boolean(busy)}
                  onClick={() => void run(`rm-${person._id}`, () => resources.notes.spaceMembers.remove(space._id, person._id))}
                >
                  <HiOutlineXMark className="h-4 w-4" />
                </button>
              ) : null}
            </li>
          ))}
          {(space.invites || []).map((item) => (
            <li key={item._id} className="flex items-center gap-2.5 rounded-xl border border-dashed border-charcoal/15 px-3 py-2">
              <EntityAvatar name={item.email} size={28} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-semibold text-charcoal/75">{item.email}</span>
                <span className="block text-[11.5px] text-charcoal/45">Entra como Só leitura</span>
              </span>
              <span className="chip shrink-0 bg-charcoal/[0.06] text-charcoal/60">Convite enviado</span>
              {manage ? (
                <button
                  type="button"
                  className="shrink-0 rounded-md p-1 text-charcoal/35 transition hover:text-burgundy"
                  aria-label={`Cancelar convite de ${item.email}`}
                  disabled={Boolean(busy)}
                  onClick={() => void run(`inv-${item._id}`, () => resources.notes.spaceMembers.cancelInvite(space._id, item._id))}
                >
                  <HiOutlineXMark className="h-4 w-4" />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
        {!manage ? <p className="mt-2 text-[12px] text-charcoal/45">Só quem criou o espaço ou um administrador muda as pessoas.</p> : null}
      </section>

      {manage ? (
        <>
          <section>
            <p className="label-caps mb-2">Convidar por e-mail</p>
            <form
              className="flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                void invite();
              }}
            >
              <input
                type="text"
                inputMode="email"
                autoComplete="off"
                className="input-search rounded-xl"
                value={email}
                placeholder="nome@empresa.com"
                aria-label="E-mail para convidar"
                onChange={(event) => setEmail(event.target.value)}
              />
              <button type="submit" className="btn-primary shrink-0 rounded-full px-4" disabled={!email.trim() || busy === "invite"}>
                {busy === "invite" ? "Convidando..." : "Convidar"}
              </button>
            </form>
          </section>

          <section>
            <p className="label-caps mb-2">Adicionar ao espaço</p>
            {candidates.length === 0 ? (
              <p className="text-[12.5px] text-charcoal/45">Toda a equipe já está neste espaço.</p>
            ) : (
              <ul className="space-y-1">
                {candidates.map((user) => (
                  <li key={user._id} className="flex items-center gap-2.5 rounded-lg px-1 py-1">
                    <EntityAvatar name={user.name} image={user.avatarUrl} size={26} />
                    <span className="min-w-0 flex-1 truncate text-[13px] text-charcoal">{user.name}</span>
                    <button
                      type="button"
                      className="btn-secondary shrink-0 rounded-full px-3 py-1 text-[12px]"
                      disabled={Boolean(busy)}
                      onClick={() => void run(`add-${user._id}`, () => resources.notes.spaceMembers.add(space._id, user._id))}
                    >
                      Adicionar
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      ) : null}

      {error ? <p className="text-[12.5px] text-burgundy">{error}</p> : null}
      {notice ? <p className="text-[12.5px] text-charcoal/60">{notice}</p> : null}
    </div>
  );
}
