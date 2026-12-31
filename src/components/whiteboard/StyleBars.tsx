import { useState, type ReactNode } from "react";
import {
  LuAlignCenter,
  LuAlignLeft,
  LuAlignRight,
  LuArrowLeftRight,
  LuAtSign,
  LuBold,
  LuChevronsDownUp,
  LuChevronsUpDown,
  LuEllipsis,
  LuLink2,
  LuMoveRight,
  LuSpline,
  LuSquare,
  LuTrash2,
  LuType,
} from "react-icons/lu";
import {
  COLORS,
  CORNERS,
  FONTS,
  LINK_COLOR,
  LINK_DASHES,
  LINK_SHAPES,
  LINK_TIPS,
  MAX_FONT,
  MIN_FONT,
  type BoardItem,
  type BoardLink,
  type ItemType,
} from "@/lib/whiteboard/types";

/* Barrinhas que aparecem junto do cartão ou da ligação selecionada. */

const BAR = "flex max-w-full items-center gap-0.5 overflow-x-auto rounded-full border border-charcoal/10 bg-surface p-1 shadow-soft [scrollbar-width:none]";
const PANEL = "mt-1.5 w-max max-w-[min(300px,90vw)] rounded-2xl border border-charcoal/10 bg-surface p-3 shadow-soft";

export function BarButton({ label, active, danger, onClick, children, disabled }: { label: string; active?: boolean; danger?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={`flex h-9 min-w-9 shrink-0 items-center justify-center rounded-full px-2 text-[16px] transition disabled:opacity-35 ${
        active ? "bg-charcoal/[0.14] text-charcoal" : danger ? "text-charcoal/70 hover:bg-burgundy/15 hover:text-burgundy" : "text-charcoal/75 hover:bg-charcoal/[0.08] hover:text-charcoal"
      }`}
    >
      {children}
    </button>
  );
}

function Choice({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={active} onClick={onClick} className={`rounded-lg px-2.5 py-1.5 text-[12.5px] font-medium ${active ? "bg-tan/20 text-tan" : "bg-charcoal/[0.06] text-charcoal/75 hover:bg-charcoal/[0.1]"}`}>
      {children}
    </button>
  );
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="[&:not(:first-child)]:mt-3">
      <p className="mb-1.5 text-[11.5px] text-charcoal/50">{label}</p>
      <div className="flex flex-wrap items-center gap-1.5">{children}</div>
    </div>
  );
}

function Colors({ value, onChange, allowDefault }: { value: string; onChange: (color: string) => void; allowDefault?: string }) {
  return (
    <Group label="Cor">
      {allowDefault ? (
        <button type="button" aria-label="Cor padrão" title="Cor padrão" aria-pressed={!value} className={`h-7 w-7 rounded-full border-2 ${value ? "border-transparent" : "border-tan"}`} style={{ background: allowDefault }} onClick={() => onChange("")} />
      ) : null}
      {COLORS.map((color) => (
        <button
          key={color.value}
          type="button"
          aria-label={color.label}
          title={color.label}
          aria-pressed={value.toLowerCase() === color.value.toLowerCase()}
          className={`h-7 w-7 rounded-full border-2 ${value.toLowerCase() === color.value.toLowerCase() ? "border-tan" : "border-transparent"}`}
          style={{ background: color.value }}
          onClick={() => onChange(color.value)}
        />
      ))}
      <label className="relative flex h-7 w-7 cursor-pointer items-center justify-center overflow-hidden rounded-full" title="Outra cor" style={{ background: "conic-gradient(#e88573,#f3d673,#93c79a,#7cc7c0,#93b2de,#b9a0de,#e88573)" }}>
        <input type="color" className="absolute inset-0 cursor-pointer opacity-0" aria-label="Outra cor" value={/^#[0-9a-f]{6}$/i.test(value) ? value : "#93b2de"} onChange={(event) => onChange(event.target.value)} />
      </label>
    </Group>
  );
}

type ItemPanel = "color" | "shape" | "text" | "more" | "";

export interface ItemBarProps {
  items: BoardItem[];
  /** Itens finais que recolher esconde (0 = sem ramo). */
  leaves: number;
  linking: boolean;
  onPatch: (changes: Partial<BoardItem>, key?: string) => void;
  onType: (type: ItemType) => void;
  onCollapse: () => void;
  onLink: () => void;
  onMention: () => void;
  onAction: (action: "duplicate" | "front" | "back" | "branch" | "delete") => void;
}

const TYPES: { value: ItemType; label: string }[] = [
  { value: "note", label: "Post-it" },
  { value: "card", label: "Cartão" },
  { value: "circle", label: "Círculo" },
  { value: "highlight", label: "Destaque" },
  { value: "text", label: "Texto" },
];

export function ItemBar({ items, leaves, linking, onPatch, onType, onCollapse, onLink, onMention, onAction }: ItemBarProps) {
  const [panel, setPanel] = useState<ItemPanel>("");
  const [first] = items;
  const single = items.length === 1;
  const onlyImages = items.every((item) => item.type === "image");
  const toggle = (next: ItemPanel) => setPanel(panel === next ? "" : next);
  const setSize = (size: number) => onPatch({ size: Math.min(MAX_FONT, Math.max(MIN_FONT, Math.round(size))) }, "size");
  return (
    <div className="flex flex-col items-center">
      <div className={BAR} role="toolbar" aria-label="Opções do cartão">
        {onlyImages ? null : (
          <BarButton label="Cor" active={panel === "color"} onClick={() => toggle("color")}>
            <span className="h-[18px] w-[18px] rounded-full border border-charcoal/20" style={{ background: first.color || "transparent" }} />
          </BarButton>
        )}
        <BarButton label="Forma e cantos" active={panel === "shape"} onClick={() => toggle("shape")}>
          <LuSquare />
        </BarButton>
        {onlyImages ? null : (
          <BarButton label="Texto" active={panel === "text"} onClick={() => toggle("text")}>
            <LuType />
          </BarButton>
        )}
        <span className="mx-0.5 h-5 w-px shrink-0 bg-charcoal/10" />
        {single && leaves ? (
          <BarButton label={first.collapsed ? `Expandir ramo (${leaves})` : "Recolher ramo"} active={Boolean(first.collapsed)} onClick={onCollapse}>
            {first.collapsed ? <LuChevronsUpDown /> : <LuChevronsDownUp />}
          </BarButton>
        ) : null}
        <BarButton label={single ? "Ligar a outro cartão" : "Ligar os selecionados"} active={linking} onClick={onLink}>
          <LuLink2 />
        </BarButton>
        {single && !onlyImages ? (
          <BarButton label="Mencionar nota ou quadro" onClick={onMention}>
            <LuAtSign />
          </BarButton>
        ) : null}
        <BarButton label="Mais opções" active={panel === "more"} onClick={() => toggle("more")}>
          <LuEllipsis />
        </BarButton>
      </div>
      {panel === "color" ? (
        <div className={PANEL}>
          <Colors value={first.color} onChange={(color) => onPatch({ color }, "color")} />
        </div>
      ) : null}
      {panel === "shape" ? (
        <div className={PANEL}>
          {onlyImages ? null : (
            <Group label="Tipo">
              {TYPES.map((type) => (
                <Choice key={type.value} active={first.type === type.value} onClick={() => onType(type.value)}>
                  {type.label}
                </Choice>
              ))}
            </Group>
          )}
          <Group label="Cantos">
            {CORNERS.map((corner) => (
              <Choice key={corner.value} active={first.corner === corner.value} onClick={() => onPatch({ corner: corner.value })}>
                {corner.label}
              </Choice>
            ))}
          </Group>
        </div>
      ) : null}
      {panel === "text" ? (
        <div className={PANEL}>
          <Group label="Fonte">
            {FONTS.map((font) => (
              <Choice key={font.value} active={first.font === font.value} onClick={() => onPatch({ font: font.value })}>
                <span style={{ fontFamily: font.value === "default" ? undefined : font.family }}>{font.label}</span>
              </Choice>
            ))}
          </Group>
          <Group label={`Letra (${MIN_FONT} a ${MAX_FONT})`}>
            <BarButton label="Diminuir a letra" onClick={() => setSize(first.size - 2)}>
              −
            </BarButton>
            <input
              className="h-8 w-14 rounded-lg bg-charcoal/[0.07] text-center text-[13px] font-semibold text-charcoal focus:outline-none focus:ring-2 focus:ring-tan/40"
              type="number"
              min={MIN_FONT}
              max={MAX_FONT}
              aria-label="Tamanho da letra"
              key={Math.round(first.size)}
              defaultValue={Math.round(first.size)}
              onBlur={(event) => setSize(Number(event.target.value) || first.size)}
              onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
            />
            <BarButton label="Aumentar a letra" onClick={() => setSize(first.size + 2)}>
              +
            </BarButton>
            <BarButton label="Negrito" active={first.bold} onClick={() => onPatch({ bold: !first.bold })}>
              <LuBold />
            </BarButton>
          </Group>
          <Group label="Alinhamento">
            <BarButton label="À esquerda" active={first.align === "left"} onClick={() => onPatch({ align: "left" })}>
              <LuAlignLeft />
            </BarButton>
            <BarButton label="Centralizado" active={first.align === "center"} onClick={() => onPatch({ align: "center" })}>
              <LuAlignCenter />
            </BarButton>
            <BarButton label="À direita" active={first.align === "right"} onClick={() => onPatch({ align: "right" })}>
              <LuAlignRight />
            </BarButton>
          </Group>
        </div>
      ) : null}
      {panel === "more" ? (
        <div className={`${PANEL} !p-1.5`}>
          {(
            [
              ["duplicate", "Duplicar", "⌘D"],
              ...(single && leaves ? [["branch", "Selecionar o ramo", ""]] : []),
              ["front", "Trazer para a frente", ""],
              ["back", "Enviar para trás", ""],
              ["delete", "Excluir", "⌫"],
            ] as ["duplicate" | "front" | "back" | "branch" | "delete", string, string][]
          ).map(([action, label, hint]) => (
            <button
              key={action}
              type="button"
              className={`flex w-full items-center justify-between gap-6 rounded-lg px-3 py-2 text-left text-[13px] hover:bg-charcoal/[0.07] ${action === "delete" ? "text-burgundy" : "text-charcoal"}`}
              onClick={() => {
                setPanel("");
                onAction(action);
              }}
            >
              {label}
              <span className="text-[11.5px] text-charcoal/40">{hint}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

type LinkPanel = "shape" | "tip" | "dash" | "color" | "";

export function LinkBar({ link, onPatch, onInvert, onDelete }: { link: BoardLink; onPatch: (changes: Partial<BoardLink>, key?: string) => void; onInvert: () => void; onDelete: () => void }) {
  const [panel, setPanel] = useState<LinkPanel>("");
  const toggle = (next: LinkPanel) => setPanel(panel === next ? "" : next);
  return (
    <div className="flex flex-col items-center">
      <div className={BAR} role="toolbar" aria-label="Opções da ligação">
        <BarButton label="Formato" active={panel === "shape"} onClick={() => toggle("shape")}>
          <LuSpline />
        </BarButton>
        <BarButton label="Ponta" active={panel === "tip"} onClick={() => toggle("tip")}>
          <LuMoveRight />
        </BarButton>
        <BarButton label="Traço e espessura" active={panel === "dash"} onClick={() => toggle("dash")}>
          <span className="w-[18px] border-t-2 border-dashed border-current" />
        </BarButton>
        <BarButton label="Cor" active={panel === "color"} onClick={() => toggle("color")}>
          <span className="h-[18px] w-[18px] rounded-full" style={{ background: link.color || LINK_COLOR }} />
        </BarButton>
        <span className="mx-0.5 h-5 w-px shrink-0 bg-charcoal/10" />
        <BarButton label="Inverter direção" onClick={onInvert}>
          <LuArrowLeftRight />
        </BarButton>
        <BarButton label="Excluir ligação" danger onClick={onDelete}>
          <LuTrash2 />
        </BarButton>
      </div>
      {panel ? (
        <div className={PANEL}>
          {panel === "shape" ? (
            <Group label="Formato">
              {LINK_SHAPES.map((item) => (
                <Choice key={item.value} active={link.shape === item.value} onClick={() => onPatch({ shape: item.value })}>
                  {item.label}
                </Choice>
              ))}
            </Group>
          ) : panel === "tip" ? (
            <Group label="Ponta">
              {LINK_TIPS.map((item) => (
                <Choice key={item.value} active={link.tip === item.value} onClick={() => onPatch({ tip: item.value })}>
                  {item.label}
                </Choice>
              ))}
            </Group>
          ) : panel === "dash" ? (
            <>
              <Group label="Traço">
                {LINK_DASHES.map((item) => (
                  <Choice key={item.value} active={link.dash === item.value} onClick={() => onPatch({ dash: item.value })}>
                    {item.label}
                  </Choice>
                ))}
              </Group>
              <Group label="Espessura">
                {[1, 2, 3, 5, 8].map((width) => (
                  <Choice key={width} active={link.width === width} onClick={() => onPatch({ width })}>
                    <span className="block w-6 rounded-full bg-current" style={{ height: width, marginBlock: 6 - width / 2 }} aria-label={`Espessura ${width}`} />
                  </Choice>
                ))}
              </Group>
            </>
          ) : (
            <Colors value={link.color} allowDefault={LINK_COLOR} onChange={(color) => onPatch({ color }, "color")} />
          )}
        </div>
      ) : null}
    </div>
  );
}
