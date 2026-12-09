import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { HiOutlinePlus, HiOutlineStar, HiOutlineXMark, HiStar } from "react-icons/hi2";
import EntityAvatar from "@/components/base/Avatar";
import ContactForm from "@/components/base/ContactForm";
import EntityPicker from "@/components/base/EntityPicker";
import Field from "@/components/tools/Field";
import { confirmDialog } from "@/components/ui/DialogHost";
import Modal from "@/components/ui/Modal";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { leadContactIds } from "@/lib/crm/model";
import { apiError } from "@/lib/errors";
import { resources } from "@/lib/resources";
import type { Contact, Lead } from "@/types";
import { instagramLink, whatsappLink } from "@/utils/format";

interface LeadContactsProps {
  lead: Lead;
  /** Pode vincular, trocar o principal e desvincular. */
  canEdit: boolean;
  onChange: (lead: Lead) => void;
}

/**
 * Contatos da negociação: vários por negociação, com um principal (estrela). O principal é o que
 * aparece nos cartões e o usado pelos atalhos de WhatsApp, e-mail e formulários.
 */
export default function LeadContacts({ lead, canEdit, onChange }: LeadContactsProps) {
  const { labelOf } = useWorkspace();
  const ids = useMemo(() => leadContactIds(lead), [lead]);
  const idsKey = ids.join(",");
  const [contacts, setContacts] = useState<Record<string, Contact>>({});
  const [adding, setAdding] = useState(false);
  const [all, setAll] = useState<Contact[] | null>(null);
  const [pick, setPick] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Dados de cada contato vinculado (nome, foto, cargo, telefone).
  useEffect(() => {
    const missing = ids.filter((id) => !contacts[id]);
    if (!missing.length) return;
    let alive = true;
    void Promise.all(missing.map((id) => resources.contacts.get(id).catch(() => null))).then((list) => {
      if (!alive) return;
      setContacts((current) => {
        const next = { ...current };
        for (const contact of list) if (contact) next[contact._id] = contact;
        return next;
      });
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsKey]);

  useEffect(() => {
    if (!adding || all !== null) return;
    resources.contacts
      .list()
      .then(setAll)
      .catch(() => setAll([]));
  }, [adding, all]);

  async function saveIds(next: string[], fallback: string) {
    setSaving(true);
    setError("");
    try {
      onChange(await resources.leads.update(lead._id, { contactIds: next }));
      return true;
    } catch (err) {
      setError(apiError(err, fallback));
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function add(id: string, contact?: Contact) {
    if (!id || ids.includes(id)) return;
    if (contact) setContacts((current) => ({ ...current, [contact._id]: contact }));
    if (await saveIds([...ids, id], "Não foi possível vincular o contato.")) {
      setAdding(false);
      setPick("");
    }
  }

  async function makePrimary(id: string) {
    if (ids[0] === id) return;
    await saveIds([id, ...ids.filter((item) => item !== id)], "Não foi possível trocar o contato principal.");
  }

  async function remove(id: string) {
    const name = contacts[id]?.name || "este contato";
    const primary = ids[0] === id;
    if (
      !(await confirmDialog({
        title: `Desvincular ${name}?`,
        message: primary && ids.length > 1 ? `${contacts[ids[1]]?.name || "O próximo contato"} passa a ser o principal. O contato continua na base.` : "O contato continua na base.",
        confirmLabel: "Desvincular",
        danger: true,
      }))
    )
      return;
    await saveIds(
      ids.filter((item) => item !== id),
      "Não foi possível desvincular o contato.",
    );
  }

  const primary = ids[0] ? contacts[ids[0]] : undefined;
  const pickable = (all || []).filter((contact) => !ids.includes(contact._id));

  return (
    <section className="card p-5 sm:p-6" aria-label="Contatos">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-charcoal">
          Contatos{ids.length > 1 ? <span className="ml-1.5 text-sm font-medium text-charcoal/45">{ids.length}</span> : null}
        </h2>
        {canEdit && ids.length ? (
          <button type="button" className="inline-flex items-center gap-1 text-sm font-semibold text-tan hover:underline" onClick={() => setAdding(true)}>
            <HiOutlinePlus className="h-4 w-4" /> Adicionar
          </button>
        ) : null}
      </div>

      {ids.length ? (
        <ul className="-mx-1.5 space-y-1">
          {ids.map((id, index) => {
            const contact = contacts[id];
            const isPrimary = index === 0;
            const role = contact?.jobRole ? labelOf("jobRole", contact.jobRole) : "";
            return (
              <li key={id} className="group flex items-center gap-2 rounded-lg p-1.5 hover:bg-beige">
                <Link href={`/contatos/${id}`} className="flex min-w-0 flex-1 items-center gap-3">
                  <EntityAvatar name={contact?.name || "?"} image={contact?.photo} size={38} />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-charcoal">{contact?.name || (index === 0 ? lead.contactName : "") || "Carregando…"}</span>
                    <span className="block truncate text-xs text-charcoal/55">
                      {[isPrimary ? "Principal" : "", role || contact?.phone || contact?.email || ""].filter(Boolean).join(" · ") || "Ver perfil"}
                    </span>
                  </span>
                </Link>
                {canEdit ? (
                  <>
                    <button
                      type="button"
                      className={`btn-ghost h-8 w-8 shrink-0 ${isPrimary ? "text-gold" : "text-charcoal/35 hover:text-gold"}`}
                      aria-label={isPrimary ? `${contact?.name || "Contato"} é o principal` : `Tornar ${contact?.name || "contato"} o principal`}
                      title={isPrimary ? "Contato principal" : "Tornar principal"}
                      aria-pressed={isPrimary}
                      disabled={saving}
                      onClick={() => void makePrimary(id)}
                    >
                      {isPrimary ? <HiStar className="h-4 w-4" /> : <HiOutlineStar className="h-4 w-4" />}
                    </button>
                    <button
                      type="button"
                      className="btn-ghost h-8 w-8 shrink-0 text-charcoal/35 hover:!text-burgundy"
                      aria-label={`Desvincular ${contact?.name || "contato"}`}
                      title="Desvincular"
                      disabled={saving}
                      onClick={() => void remove(id)}
                    >
                      <HiOutlineXMark className="h-4 w-4" />
                    </button>
                  </>
                ) : isPrimary ? (
                  <HiStar className="h-4 w-4 shrink-0 text-gold" aria-label="Contato principal" />
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <>
          <p className="mb-3 text-sm text-charcoal/50">Esta negociação ainda não tem um contato.</p>
          {canEdit ? (
            <button type="button" className="btn-secondary" onClick={() => setAdding(true)}>
              Vincular contato
            </button>
          ) : null}
        </>
      )}

      {/* Atalhos sempre do contato principal. */}
      {primary && (primary.phone || primary.email || primary.instagram) ? (
        <div className="mt-4 flex flex-wrap gap-2 text-sm">
          {primary.phone ? (
            <a href={whatsappLink(primary.phone)} target="_blank" rel="noreferrer" className="btn-secondary !py-1.5" title={`WhatsApp de ${primary.name}`}>
              WhatsApp
            </a>
          ) : null}
          {primary.email ? (
            <a href={`mailto:${primary.email}`} className="btn-secondary !py-1.5" title={`E-mail para ${primary.name}`}>
              E-mail
            </a>
          ) : null}
          {primary.instagram ? (
            <a href={instagramLink(primary.instagram)} target="_blank" rel="noreferrer" className="btn-secondary !py-1.5">
              Instagram
            </a>
          ) : null}
        </div>
      ) : null}
      {error ? <p className="mt-3 text-sm font-medium text-burgundy">{error}</p> : null}

      <Modal
        open={adding}
        onClose={() => setAdding(false)}
        title={ids.length ? "Adicionar contato" : "Vincular contato"}
        description={ids.length ? "O primeiro contato continua como principal; dá para trocar na estrela." : "Escolha um contato da base ou cadastre um novo sem sair da negociação."}
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setAdding(false)} disabled={saving}>
              Cancelar
            </button>
            <button type="button" className="btn-primary" disabled={saving || !pick} onClick={() => void add(pick)}>
              {saving ? "Salvando..." : "Vincular"}
            </button>
          </>
        }
      >
        <div className="pt-1">
          <Field label="Contato" group>
            <EntityPicker
              items={pickable.map((contact) => ({ id: contact._id, label: contact.name, sublabel: contact.phone || contact.email, image: contact.photo }))}
              value={pick}
              onChange={setPick}
              loading={all === null}
              placeholder="Buscar contato"
              addLabel="Criar contato"
              onAdd={() => {
                // O cadastro abre no lugar do seletor (um painel por vez).
                setAdding(false);
                setFormOpen(true);
              }}
            />
          </Field>
          {error ? <p className="mt-3 text-sm font-medium text-burgundy">{error}</p> : null}
        </div>
      </Modal>

      <ContactForm
        open={formOpen}
        contact={null}
        allowReuse
        initial={{ kinds: ["lead"], companyId: lead.companyId || "" }}
        onClose={() => setFormOpen(false)}
        onSaved={(contact) => {
          setFormOpen(false);
          setAll((current) => (current ? [...current, contact] : current));
          void add(contact._id, contact);
        }}
      />
    </section>
  );
}
