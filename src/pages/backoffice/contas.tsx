import { useCallback, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { HiOutlineMagnifyingGlass, HiOutlinePlus } from "react-icons/hi2";
import AccountForm from "@/components/backoffice/AccountForm";
import BackofficeShell from "@/components/backoffice/BackofficeShell";
import ChargeForm from "@/components/backoffice/ChargeForm";
import InviteModal from "@/components/backoffice/InviteModal";
import PersonForm from "@/components/backoffice/PersonForm";
import { AccountChip, ChargeChip, CourtesyChip, Empty, LoadError, useLoad } from "@/components/backoffice/parts";
import { confirmDialog } from "@/components/ui/DialogHost";
import Modal from "@/components/ui/Modal";
import { showToast } from "@/components/ui/Toast";
import { backofficeApi, formatCents, type BoOrg } from "@/lib/backoffice";
import { apiError } from "@/lib/errors";
import { formatDate, formatDateOnly, formatDateTime, getInitials, whatsappLink } from "@/utils/format";

const load = async () => {
  const [accounts, settings] = await Promise.all([backofficeApi.accounts(), backofficeApi.settings()]);
  return { accounts, settings };
};

const TABS = [
  { value: "", label: "Todas", match: () => true },
  { value: "clientes", label: "Clientes", match: (org: BoOrg) => org.external },
  { value: "casa", label: "Da Noma", match: (org: BoOrg) => !org.external },
  { value: "atraso", label: "Em atraso", match: (org: BoOrg) => org.overdue.count > 0 },
  { value: "sem-acesso", label: "Sem acesso", match: (org: BoOrg) => org.state !== "active" },
];

const linkButton = "text-xs font-semibold text-tan hover:underline";

/** Como a conta está sendo cobrada, em uma linha. */
function billingText(org: BoOrg) {
  if (org.overdue.count) return <span className="font-semibold text-burgundy">{formatCents(org.overdue.cents)} em atraso</span>;
  if (org.courtesy) return org.courtesy.endsAt ? `Cortesia até ${formatDateOnly(org.courtesy.endsAt)}` : "Cortesia sem validade";
  if (org.open.count) return `${formatCents(org.open.cents)} a receber`;
  return <span className="text-charcoal/50">Sem cobrança</span>;
}

function Block({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="border-t border-charcoal/[0.08] py-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="text-[14px] font-semibold text-charcoal">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Ficha da conta: pessoas, cobranças e cortesias, com as ações. */
function AccountDrawer({ id, onClose, onEdit, onCharge, onInvite, onAddPerson, onChanged }: { id: string; onClose: () => void; onEdit: (org: BoOrg) => void; onCharge: (org: BoOrg) => void; onInvite: (invite: { name: string; link: string }) => void; onAddPerson: (org: BoOrg, initial?: { name: string; email: string }) => void; onChanged: () => void }) {
  const { data, error, reload } = useLoad(useCallback(() => backofficeApi.account(id), [id]));

  async function toggleBlock() {
    if (!data) return;
    const block = data.state !== "blocked";
    const ok = await confirmDialog({
      title: block ? `Bloquear ${data.name}?` : `Liberar ${data.name}?`,
      message: block
        ? `${data.users === 1 ? "A pessoa desta conta deixa" : `As ${data.users} pessoas desta conta deixam`} de entrar agora. Os dados ficam guardados e você pode liberar depois.`
        : "As pessoas desta conta voltam a entrar no Noma.",
      confirmLabel: block ? "Bloquear" : "Liberar",
      danger: block,
    });
    if (!ok) return;
    try {
      await backofficeApi.updateAccount(id, { block });
      showToast({ message: block ? "Conta bloqueada." : "Conta liberada." });
      await reload();
      onChanged();
    } catch (err) {
      showToast({ message: apiError(err, "Não foi possível mudar o acesso.") });
    }
  }

  async function removePerson(person: { _id: string; name: string }) {
    if (!data) return;
    const ok = await confirmDialog({
      title: `Tirar o acesso de ${person.name}?`,
      message: `A pessoa deixa de ver ${data.name}. O login dela e as outras contas continuam iguais.`,
      confirmLabel: "Tirar acesso",
      danger: true,
    });
    if (!ok) return;
    try {
      await backofficeApi.removePerson(id, person._id);
      showToast({ message: "Acesso retirado." });
      await reload();
      onChanged();
    } catch (err) {
      showToast({ message: apiError(err, "Não foi possível tirar o acesso.") });
    }
  }

  // O e-mail do responsável é só um contato: sem vínculo, ele não entra na conta.
  const contactEmail = data?.contact.email.toLowerCase() || "";
  const contactWithoutAccess = Boolean(data?.external && contactEmail && !data.people.some((person) => person.email.toLowerCase() === contactEmail));

  return (
    <Modal open variant="drawer" size="lg" title={data?.name || "Conta"} description={data ? `${data.external ? "Cliente" : "Empresa da Noma"} · desde ${formatDate(data.createdAt)}` : undefined} onClose={onClose}>
      {error ? (
        <LoadError message={error} onRetry={() => void reload()} />
      ) : !data ? (
        <div className="skeleton h-72 rounded-2xl" />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 pb-5">
            <AccountChip state={data.state} />
            <span className="ml-auto flex flex-wrap gap-2">
              <button type="button" className="btn-primary !py-1.5" onClick={() => onCharge(data)}>
                Gerar cobrança
              </button>
              <button type="button" className="btn-secondary !py-1.5" onClick={() => onEdit(data)}>
                Editar
              </button>
              {data.isPrimary ? null : (
                <button type="button" className="btn-secondary !py-1.5" onClick={() => void toggleBlock()}>
                  {data.state === "blocked" ? "Liberar" : "Bloquear"}
                </button>
              )}
            </span>
          </div>
          <dl className="grid grid-cols-3 gap-3 pb-5">
            {[
              ["Recebido até hoje", formatCents(data.receivedCents)],
              ["A receber", formatCents(data.open.cents)],
              ["Em atraso", formatCents(data.overdue.cents)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-2xl bg-charcoal/[0.04] p-3.5">
                <dt className="stat-label">{label}</dt>
                <dd className="mt-1 text-[15px] font-semibold tabular-nums text-charcoal sm:text-lg">{value}</dd>
              </div>
            ))}
          </dl>
          <Block title="Responsável">
            {data.contact.name || data.contact.email || data.contact.phone ? (
              <p className="text-[13px] leading-6 text-charcoal/75">
                <span className="font-semibold text-charcoal">{data.contact.name}</span>
                {data.contact.email ? ` · ${data.contact.email}` : ""}
                {data.contact.phone ? (
                  <>
                    {" · "}
                    <a className="font-semibold text-tan hover:underline" href={whatsappLink(data.contact.phone)} target="_blank" rel="noreferrer">
                      {data.contact.phone}
                    </a>
                  </>
                ) : null}
              </p>
            ) : (
              <p className="text-[13px] text-charcoal/55">Ainda sem responsável. Use “Editar” para informar.</p>
            )}
            {contactWithoutAccess ? (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-tan/10 p-3.5 text-[13px] text-charcoal">
                <span className="min-w-0 flex-1 basis-56">O e-mail do responsável ainda não tem acesso a esta conta.</span>
                <button type="button" className="btn-primary shrink-0 !py-1.5" onClick={() => onAddPerson(data, { name: data.contact.name, email: data.contact.email })}>
                  Dar acesso
                </button>
              </div>
            ) : null}
          </Block>
          <Block
            title={`Pessoas com acesso (${data.people.length})`}
            action={
              data.external ? (
                <button type="button" className={linkButton} onClick={() => onAddPerson(data)}>
                  Adicionar pessoa
                </button>
              ) : null
            }
          >
            {data.people.length ? (
              <ul className="space-y-3">
                {data.people.map((person) => (
                  <li key={person._id} className="flex items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-tan/15 text-xs font-semibold text-tan">{getInitials(person.name)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold text-charcoal">
                        {person.name} <span className="font-normal text-charcoal/55">· {person.role}</span>
                      </span>
                      <span className="block truncate text-xs text-charcoal/55">
                        {person.email} · {person.lastSeenAt ? `usou em ${formatDateTime(person.lastSeenAt)}` : "sem uso registrado"}
                      </span>
                    </span>
                    {person.canInvite ? (
                      <button
                        type="button"
                        className={`${linkButton} shrink-0`}
                        onClick={() =>
                          void backofficeApi
                            .invitePerson(data._id, person._id)
                            .then((result) => onInvite({ name: person.name, link: result.invite }))
                            .catch((err) => showToast({ message: apiError(err, "Não foi possível gerar o convite.") }))
                        }
                      >
                        Novo convite
                      </button>
                    ) : null}
                    {person.canRemove ? (
                      <button type="button" className={`${linkButton} shrink-0`} onClick={() => void removePerson(person)}>
                        Tirar acesso
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[13px] text-charcoal/55">Ninguém com vínculo direto nesta conta.</p>
            )}
          </Block>
          <Block
            title={`Cobranças (${data.charges.length})`}
            action={
              <Link href="/backoffice/cobrancas" className={linkButton}>
                Ir para Cobranças
              </Link>
            }
          >
            {data.charges.length ? (
              <ul className="max-h-72 overflow-y-auto">
                {data.charges.map((charge) => (
                  <li key={charge._id} className="flex items-center gap-3 border-b border-charcoal/[0.06] py-2.5 text-[13px] last:border-0">
                    <span className="w-20 shrink-0 tabular-nums text-charcoal/65">{formatDateOnly(charge.dueDate)}</span>
                    <span className="min-w-0 flex-1 truncate text-charcoal">{charge.description}</span>
                    <span className="shrink-0 font-semibold tabular-nums text-charcoal">{formatCents(charge.amountCents)}</span>
                    <ChargeChip state={charge.state} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[13px] text-charcoal/55">Nenhuma cobrança ligada a esta conta.</p>
            )}
          </Block>
          <Block
            title="Cortesia"
            action={
              <Link href="/backoffice/cortesias" className={linkButton}>
                Ir para Cortesias
              </Link>
            }
          >
            {data.courtesies.length ? (
              <ul className="space-y-2">
                {data.courtesies.map((item) => (
                  <li key={item._id} className="flex items-center justify-between gap-3 text-[13px] text-charcoal/75">
                    <span>
                      {item.endsAt ? `Até ${formatDateOnly(item.endsAt)}` : "Sem validade"}
                      {item.reason ? ` · ${item.reason}` : ""}
                    </span>
                    <CourtesyChip state={item.state} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[13px] text-charcoal/55">Esta conta não tem cortesia.</p>
            )}
          </Block>
        </>
      )}
    </Modal>
  );
}

function Accounts({ creating, closeCreate }: { creating: boolean; closeCreate: () => void }) {
  const router = useRouter();
  const { data, error, reload } = useLoad(load);
  const [q, setQ] = useState("");
  const [tab, setTab] = useState("");
  const [editing, setEditing] = useState<BoOrg | null>(null);
  const [charging, setCharging] = useState<BoOrg | null>(null);
  const [invite, setInvite] = useState<{ name: string; link: string; emailed: boolean } | null>(null);
  const [adding, setAdding] = useState<{ org: BoOrg; initial?: { name: string; email: string } } | null>(null);
  const openId = typeof router.query.conta === "string" ? router.query.conta : "";
  // Muda a cada alteração feita por cima da ficha, para ela recarregar.
  const [version, setVersion] = useState(0);

  const accounts = data?.accounts;
  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    const match = TABS.find((item) => item.value === tab)!.match;
    return (accounts || []).filter((org) => match(org) && (!term || `${org.name} ${org.contact.name} ${org.contact.email}`.toLowerCase().includes(term)));
  }, [accounts, q, tab]);

  if (error) return <LoadError message={error} onRetry={() => void reload()} />;
  if (!data) return <div className="skeleton h-72 rounded-3xl" />;

  const show = (id: string) => void router.push({ pathname: router.pathname, query: id ? { conta: id } : {} }, undefined, { shallow: true });
  const refresh = () => {
    setVersion((value) => value + 1);
    void reload();
  };

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="seg" role="tablist" aria-label="Filtrar contas">
          {TABS.map((item) => (
            <button key={item.value} type="button" role="tab" aria-selected={tab === item.value} className="seg-item" onClick={() => setTab(item.value)}>
              {item.label} <span className="opacity-60">{data.accounts.filter(item.match).length}</span>
            </button>
          ))}
        </div>
        <label className="relative min-w-[200px] flex-1 sm:max-w-xs">
          <span className="sr-only">Buscar conta</span>
          <HiOutlineMagnifyingGlass className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal/45" aria-hidden />
          <input type="search" className="input-search !pl-9" placeholder="Conta ou responsável" value={q} onChange={(event) => setQ(event.target.value)} />
        </label>
      </div>
      <div className="card overflow-x-auto">
        {rows.length ? (
          <table className="data-table min-w-[820px] text-left text-[13px]">
            <thead>
              <tr>
                {["Conta", "Responsável", "Pessoas", "Cobrança", "Acesso", "Criada em"].map((label) => (
                  <th key={label} className="px-4 py-3">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((org) => (
                <tr key={org._id} className="cursor-pointer" onClick={() => show(org._id)}>
                  <td className="max-w-[260px] px-4 py-3">
                    <button type="button" className="block max-w-full truncate text-left font-semibold text-charcoal hover:underline">
                      {org.name}
                    </button>
                    <span className="block text-xs text-charcoal/55">{org.external ? (org.kind === "pessoal" ? "Cliente · pessoa física" : "Cliente") : "Empresa da Noma"}</span>
                  </td>
                  <td className="max-w-[240px] px-4 py-3 text-charcoal/75">
                    <span className="block truncate">{org.contact.name || "—"}</span>
                    <span className="block truncate text-xs text-charcoal/55">{org.contact.email}</span>
                  </td>
                  <td className="px-4 py-3 tabular-nums text-charcoal/75">{org.users}</td>
                  <td className="px-4 py-3 tabular-nums text-charcoal/75">{billingText(org)}</td>
                  <td className="px-4 py-3">
                    <AccountChip state={org.state} />
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 tabular-nums text-charcoal/75">{formatDate(org.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Empty>{tab === "clientes" && !q ? "Nenhum cliente ainda. Use “Nova conta” para cadastrar a primeira agência." : "Nenhuma conta com estes filtros."}</Empty>
        )}
      </div>

      {openId ? <AccountDrawer key={`${openId}:${version}`} id={openId} onClose={() => show("")} onEdit={setEditing} onCharge={setCharging} onInvite={(next) => setInvite({ ...next, emailed: false })} onAddPerson={(org, initial) => setAdding({ org, initial })} onChanged={() => void reload()} /> : null}
      {creating || editing ? (
        <AccountForm
          account={editing}
          emailReady={data.settings.emailReady}
          onClose={() => {
            setEditing(null);
            closeCreate();
          }}
          onSaved={(created) => {
            setEditing(null);
            closeCreate();
            if (created?.invite) setInvite({ name: created.name, link: created.invite, emailed: created.emailed });
            else showToast({ message: created ? "Conta criada. A pessoa já tem cadastro: entra com a mesma senha e troca de conta no nome da empresa, no topo." : "Conta atualizada." });
            refresh();
          }}
        />
      ) : null}
      {adding ? (
        <PersonForm
          account={adding.org}
          initial={adding.initial}
          emailReady={data.settings.emailReady}
          onClose={() => setAdding(null)}
          onSaved={(result) => {
            setAdding(null);
            if (result.invite) setInvite({ name: result.name, link: result.invite, emailed: result.emailed });
            else showToast({ message: `Acesso liberado. ${result.name} entra com a mesma senha e troca de conta no nome da empresa, no topo.` });
            refresh();
          }}
        />
      ) : null}
      {charging ? (
        <ChargeForm
          charge={null}
          account={charging}
          accounts={data.accounts}
          onClose={() => setCharging(null)}
          onSaved={(message) => {
            setCharging(null);
            showToast({ message });
            refresh();
          }}
        />
      ) : null}
      {invite ? <InviteModal {...invite} onClose={() => setInvite(null)} /> : null}
    </>
  );
}

export default function BackofficeAccounts() {
  const [creating, setCreating] = useState(false);
  return (
    <BackofficeShell
      title="Contas"
      description="Agências e empresas que usam o Noma. Cada uma só vê os próprios dados."
      actions={
        <button type="button" className="btn-primary" onClick={() => setCreating(true)}>
          <HiOutlinePlus className="h-4 w-4" /> Nova conta
        </button>
      }
    >
      <Accounts creating={creating} closeCreate={() => setCreating(false)} />
    </BackofficeShell>
  );
}
