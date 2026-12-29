import { useState } from "react";
import PhoneInput from "@/components/ui/PhoneInput";
import { HiOutlinePaperClip, HiOutlineTrash } from "react-icons/hi2";
import { areaAdminApi, type AreaPlan } from "@/lib/clientArea";
import { Field, attempt, type SectionProps } from "./shared";

export default function AgreementsSection({ areaId, detail, reload }: SectionProps) {
  const [plan, setPlan] = useState<AreaPlan>(detail.area.plan);
  const [contacts, setContacts] = useState(detail.area.teamContacts);
  const [materials, setMaterials] = useState(detail.area.materials.map((material) => ({ id: material.id, title: material.title, description: material.description })));
  const [busy, setBusy] = useState(false);
  const saved = new Map(detail.area.materials.map((material) => [material.id, material]));

  const save = async () => {
    setBusy(true);
    await attempt(() => areaAdminApi.update(areaId, { plan, teamContacts: contacts, materials }), reload, "Combinados salvos");
    setBusy(false);
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card space-y-3 p-4">
          <p className="label-caps">Seu plano</p>
          <Field label="Nome do plano">
            <input className="input-search" value={plan.name} onChange={(event) => setPlan({ ...plan, name: event.target.value })} />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Vídeos por mês">
              <input type="number" min={0} className="input-search" value={plan.videosPerMonth || ""} onChange={(event) => setPlan({ ...plan, videosPerMonth: Number(event.target.value) || 0 })} />
            </Field>
            <Field label="Vigência">
              <input className="input-search" placeholder="jan a dez/2027" value={plan.validity} onChange={(event) => setPlan({ ...plan, validity: event.target.value })} />
            </Field>
          </div>
          <Field label="Prazo de entrega">
            <input className="input-search" placeholder="até 7 dias úteis" value={plan.deliveryDeadline} onChange={(event) => setPlan({ ...plan, deliveryDeadline: event.target.value })} />
          </Field>
          <Field label="Mais informações">
            <textarea className="input-search min-h-[80px]" value={plan.extraInfo} onChange={(event) => setPlan({ ...plan, extraInfo: event.target.value })} />
          </Field>
        </section>

        <section className="card space-y-2 p-4">
          <div className="flex items-center justify-between">
            <p className="label-caps">Falar com a Noma (contatos)</p>
            <button type="button" className="text-xs font-semibold text-tan" onClick={() => setContacts([...contacts, { id: "", role: "", name: "", phone: "", email: "" }])}>
              + Contato
            </button>
          </div>
          {contacts.map((contact, index) => {
            const set = (patch: Partial<typeof contact>) => setContacts(contacts.map((item, i) => (i === index ? { ...item, ...patch } : item)));
            return (
              <div key={index} className="card-muted grid grid-cols-2 gap-1.5 p-2">
                <input className="input-search py-1.5" placeholder="Função (Atendimento, Edição…)" value={contact.role} onChange={(event) => set({ role: event.target.value })} />
                <div className="flex gap-1.5">
                  <input className="input-search py-1.5" placeholder="Nome" value={contact.name} onChange={(event) => set({ name: event.target.value })} />
                  <button type="button" className="btn-ghost shrink-0" aria-label="Remover" onClick={() => setContacts(contacts.filter((_, i) => i !== index))}>
                    <HiOutlineTrash className="h-4 w-4" />
                  </button>
                </div>
                <PhoneInput className="input-search py-1.5" placeholder="Telefone" aria-label="Telefone" value={contact.phone} onChange={(phone) => set({ phone })} />
                <input className="input-search py-1.5" placeholder="E-mail" value={contact.email} onChange={(event) => set({ email: event.target.value })} />
              </div>
            );
          })}
          {!contacts.length ? <p className="text-xs text-charcoal/55">Ex.: Atendimento e direção criativa; pessoa da edição.</p> : null}
        </section>
      </div>

      <section className="card space-y-2 p-4">
        <div className="flex items-center justify-between">
          <p className="label-caps">O que a Noma precisa do cliente</p>
          <button type="button" className="text-xs font-semibold text-tan" onClick={() => setMaterials([...materials, { id: "", title: "", description: "" }])}>
            + Material
          </button>
        </div>
        {materials.map((material, index) => {
          const current = material.id ? saved.get(material.id) : undefined;
          const set = (patch: Partial<typeof material>) => setMaterials(materials.map((item, i) => (i === index ? { ...item, ...patch } : item)));
          return (
            <div key={material.id || `new-${index}`} className="card-muted space-y-1.5 p-2.5">
              <div className="flex gap-2">
                <input className="input-search py-1.5" placeholder="Logomarca" value={material.title} onChange={(event) => set({ title: event.target.value })} />
                <button type="button" className="btn-ghost shrink-0" aria-label="Remover" onClick={() => setMaterials(materials.filter((_, i) => i !== index))}>
                  <HiOutlineTrash className="h-4 w-4" />
                </button>
              </div>
              <input className="input-search py-1.5" placeholder="Detalhes (opcional)" value={material.description} onChange={(event) => set({ description: event.target.value })} />
              {current ? (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {current.files.map((file) => (
                    <a key={file.id} href={file.url} target="_blank" rel="noopener noreferrer" className="chip bg-charcoal/[0.06] text-charcoal/75">
                      <HiOutlinePaperClip className="h-3.5 w-3.5" /> {file.name}
                    </a>
                  ))}
                  {!current.files.length ? <span className="text-charcoal/50">Cliente ainda não enviou.</span> : null}
                  <label className="ml-auto flex items-center gap-1.5 font-semibold text-charcoal/75">
                    <input
                      type="checkbox"
                      checked={current.status === "received"}
                      onChange={(event) => void attempt(() => areaAdminApi.receiveMaterial(areaId, current.id, event.target.checked), reload)}
                    />
                    Conferido (o cliente não envia mais)
                  </label>
                </div>
              ) : null}
            </div>
          );
        })}
      </section>

      <div className="flex justify-end">
        <button type="button" className="btn-primary" disabled={busy} onClick={() => void save()}>
          Salvar combinados
        </button>
      </div>
    </div>
  );
}
