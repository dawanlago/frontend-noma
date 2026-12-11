import { useRef, useState } from "react";
import { HiOutlineArrowUpTray, HiOutlineLink, HiOutlinePaperClip } from "react-icons/hi2";
import { portalApi, type AreaMaterial } from "@/lib/clientArea";
import { EmptyState, Paragraphs, SectionCard, StatusBadge, usePortal } from "./PortalContext";

export default function PortalAgreements() {
  const { data, openMessage } = usePortal();
  const { plan, materials, teamContacts } = data.area;
  const rows = [
    ["Plano", plan.name],
    ["Vídeos por mês", plan.videosPerMonth ? String(plan.videosPerMonth) : ""],
    ["Vigência", plan.validity],
    ["Prazo de entrega", plan.deliveryDeadline],
  ].filter(([, value]) => value);

  return (
    <div className="grid gap-3 md:grid-cols-2">
      <SectionCard title="Seu plano">
        {rows.length ? (
          <dl className="space-y-2">
            {rows.map(([label, value]) => (
              <div key={label} className="flex items-baseline justify-between gap-3 border-b border-charcoal/[0.06] pb-2 last:border-0">
                <dt className="text-xs text-charcoal/60">{label}</dt>
                <dd className="text-right text-sm font-semibold text-charcoal">{value}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <EmptyState>A Noma vai preencher os dados do seu plano.</EmptyState>
        )}
        {plan.extraInfo ? <Paragraphs text={plan.extraInfo} className="mt-3" /> : null}
      </SectionCard>

      <SectionCard title="Falar com a Noma">
        {teamContacts.length ? (
          <ul className="space-y-2">
            {teamContacts.map((contact) => (
              <li key={contact.id} className="card-muted px-3 py-2.5">
                <p className="text-sm font-semibold text-charcoal">{contact.name}</p>
                <p className="text-xs text-charcoal/60">{[contact.role, contact.phone, contact.email].filter(Boolean).join(" · ")}</p>
              </li>
            ))}
          </ul>
        ) : null}
        <button type="button" className="btn-primary mt-3 w-full" onClick={openMessage}>
          Mandar uma mensagem
        </button>
      </SectionCard>

      <SectionCard title="O que a Noma precisa de você" className="md:col-span-2">
        {materials.length ? (
          <ul className="space-y-2">
            {materials.map((material) => (
              <MaterialRow key={material.id} material={material} />
            ))}
          </ul>
        ) : (
          <EmptyState>Nada pendente por aqui.</EmptyState>
        )}
      </SectionCard>
    </div>
  );
}

function MaterialRow({ material }: { material: AreaMaterial }) {
  const { token, run } = usePortal();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [linking, setLinking] = useState(false);
  const [link, setLink] = useState("");

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    await run(async () => {
      const url = await portalApi.upload(token, file);
      await portalApi.addMaterialFile(token, material.id, file.name, url);
    }, "Arquivo enviado.");
    setBusy(false);
    if (input.current) input.current.value = "";
  };

  const sendLink = async () => {
    setBusy(true);
    if (await run(() => portalApi.addMaterialFile(token, material.id, "Link", link.trim()), "Link enviado.")) {
      setLink("");
      setLinking(false);
    }
    setBusy(false);
  };

  return (
    <li className="card-muted px-3 py-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-charcoal">{material.title}</p>
          {material.description ? <p className="text-xs text-charcoal/60">{material.description}</p> : null}
        </div>
        {material.status === "received" ? (
          <StatusBadge tone="done">Recebido pela Noma</StatusBadge>
        ) : material.files.length ? (
          <StatusBadge tone="progress">Enviado</StatusBadge>
        ) : (
          <StatusBadge tone="attention">Pendente</StatusBadge>
        )}
      </div>
      {material.files.length ? (
        <ul className="mt-2 space-y-1">
          {material.files.map((file) => (
            <li key={file.id} className="flex items-center gap-1.5 text-xs text-charcoal/70">
              <HiOutlinePaperClip className="h-3.5 w-3.5 shrink-0" />
              <a href={file.url} target="_blank" rel="noopener noreferrer" className="truncate hover:text-charcoal">
                {file.name}
              </a>
            </li>
          ))}
        </ul>
      ) : null}
      {material.status !== "received" ? (
        <div className="mt-2.5 flex flex-wrap gap-2">
          <input ref={input} type="file" className="hidden" onChange={(event) => void upload(event.target.files?.[0])} />
          <button type="button" className="btn-secondary px-3 py-1.5 text-xs" disabled={busy} onClick={() => input.current?.click()}>
            <HiOutlineArrowUpTray className="h-4 w-4" /> {busy ? "Enviando…" : "Enviar arquivo"}
          </button>
          <button type="button" className="btn-secondary px-3 py-1.5 text-xs" disabled={busy} onClick={() => setLinking((value) => !value)}>
            <HiOutlineLink className="h-4 w-4" /> Colar link
          </button>
        </div>
      ) : null}
      {linking ? (
        <div className="mt-2 flex gap-2">
          <input className="input-search" placeholder="https://drive.google.com/…" value={link} onChange={(event) => setLink(event.target.value)} />
          <button type="button" className="btn-primary" disabled={!/^https?:\/\/\S+$/i.test(link.trim()) || busy} onClick={sendLink}>
            Enviar
          </button>
        </div>
      ) : null}
    </li>
  );
}
