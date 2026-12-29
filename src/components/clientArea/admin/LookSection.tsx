import { useEffect, useRef, useState, type ReactNode } from "react";
import { HiCheck, HiOutlinePhoto } from "react-icons/hi2";
import PortalLogo from "@/components/clientArea/PortalLogo";
import { alertDialog } from "@/components/ui/DialogHost";
import { coverGradient } from "@/lib/boards";
import { areaAdminApi, portalVars, type PortalLook } from "@/lib/clientArea";
import { apiError } from "@/lib/errors";
import { uploadImage } from "@/lib/upload";
import { ACCENTS, CUSTOM_ACCENT, accentOf } from "@/theme/appearance";
import type { SectionProps } from "./shared";

function Options<K extends keyof PortalLook>({ label, field, look, options, onChange }: { label: string; field: K; look: PortalLook; options: [PortalLook[K], string][]; onChange: (patch: Partial<PortalLook>) => void }) {
  return (
    <Row label={label}>
      <div className="seg" role="radiogroup" aria-label={label}>
        {options.map(([value, text]) => (
          <button key={value} type="button" role="radio" aria-checked={look[field] === value} className={`seg-item ${options.length > 4 ? "!px-2.5" : ""}`} onClick={() => onChange({ [field]: value } as Partial<PortalLook>)}>
            {text}
          </button>
        ))}
      </div>
    </Row>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
      <p className="text-[13.5px] font-medium text-charcoal">{label}</p>
      {children}
    </div>
  );
}

/** Miniatura do portal com as escolhas atuais. */
function Preview({ look, detail }: { look: PortalLook; detail: SectionProps["detail"] }) {
  const { area, brand } = detail;
  const logo = <PortalLogo look={look} brand={brand} className="h-5 max-w-[110px]" />;
  const side = look.menu === "lateral";
  const cover = look.coverSize !== "sem";
  return (
    <div style={portalVars(look)} className="overflow-hidden rounded-2xl border border-charcoal/[0.1] bg-canvas p-4 text-charcoal" aria-label="Prévia do portal">
      <div className={`mb-2.5 flex min-h-5 items-center gap-3 ${look.logoPosition === "centro" ? "justify-center" : look.logoPosition === "esquerda" ? "flex-row-reverse justify-between" : "justify-between"}`}>
        {look.logoPosition === "centro" ? null : <span className="text-[10.5px] font-semibold text-charcoal/70">Área do cliente</span>}
        {logo}
      </div>
      {cover ? (
        <div className={`relative flex items-end overflow-hidden rounded-xl bg-cover bg-center ${look.coverSize === "grande" ? "h-28" : "h-14"}`} style={{ backgroundImage: area.cover ? `url("${area.cover}")` : coverGradient(area.id) }}>
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent" />
          <p className="relative p-3 text-[15px] font-semibold text-white">{area.name}</p>
        </div>
      ) : (
        <p className="text-[17px] font-semibold tracking-tight">{area.name}</p>
      )}
      <div className={side ? "mt-3 grid grid-cols-[72px_1fr] gap-3" : "mt-2"}>
        <div className={`flex text-[10.5px] font-semibold ${side ? "flex-col gap-0.5" : "mb-3 gap-3 border-b border-charcoal/[0.1]"}`}>
          {["Início", "Vídeos", "Entregas"].map((tab, index) => (
            <span key={tab} className={side ? `rounded-md px-2 py-1.5 ${index ? "text-charcoal/60" : "bg-charcoal/[0.09]"}` : `border-b-2 py-1.5 ${index ? "border-transparent text-charcoal/60" : "border-tan"}`}>
              {tab}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          {[0, 1].map((n) => (
            <div key={n} className="rounded-xl border border-charcoal/[0.08] bg-surface p-2.5">
              <div className="h-9 rounded-lg bg-charcoal/[0.08]" />
              <div className="mt-2 h-1.5 w-3/4 rounded-full bg-charcoal/25" />
              <div className="mt-2 inline-block rounded-full bg-tan px-2 py-0.5 text-[9px] font-bold text-on-accent">Aprovar</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Aparência do portal: cada escolha salva na hora e aparece na prévia. */
export default function LookSection({ areaId, detail, reload }: SectionProps) {
  const { area } = detail;
  const [look, setLook] = useState(area.look);
  const [busy, setBusy] = useState("");
  const timer = useRef(0);
  const pending = useRef<Partial<PortalLook>>({});
  const input = useRef<HTMLInputElement>(null);
  const target = useRef<"cover" | "logo">("cover");

  const flush = useRef(async () => undefined as void);
  flush.current = async () => {
    window.clearTimeout(timer.current);
    const body = pending.current;
    pending.current = {};
    if (!Object.keys(body).length) return;
    try {
      await areaAdminApi.update(areaId, { look: body });
      await reload();
    } catch (err) {
      setLook(area.look);
      void alertDialog({ title: "A aparência não foi salva", message: apiError(err, "Tente de novo em instantes.") });
    }
  };
  // Saiu da aba antes de salvar: salva agora.
  useEffect(() => () => void flush.current(), []);

  function change(patch: Partial<PortalLook>) {
    setLook((current) => ({ ...current, ...patch }));
    pending.current = { ...pending.current, ...patch };
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush.current(), 500);
  }

  function choose(what: "cover" | "logo") {
    target.current = what;
    input.current?.click();
  }

  async function pick(file?: File) {
    if (!file) return;
    const what = target.current;
    setBusy(what);
    try {
      if (what === "cover") {
        await areaAdminApi.update(areaId, { cover: await uploadImage(file, "projetos", 1800, 0.85) });
        await reload();
      } else change({ logo: "propria", logoUrl: await uploadImage(file, "marca", 800, 0.92) });
    } catch (err) {
      void alertDialog({ title: "A imagem não foi enviada", message: apiError(err, err instanceof Error ? err.message : "Tente de novo.") });
    } finally {
      setBusy("");
      if (input.current) input.current.value = "";
    }
  }

  async function removeCover() {
    setBusy("cover");
    await areaAdminApi.update(areaId, { cover: "" }).then(reload, () => undefined);
    setBusy("");
  }

  return (
    <section className="card p-4 sm:p-6">
      <h2 className="text-[17px] font-semibold tracking-tight text-charcoal">Aparência do portal</h2>
      <p className="mt-0.5 text-[13px] text-charcoal/60">As escolhas são salvas na hora e valem só para este cliente.</p>
      <div className="mt-4 grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="xl:sticky xl:top-24 xl:self-start">
          <Preview look={look} detail={detail} />
        </div>
        <div className="divide-y divide-charcoal/[0.07]">
          <Options label="Tema" field="theme" look={look} onChange={change} options={[["escuro", "Escuro"], ["claro", "Claro"]]} />
          <Row label="Cor de destaque">
            <div className="flex flex-wrap items-center gap-2">
              {ACCENTS.map((accent) => (
                <button
                  key={accent.key}
                  type="button"
                  title={accent.label}
                  aria-label={accent.label}
                  aria-pressed={look.accent === accent.key}
                  className="flex h-7 w-7 items-center justify-center rounded-full text-white transition hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-tan"
                  style={{ background: `hsl(${look.theme === "claro" ? accent.light : accent.dark})` }}
                  onClick={() => change({ accent: accent.key })}
                >
                  {look.accent === accent.key ? <HiCheck className="h-4 w-4 drop-shadow" /> : null}
                </button>
              ))}
              <label title="Outra cor" className="relative flex h-7 w-7 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-charcoal/20 text-[15px] text-charcoal/70" style={look.accent === CUSTOM_ACCENT ? { background: `hsl(${accentOf(CUSTOM_ACCENT, look.custom)[look.theme === "claro" ? "light" : "dark"]})`, color: "white" } : undefined}>
                {look.accent === CUSTOM_ACCENT ? <HiCheck className="h-4 w-4" /> : "+"}
                <input type="color" aria-label="Outra cor" className="absolute inset-0 cursor-pointer opacity-0" value={look.custom || "#c8102e"} onChange={(event) => change({ accent: CUSTOM_ACCENT, custom: event.target.value })} />
              </label>
            </div>
          </Row>
          <Options label="Logo" field="logo" look={look} onChange={(patch) => (patch.logo === "propria" && !look.logoUrl ? choose("logo") : change(patch))} options={[["auto", "Automática"], ["branca", "Branca"], ["preta", "Preta"], ["original", "Original"], ["propria", busy === "logo" ? "Enviando…" : "Outra"], ["nenhuma", "Sem"]]} />
          {look.logo === "propria" ? (
            <Row label="Imagem da logo">
              <button type="button" className="btn-secondary px-3 py-1.5 text-xs" disabled={Boolean(busy)} onClick={() => choose("logo")}>
                Trocar imagem
              </button>
            </Row>
          ) : null}
          {look.logo !== "nenhuma" ? <Options label="Posição da logo" field="logoPosition" look={look} onChange={change} options={[["esquerda", "Esquerda"], ["centro", "Centro"], ["direita", "Direita"]]} /> : null}
          <Options label="Posição do menu" field="menu" look={look} onChange={change} options={[["topo", "No topo"], ["lateral", "Na lateral"]]} />
          <Options label="Capa" field="coverSize" look={look} onChange={change} options={[["grande", "Grande"], ["compacta", "Compacta"], ["sem", "Sem capa"]]} />
          {look.coverSize !== "sem" ? (
            <Row label="Imagem da capa">
              <div className="flex gap-2">
                {area.cover ? (
                  <button type="button" className="text-xs font-semibold text-charcoal/60 hover:text-burgundy" disabled={Boolean(busy)} onClick={() => void removeCover()}>
                    Tirar
                  </button>
                ) : null}
                <button type="button" className="btn-secondary px-3 py-1.5 text-xs" disabled={Boolean(busy)} onClick={() => choose("cover")}>
                  <HiOutlinePhoto className="h-4 w-4" /> {busy === "cover" ? "Enviando…" : area.cover ? "Trocar imagem" : "Enviar imagem"}
                </button>
              </div>
            </Row>
          ) : null}
          <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(event) => void pick(event.target.files?.[0])} />
        </div>
      </div>
    </section>
  );
}
