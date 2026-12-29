import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import { HiOutlineArrowPath, HiOutlineArrowTopRightOnSquare, HiOutlineLink } from "react-icons/hi2";
import EntityPicker, { type PickerItem } from "@/components/base/EntityPicker";
import DateInput from "@/components/ui/DateInput";
import { confirmDialog } from "@/components/ui/DialogHost";
import { areaAdminApi, portalUrl } from "@/lib/clientArea";
import { resources } from "@/lib/resources";
import LookSection from "./LookSection";
import { parseEmails } from "./NotifyClient";
import { CheckList, Field, attempt, copyText, type SectionProps } from "./shared";

/** Link do portal: copiar, abrir, trocar ou desativar. */
function LinkCard({ areaId, detail, reload }: SectionProps) {
  const { settings } = detail;
  const url = portalUrl(settings.token);
  return (
    <section className="card p-4 sm:p-6">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 className="text-[17px] font-semibold tracking-tight text-charcoal">Link do cliente</h2>
        <span className={`chip ${settings.isActive ? "bg-sage/[0.12] text-sage" : "bg-burgundy/[0.08] text-burgundy"}`}>{settings.isActive ? "Ativo" : "Desativado"}</span>
        <span className="text-[12.5px] text-charcoal/55">
          {settings.lastVisitAt ? `Último acesso em ${new Date(settings.lastVisitAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}` : "Ainda não acessado"}
        </span>
      </div>
      {settings.isActive ? (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <code className="min-w-0 flex-1 basis-56 truncate rounded-xl bg-charcoal/[0.05] px-3.5 py-2.5 text-[12.5px] text-charcoal/80">{url}</code>
          <button type="button" className="btn-primary" onClick={() => void copyText(url)}>
            <HiOutlineLink className="h-4 w-4" /> Copiar
          </button>
          <a href={url} target="_blank" rel="noopener noreferrer" className="btn-secondary">
            <HiOutlineArrowTopRightOnSquare className="h-4 w-4" /> Abrir
          </a>
        </div>
      ) : (
        <p className="mt-3 text-[13.5px] text-charcoal/70">O cliente não consegue abrir a área até você reativar o link.</p>
      )}
      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-[13px] font-semibold">
        <button
          type="button"
          className="inline-flex items-center gap-1.5 text-charcoal/65 hover:text-charcoal"
          onClick={async () => {
            if (await confirmDialog({ title: "Gerar um novo link?", message: "O link atual para de funcionar na hora.", confirmLabel: "Gerar novo link" })) await attempt(() => areaAdminApi.regenerate(areaId), reload, "Novo link gerado");
          }}
        >
          <HiOutlineArrowPath className="h-4 w-4" /> Gerar novo link
        </button>
        <button
          type="button"
          className={settings.isActive ? "text-charcoal/65 hover:text-burgundy" : "text-tan hover:underline"}
          onClick={async () => {
            if (settings.isActive && !(await confirmDialog({ title: "Desativar o link?", message: "O cliente deixa de acessar a área até você reativar.", confirmLabel: "Desativar", danger: true }))) return;
            await attempt(() => areaAdminApi.update(areaId, { isActive: !settings.isActive }), reload, settings.isActive ? "Link desativado" : "Link reativado");
          }}
        >
          {settings.isActive ? "Desativar link" : "Reativar link"}
        </button>
      </div>
    </section>
  );
}

/** Cliente, projetos ligados, datas e e-mails de aviso. */
function ClientCard({ areaId, detail, reload }: SectionProps) {
  const { area, settings, options } = detail;
  const [name, setName] = useState(area.name);
  const [sigla, setSigla] = useState(area.sigla);
  const [startDate, setStartDate] = useState(area.startDate);
  const [deliveryDate, setDeliveryDate] = useState(area.deliveryDate);
  const [contactId, setContactId] = useState(settings.contact?.id || "");
  const [companyId, setCompanyId] = useState(settings.company?.id || "");
  const [emails, setEmails] = useState(settings.notifyEmails.join(", "));
  const [projectIds, setProjectIds] = useState(settings.projectIds);
  const [hidden, setHidden] = useState(settings.hiddenTaskIds);
  const [notes, setNotes] = useState(settings.internalNotes);
  const [contacts, setContacts] = useState<PickerItem[]>([]);
  const [companies, setCompanies] = useState<PickerItem[]>([]);
  const [saving, setSaving] = useState(false);
  const mail = emails.trim() ? parseEmails(emails) : { emails: [], error: "" };

  useEffect(() => {
    void Promise.all([resources.contacts.list(), resources.companies.list()])
      .then(([contactList, companyList]) => {
        setContacts(contactList.map((item) => ({ id: item._id, label: item.name, sublabel: item.phone || "" })));
        setCompanies(companyList.map((item) => ({ id: item._id, label: item.name })));
      })
      .catch(() => undefined);
  }, []);

  async function save() {
    setSaving(true);
    await attempt(
      () => areaAdminApi.update(areaId, { name, sigla, startDate, deliveryDate, contactId: contactId || null, companyId: companyId || null, projectIds, hiddenTaskIds: hidden, internalNotes: notes, notifyEmails: mail.emails }),
      reload,
      "Área salva",
    );
    setSaving(false);
  }

  return (
    <section className="card p-4 sm:p-6">
      <h2 className="text-[17px] font-semibold tracking-tight text-charcoal">Cliente e vínculos</h2>
      <div className="mt-4 grid gap-x-8 gap-y-6 lg:grid-cols-2">
        <div className="space-y-4">
          <div className="grid grid-cols-[1fr_96px] gap-3">
            <Field label="Nome">
              <input className="input-search" value={name} onChange={(event) => setName(event.target.value)} />
            </Field>
            <Field label="Sigla">
              <input className="input-search" value={sigla} maxLength={12} onChange={(event) => setSigla(event.target.value.toUpperCase())} />
            </Field>
          </div>
          <div>
            <p className="label-caps mb-1">Empresa</p>
            <EntityPicker items={companies} value={companyId} onChange={setCompanyId} placeholder="Buscar empresa" square />
          </div>
          <div>
            <p className="label-caps mb-1">Contato</p>
            <EntityPicker items={contacts} value={contactId} onChange={setContactId} placeholder="Buscar contato" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Início">
              <DateInput className="input-search" value={startDate} onChange={setStartDate} />
            </Field>
            <Field label="Entrega">
              <DateInput className="input-search" value={deliveryDate} onChange={setDeliveryDate} />
            </Field>
          </div>
          <Field label="E-mails que recebem os avisos de aprovação">
            <input className="input-search" inputMode="email" value={emails} placeholder={settings.contact?.email || "cliente@empresa.com"} onChange={(event) => setEmails(event.target.value)} />
            {mail.error ? <span className="mt-1 block text-xs text-burgundy">{mail.error}</span> : null}
          </Field>
        </div>
        <div className="space-y-4">
          <div>
            <p className="label-caps mb-1">Projetos que aparecem</p>
            <CheckList items={options.projects.map((project) => ({ id: project.id, label: project.name, sublabel: project.status }))} value={projectIds} onChange={setProjectIds} empty="Nenhum projeto do contato/empresa. Salve os vínculos para ver os projetos." />
            <p className="mt-1.5 text-xs text-charcoal/55">Nenhum marcado: todos os projetos do cliente, menos os cancelados.</p>
          </div>
          {options.tasks.length ? (
            <div>
              <p className="label-caps mb-1">Demandas escondidas do cliente</p>
              <CheckList items={options.tasks.map((task) => ({ id: task.id, label: task.title, sublabel: task.projectName }))} value={hidden} onChange={setHidden} empty="" />
            </div>
          ) : null}
          <Field label="Observações internas (o cliente não vê)">
            <textarea className="input-search min-h-[80px]" value={notes} onChange={(event) => setNotes(event.target.value)} />
          </Field>
        </div>
      </div>
      <div className="mt-6 flex justify-end">
        <button type="button" className="btn-primary" disabled={saving || Boolean(mail.error)} onClick={() => void save()}>
          {saving ? "Salvando…" : "Salvar"}
        </button>
      </div>
    </section>
  );
}

export default function OverviewSection(props: SectionProps) {
  const router = useRouter();
  const { areaId } = props;
  return (
    <div className="space-y-5">
      <LookSection {...props} />
      <LinkCard {...props} />
      <ClientCard {...props} />
      <button
        type="button"
        className="px-1 text-[13px] font-semibold text-charcoal/55 hover:text-burgundy"
        onClick={async () => {
          if (!(await confirmDialog({ title: "Excluir esta área?", message: "Roteiros, gravações, atas, entregas e mensagens da área são apagados. Projetos, demandas e roteiros da base continuam.", confirmLabel: "Excluir", danger: true }))) return;
          if (await attempt(() => areaAdminApi.remove(areaId), async () => undefined, "Área excluída")) void router.push("/area-do-cliente");
        }}
      >
        Excluir área
      </button>
    </div>
  );
}
