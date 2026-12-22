import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/router";
import { HiOutlineArrowPath, HiOutlineArrowTopRightOnSquare, HiOutlineLink, HiOutlinePhoto } from "react-icons/hi2";
import EntityPicker, { type PickerItem } from "@/components/base/EntityPicker";
import DateInput from "@/components/ui/DateInput";
import { confirmDialog } from "@/components/ui/DialogHost";
import { TONE_CLASS, TURN_LABELS, areaAdminApi, portalUrl, turnTone } from "@/lib/clientArea";
import { coverGradient } from "@/lib/boards";
import { uploadImage } from "@/lib/upload";
import { resources } from "@/lib/resources";
import { CheckList, Field, attempt, copyText, type SectionProps } from "./shared";

/** Capa e datas que aparecem no topo do portal. */
function AppearanceCard({ areaId, detail, reload }: SectionProps) {
  const { area } = detail;
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const update = (body: Record<string, string>, message: string) => attempt(() => areaAdminApi.update(areaId, body), reload, message);

  async function pick(file?: File) {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      await update({ cover: await uploadImage(file, "projetos", 1800, 0.85) }, "Capa salva");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível enviar a imagem.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <section className="card overflow-hidden">
      <div className="relative h-40" style={area.cover ? undefined : { backgroundImage: coverGradient(area.id) }}>
        {area.cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={area.cover} alt="Capa do portal" className="h-full w-full object-cover" />
        ) : null}
      </div>
      <div className="p-4">
        <div className="flex flex-wrap items-center gap-2">
          <p className="mr-auto text-[14px] font-semibold text-charcoal">Topo do portal</p>
          {area.cover ? (
            <button type="button" className="btn-ghost text-xs" disabled={busy} onClick={() => void update({ cover: "" }, "Capa removida")}>
              Tirar capa
            </button>
          ) : null}
          <button type="button" className="btn-secondary px-3 py-1.5 text-xs" disabled={busy} onClick={() => input.current?.click()}>
            <HiOutlinePhoto className="h-4 w-4" /> {busy ? "Enviando…" : area.cover ? "Trocar capa" : "Enviar capa"}
          </button>
          <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(event) => void pick(event.target.files?.[0])} />
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field label="Início">
            <DateInput className="input-search" value={area.startDate} onChange={(value) => void update({ startDate: value }, "Data salva")} clearLabel="Limpar data" />
          </Field>
          <Field label="Entrega">
            <DateInput className="input-search" value={area.deliveryDate} onChange={(value) => void update({ deliveryDate: value }, "Data salva")} clearLabel="Limpar data" />
          </Field>
        </div>
        <p className="mt-2 text-xs text-charcoal/55">A imagem aparece larga; prefira uma foto deitada, com o assunto no centro.</p>
        {error ? <p className="mt-2 text-xs text-burgundy">{error}</p> : null}
      </div>
    </section>
  );
}

export default function OverviewSection({ areaId, detail, reload }: SectionProps) {
  const router = useRouter();
  const { settings, options } = detail;
  const [name, setName] = useState(detail.area.name);
  const [sigla, setSigla] = useState(detail.area.sigla);
  const [contactId, setContactId] = useState(settings.contact?.id || "");
  const [companyId, setCompanyId] = useState(settings.company?.id || "");
  const [projectIds, setProjectIds] = useState(settings.projectIds);
  const [hidden, setHidden] = useState(settings.hiddenTaskIds);
  const [notes, setNotes] = useState(settings.internalNotes);
  const [contacts, setContacts] = useState<PickerItem[]>([]);
  const [companies, setCompanies] = useState<PickerItem[]>([]);

  useEffect(() => {
    void Promise.all([resources.contacts.list(), resources.companies.list()])
      .then(([contactList, companyList]) => {
        setContacts(contactList.map((item) => ({ id: item._id, label: item.name, sublabel: item.phone || "" })));
        setCompanies(companyList.map((item) => ({ id: item._id, label: item.name })));
      })
      .catch(() => undefined);
  }, []);

  const url = portalUrl(settings.token);
  const save = () =>
    attempt(
      () => areaAdminApi.update(areaId, { name, sigla, contactId: contactId || null, companyId: companyId || null, projectIds, hiddenTaskIds: hidden, internalNotes: notes }),
      reload,
      "Área salva",
    );

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="space-y-4">
        <AppearanceCard areaId={areaId} detail={detail} reload={reload} />
        <section className="card p-4">
          <p className="label-caps mb-2">Link do cliente</p>
          {settings.isActive ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <code className="min-w-0 flex-1 truncate rounded-xl bg-charcoal/[0.05] px-3 py-2 text-xs text-charcoal/80">{url}</code>
                <button type="button" className="btn-primary" onClick={() => void copyText(url)}>
                  <HiOutlineLink className="h-4 w-4" /> Copiar
                </button>
                <a href={url} target="_blank" rel="noopener noreferrer" className="btn-secondary">
                  <HiOutlineArrowTopRightOnSquare className="h-4 w-4" /> Abrir
                </a>
              </div>
              <p className="mt-2 text-xs text-charcoal/55">
                Quem tiver o link vê só os dados desta área. Observações internas nunca aparecem.{" "}
                {settings.lastVisitAt ? `Último acesso: ${new Date(settings.lastVisitAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}.` : "Ainda não acessado."}
              </p>
            </>
          ) : (
            <p className="text-sm text-burgundy">Link desativado: o cliente não consegue abrir a área.</p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              className="btn-secondary px-3 py-1.5 text-xs"
              onClick={async () => {
                if (await confirmDialog({ title: "Gerar um novo link?", message: "O link atual para de funcionar na hora.", confirmLabel: "Gerar novo link" }))
                  await attempt(() => areaAdminApi.regenerate(areaId), reload, "Novo link gerado");
              }}
            >
              <HiOutlineArrowPath className="h-4 w-4" /> Gerar novo link
            </button>
            <button
              type="button"
              className="btn-secondary px-3 py-1.5 text-xs"
              onClick={async () => {
                if (settings.isActive && !(await confirmDialog({ title: "Desativar o link?", message: "O cliente deixa de acessar a área até você reativar.", confirmLabel: "Desativar", danger: true }))) return;
                await attempt(() => areaAdminApi.update(areaId, { isActive: !settings.isActive }), reload, settings.isActive ? "Link desativado" : "Link reativado");
              }}
            >
              {settings.isActive ? "Desativar link" : "Reativar link"}
            </button>
          </div>
        </section>

        <section className="card p-4">
          <p className="label-caps mb-3">Vídeos da área ({detail.videos.length})</p>
          {detail.videos.length ? (
            <ul className="divide-y divide-charcoal/[0.06]">
              {detail.videos.map((video) => (
                <li key={video.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                  <span className="min-w-0 flex-1 basis-48 truncate text-charcoal">{video.title}</span>
                  <span className="text-xs text-charcoal/55">
                    {video.stepLabel}
                    {video.phaseName ? ` (etapa: ${video.phaseName})` : ""}
                  </span>
                  <span className={`chip ${TONE_CLASS[turnTone(video.turn)]}`}>{TURN_LABELS[video.turn]}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-charcoal/55">Nenhuma demanda nos projetos vinculados. Vincule contato/empresa ou escolha os projetos ao lado.</p>
          )}
          <p className="mt-2 text-xs text-charcoal/50">
            Os vídeos são as demandas dos projetos do cliente. A etapa segue as etapas da área (aba Quadro), a etapa do projeto e o que acontece na área.
          </p>
        </section>

        <section className="card p-4">
          <p className="label-caps mb-2">Com o cliente agora ({detail.attention.length})</p>
          {detail.attention.length ? (
            <ul className="space-y-1 text-sm text-charcoal/80">
              {detail.attention.map((item) => (
                <li key={`${item.kind}-${item.id}`}>• {item.title}</li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-charcoal/55">Nada esperando o cliente.</p>
          )}
        </section>
      </div>

      <section className="card space-y-3 p-4">
        <p className="label-caps">Cliente e vínculos</p>
        <div className="grid grid-cols-[1fr_96px] gap-2">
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
        <div>
          <p className="label-caps mb-1">Projetos</p>
          <CheckList
            items={options.projects.map((project) => ({ id: project.id, label: project.name, sublabel: project.status }))}
            value={projectIds}
            onChange={setProjectIds}
            empty="Nenhum projeto do contato/empresa. Salve os vínculos para ver os projetos."
          />
          <p className="mt-1 text-[11px] text-charcoal/50">Nenhum marcado = todos os projetos do contato/empresa (menos cancelados).</p>
        </div>
        {options.tasks.length ? (
          <div>
            <p className="label-caps mb-1">Esconder da área</p>
            <CheckList items={options.tasks.map((task) => ({ id: task.id, label: task.title, sublabel: task.projectName }))} value={hidden} onChange={setHidden} empty="" />
          </div>
        ) : null}
        <Field label="Observações internas (nunca aparecem para o cliente)">
          <textarea className="input-search min-h-[80px]" value={notes} onChange={(event) => setNotes(event.target.value)} />
        </Field>
        <div className="flex flex-wrap justify-between gap-2 pt-1">
          <button
            type="button"
            className="text-xs font-semibold text-burgundy"
            onClick={async () => {
              if (!(await confirmDialog({ title: "Excluir esta área?", message: "Roteiros, gravações, atas, entregas e mensagens da área são apagados. Projetos, demandas e roteiros da base continuam.", confirmLabel: "Excluir", danger: true }))) return;
              if (await attempt(() => areaAdminApi.remove(areaId), async () => undefined, "Área excluída")) void router.push("/area-do-cliente");
            }}
          >
            Excluir área
          </button>
          <button type="button" className="btn-primary" onClick={() => void save()}>
            Salvar
          </button>
        </div>
      </section>
    </div>
  );
}
