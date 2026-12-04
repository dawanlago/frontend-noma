import type { ReactNode } from "react";
import {
  DEFAULT_IMAGE_DISPLAY,
  IMAGE_MIN_WIDTH,
  IMAGE_WIDTH_PRESETS,
  LOGO_SCALE_MAX,
  LOGO_SCALE_MIN,
  type ImageAlign,
  type ImageDisplay,
  type ImageFit,
} from "@/lib/proposals/model";

function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; title?: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="flex flex-wrap rounded-lg border border-charcoal/10 bg-surface p-0.5" role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <button
          key={String(option.value)}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          title={option.title}
          onClick={() => onChange(option.value)}
          className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
            value === option.value ? "bg-tan text-on-accent shadow-sm" : "text-charcoal/60 hover:text-charcoal"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
      <span className="w-24 flex-none text-xs font-semibold text-charcoal/60">{label}</span>
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

const FIT_OPTIONS: { value: ImageFit; label: string; title: string }[] = [
  { value: "cover", label: "Preencher", title: "Preenche o espaço e corta as bordas se precisar" },
  { value: "contain", label: "Foto inteira", title: "Mostra a foto inteira, sem cortes" },
];

const ALIGN_OPTIONS: { value: ImageAlign; label: string }[] = [
  { value: "left", label: "Esquerda" },
  { value: "center", label: "Centro" },
  { value: "right", label: "Direita" },
];

/**
 * Tamanho (P/M/G/Largura total ou % no controle deslizante), recorte e alinhamento de uma foto.
 * `alignMeaning`: "position" (bloco de imagem: posição na linha) ou "crop" (galeria: lado mantido no recorte).
 */
export function ImageDisplayControls({
  value,
  onChange,
  alignMeaning = "position",
  autoHint,
}: {
  value: ImageDisplay;
  onChange: (value: ImageDisplay) => void;
  alignMeaning?: "position" | "crop";
  autoHint?: string;
}) {
  const set = (patch: Partial<ImageDisplay>) => onChange({ ...value, ...patch });
  const preset = IMAGE_WIDTH_PRESETS.some((item) => item.value === value.width) ? value.width : -1;
  // Na galeria o alinhamento só muda algo quando a foto é recortada; no bloco, quando não ocupa a largura toda.
  const showAlign = alignMeaning === "crop" ? value.fit === "cover" : value.width > 0 && value.width < 100;
  const isDefault =
    value.width === DEFAULT_IMAGE_DISPLAY.width && value.fit === DEFAULT_IMAGE_DISPLAY.fit && value.align === DEFAULT_IMAGE_DISPLAY.align;

  return (
    <div className="space-y-2.5 rounded-xl border border-charcoal/10 bg-beige/50 p-3">
      <Row label="Tamanho">
        <Segmented
          label="Tamanho da imagem"
          value={preset}
          options={IMAGE_WIDTH_PRESETS.map((item) => ({ value: item.value, label: item.label, title: item.title }))}
          onChange={(width) => set({ width })}
        />
      </Row>
      <Row label="Largura">
        <input
          type="range"
          min={IMAGE_MIN_WIDTH}
          max={100}
          step={1}
          value={value.width || 100}
          aria-label="Largura da imagem em porcentagem"
          onChange={(event) => set({ width: Number(event.target.value) })}
          className={`h-1.5 min-w-[120px] flex-1 cursor-pointer accent-tan ${value.width ? "" : "opacity-40"}`}
        />
        <span className="w-20 flex-none text-right text-xs tabular-nums text-charcoal/55">{value.width ? `${value.width}%` : "automático"}</span>
      </Row>
      {!value.width && autoHint ? <p className="pl-0 text-[11px] leading-4 text-charcoal/45 sm:pl-[108px]">{autoHint}</p> : null}
      <Row label="Recorte">
        <Segmented label="Recorte da imagem" value={value.fit} options={FIT_OPTIONS} onChange={(fit) => set({ fit })} />
      </Row>
      {showAlign ? (
        <Row label={alignMeaning === "crop" ? "Manter lado" : "Alinhamento"}>
          <Segmented label="Alinhamento da imagem" value={value.align} options={ALIGN_OPTIONS} onChange={(align) => set({ align })} />
        </Row>
      ) : null}
      {!isDefault ? (
        <button type="button" className="text-xs font-semibold text-charcoal/50 hover:text-charcoal" onClick={() => onChange({ ...DEFAULT_IMAGE_DISPLAY })}>
          Voltar ao padrão
        </button>
      ) : null}
    </div>
  );
}

const LOGO_PRESETS = [
  { value: 70, label: "P" },
  { value: 100, label: "M" },
  { value: 150, label: "G" },
  { value: 200, label: "GG" },
];

/** Tamanho da logo em % do padrão (capa, topo e fechamento). */
export function LogoScaleControl({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  return (
    <div className="space-y-2.5 rounded-xl border border-charcoal/10 bg-beige/50 p-3">
      <Row label="Tamanho">
        <Segmented
          label="Tamanho da logo"
          value={LOGO_PRESETS.some((item) => item.value === value) ? value : -1}
          options={LOGO_PRESETS}
          onChange={onChange}
        />
      </Row>
      <Row label="Ajuste fino">
        <input
          type="range"
          min={LOGO_SCALE_MIN}
          max={LOGO_SCALE_MAX}
          step={5}
          value={value}
          aria-label="Tamanho da logo em porcentagem"
          onChange={(event) => onChange(Number(event.target.value))}
          className="h-1.5 min-w-[120px] flex-1 cursor-pointer accent-tan"
        />
        <span className="w-12 flex-none text-right text-xs tabular-nums text-charcoal/55">{value}%</span>
      </Row>
    </div>
  );
}
