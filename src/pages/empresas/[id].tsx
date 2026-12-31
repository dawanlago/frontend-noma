import { useEffect, useState } from "react";
import { HiOutlineXMark } from "react-icons/hi2";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import EntityAvatar from "@/components/base/Avatar";
import CompanyForm from "@/components/base/CompanyForm";
import ContactForm from "@/components/base/ContactForm";
import EntityPicker from "@/components/base/EntityPicker";
import Field from "@/components/tools/Field";
import Modal from "@/components/ui/Modal";
import ProfileHeader, { InfoList } from "@/components/base/ProfileHeader";
import PixKey from "@/components/base/PixKey";
import ProfileHistory from "@/components/base/ProfileHistory";
import RelationsCard from "@/components/base/RelationsCard";
import RecordNotes from "@/components/notes/RecordNotes";
import { useCustomFieldDisplay } from "@/components/options/CustomFieldsInputs";
import { useAuth } from "@/contexts/AuthContext";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { apiError } from "@/lib/errors";
import { resources } from "@/lib/resources";
import type { CompanyProfile, Contact } from "@/types";
import { instagramLink } from "@/utils/format";
import { confirmDialog } from "@/components/ui/DialogHost";

export default function CompanyProfilePage() {
  const router = useRouter();
  const id = typeof router.query.id === "string" ? router.query.id : "";
  const { can } = useAuth();
  const { labelOf } = useWorkspace();
  const [profile, setProfile] = useState<CompanyProfile | null>(null);
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState<"edit" | "contact" | "link" | null>(null);
  const [allContacts, setAllContacts] = useState<Contact[] | null>(null);
  const [pick, setPick] = useState("");
  const [linking, setLinking] = useState(false);
  const [linkError, setLinkError] = useState("");
  const customDisplay = useCustomFieldDisplay("company", profile?.company.custom);

  function load() {
    resources.companies
      .profile(id)
      .then(setProfile)
      .catch((err) => setError(apiError(err, "Empresa não encontrada.")));
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => void (id && load()), [id]);

  // Lista da base só quando vai vincular um contato que já existe.
  useEffect(() => {
    if (dialog !== "link" || allContacts !== null) return;
    resources.contacts
      .list()
      .then(setAllContacts)
      .catch(() => setAllContacts([]));
  }, [dialog, allContacts]);

  if (error) return <p className="card p-6 text-sm text-burgundy">{error}</p>;
  if (!profile) return <div className="skeleton h-96" />;
  const { company, contacts } = profile;

  async function setAffinity(affinity: number) {
    const saved = await resources.companies.update(company._id, { affinity });
    setProfile((current) => (current ? { ...current, company: saved } : current));
  }

  /** Vincula um contato da base a esta empresa (ele pode estar em várias; a principal dele não muda). */
  async function linkContact(contactId: string) {
    const contact = (allContacts || []).find((item) => item._id === contactId);
    if (!contact) return;
    setLinking(true);
    setLinkError("");
    try {
      const current = contact.companyIds?.length ? contact.companyIds : contact.companyId ? [contact.companyId] : [];
      await resources.contacts.update(contact._id, { companyIds: [...current.filter((item) => item !== company._id), company._id] });
      setDialog(null);
      setPick("");
      setAllContacts(null);
      load();
    } catch (err) {
      setLinkError(apiError(err, "Não foi possível vincular o contato."));
    } finally {
      setLinking(false);
    }
  }

  async function unlinkContact(contact: Contact) {
    if (!(await confirmDialog({ title: `Desvincular ${contact.name} de ${company.name}?`, message: "O contato continua na base e nas negociações.", confirmLabel: "Desvincular", danger: true }))) return;
    try {
      const current = contact.companyIds?.length ? contact.companyIds : contact.companyId ? [contact.companyId] : [];
      await resources.contacts.update(contact._id, { companyIds: current.filter((item) => item !== company._id) });
      load();
    } catch (err) {
      setError(apiError(err, "Não foi possível desvincular o contato."));
    }
  }

  async function handleDelete() {
    if (!(await confirmDialog({ title: `Excluir a empresa ${company.name}?`, message: "Os contatos continuam na base, sem o vínculo com esta empresa.", confirmLabel: "Excluir", danger: true }))) return;
    await resources.companies.remove(company._id);
    void router.push("/contatos?tipo=empresa");
  }

  return (
    <>
      <Head>
        <title>{`${company.name} | Base de dados | Noma`}</title>
      </Head>
      <ProfileHeader
        backHref="/contatos?tipo=empresa"
        backLabel="Contatos e empresas"
        name={company.name}
        image={company.logo}
        square
        affinity={company.affinity}
        onAffinity={(value) => void setAffinity(value)}
        subtitle={company.taxId ? `CNPJ ${company.taxId}` : "Empresa"}
        chips={
          <>
            {company.kinds.map((kind) => (
              <span key={kind} className="chip bg-tan/10 text-tan">
                {labelOf("relationship", kind)}
              </span>
            ))}
            {(company.tags || []).map((tag) => (
              <span key={`tag-${tag}`} className="chip bg-charcoal/[0.08] text-charcoal/70">
                {labelOf("baseTag", tag)}
              </span>
            ))}
          </>
        }
        actions={
          <>
            {can("crm") ? (
              <Link href={`/crm?novo=1&empresa=${company._id}`} className="btn-secondary">
                Nova negociação
              </Link>
            ) : null}
            <button type="button" className="btn-primary" onClick={() => setDialog("edit")}>
              Editar empresa
            </button>
            {can("base") ? (
              <button type="button" className="btn-secondary !text-burgundy" onClick={() => void handleDelete()}>
                Excluir
              </button>
            ) : null}
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[340px_minmax(0,1fr)]">
        <aside className="space-y-6 self-start">
          <section className="card p-5 sm:p-6">
            <h2 className="mb-2 text-base font-semibold text-charcoal">Dados</h2>
            <InfoList
              items={[
                { label: "E-mail", value: company.email },
                { label: "Telefone", value: company.phone },
                {
                  label: "Instagram",
                  value: company.instagram ? (
                    <a href={instagramLink(company.instagram)} target="_blank" rel="noreferrer" className="text-tan hover:underline">
                      {company.instagram}
                    </a>
                  ) : null,
                },
                {
                  label: "Site",
                  value: company.website ? (
                    <a href={company.website.startsWith("http") ? company.website : `https://${company.website}`} target="_blank" rel="noreferrer" className="text-tan hover:underline">
                      {company.website}
                    </a>
                  ) : null,
                },
                { label: "Nicho", value: company.niche ? labelOf("niche", company.niche) : null },
                ...(company.supplierCategory ? [{ label: "Categoria", value: labelOf("supplierCategory", company.supplierCategory) }] : []),
                ...(company.pixKey ? [{ label: "Chave PIX", value: <PixKey value={company.pixKey} /> }] : []),
                ...customDisplay,
              ]}
            />
            {company.notes ? <p className="mt-4 whitespace-pre-line rounded-lg bg-beige px-3 py-2 text-sm text-charcoal/75">{company.notes}</p> : null}
          </section>
          <section className="card p-5 sm:p-6">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-semibold text-charcoal">
                Contatos vinculados{contacts.length > 1 ? <span className="ml-1.5 text-sm font-medium text-charcoal/45">{contacts.length}</span> : null}
              </h2>
              <button type="button" className="text-sm font-semibold text-tan hover:underline" onClick={() => setDialog("link")}>
                + Adicionar
              </button>
            </div>
            {contacts.length ? (
              <ul className="space-y-2">
                {contacts.map((contact) => (
                  <li key={contact._id} className="flex items-center gap-1 rounded-lg hover:bg-beige">
                    <Link href={`/contatos/${contact._id}`} className="flex min-w-0 flex-1 items-center gap-3 rounded-lg p-1.5">
                      <EntityAvatar name={contact.name} image={contact.photo} size={32} />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-charcoal">{contact.name}</span>
                        <span className="block truncate text-xs text-charcoal/50">{contact.jobRole ? labelOf("jobRole", contact.jobRole) : contact.phone || contact.email}</span>
                      </span>
                    </Link>
                    <button
                      type="button"
                      className="btn-ghost h-8 w-8 shrink-0 text-charcoal/35 hover:!text-burgundy"
                      aria-label={`Desvincular ${contact.name}`}
                      title="Desvincular da empresa"
                      onClick={() => void unlinkContact(contact)}
                    >
                      <HiOutlineXMark className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-charcoal/50">Nenhum contato vinculado.</p>
            )}
          </section>
          <RelationsCard kind="company" id={company._id} />
        </aside>
        <div>
          <div className="mb-6">
            <RecordNotes type="company" id={company._id} />
          </div>
          <p className="mb-3 text-xs text-charcoal/50">O histórico inclui as negociações da empresa e dos contatos vinculados a ela.</p>
          <ProfileHistory history={profile} showCompany />
        </div>
      </div>

      <CompanyForm
        open={dialog === "edit"}
        company={company}
        onClose={() => setDialog(null)}
        onSaved={() => {
          setDialog(null);
          load();
        }}
      />
      <Modal
        open={dialog === "link"}
        onClose={() => setDialog(null)}
        title="Adicionar contato"
        description="Vincule um contato da base ou cadastre um novo. Uma empresa pode ter vários contatos."
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setDialog(null)} disabled={linking}>
              Cancelar
            </button>
            <button type="button" className="btn-primary" disabled={linking || !pick} onClick={() => void linkContact(pick)}>
              {linking ? "Salvando..." : "Vincular"}
            </button>
          </>
        }
      >
        <div className="pt-1">
          <Field label="Contato" group>
            <EntityPicker
              items={(allContacts || [])
                .filter((item) => !contacts.some((linked) => linked._id === item._id))
                .map((item) => ({ id: item._id, label: item.name, sublabel: item.phone || item.email, image: item.photo }))}
              value={pick}
              onChange={setPick}
              loading={allContacts === null}
              placeholder="Buscar contato"
              addLabel="Criar contato"
              onAdd={() => setDialog("contact")}
            />
          </Field>
          {linkError ? <p className="mt-3 text-sm font-medium text-burgundy">{linkError}</p> : null}
        </div>
      </Modal>
      <ContactForm
        open={dialog === "contact"}
        contact={null}
        initial={{ companyId: company._id, kinds: company.kinds }}
        onClose={() => setDialog(null)}
        onSaved={() => {
          setDialog(null);
          load();
        }}
      />
    </>
  );
}
