import { useEffect, useRef, useState } from "react";
import { HiOutlinePhoto } from "react-icons/hi2";
import OptionSelect from "@/components/options/OptionSelect";
import Field from "@/components/tools/Field";
import DateInput from "@/components/ui/DateInput";
import { confirmDialog } from "@/components/ui/DialogHost";
import Modal from "@/components/ui/Modal";
import MoneyInput from "@/components/ui/MoneyInput";
import { EQUIPMENT_STATUS, equipmentApi, isOut, type Equipment, type EquipmentPayload, type EquipmentStatus } from "@/lib/equipment";
import { apiError } from "@/lib/errors";
import { uploadImage } from "@/lib/upload";
import { maskCurrencyBRL, parseCurrencyBRL } from "@/utils/format";
import LinksInput from "./LinksInput";
import TagsInput from "./TagsInput";

type Draft = Omit<EquipmentPayload, "quantity" | "unitValue" | "dailyRate"> & { quantity: string; unitValue: string; dailyRate: string };

const empty = (): Draft => ({
  name: "",
  brand: "",
  line: "",
  category: "",
  tags: [],
  photo: "",
  quantity: "1",
  unitValue: "",
  dailyRate: "",
  status: "available",
  holder: "",
  returnDate: "",
  serial: "",
  purchaseDate: "",
  links: [],
  notes: "",
});

const HOLDER_LABEL: Partial<Record<EquipmentStatus, string>> = { in_use: "Com quem está", loaned: "Emprestado para", rented: "Alugado para" };

/** Cadastro/edição de um equipamento do inventário. */
export default function EquipmentForm({
  open,
  item,
  category = "",
  tagSuggestions,
  onClose,
  onSaved,
}: {
  open: boolean;
  item: Equipment | null;
  /** Categoria aberta na lista: já vem escolhida no cadastro novo. */
  category?: string;
  tagSuggestions: string[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState<Draft>(empty);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setError("");
    setForm(
      item
        ? {
            ...empty(),
            ...item,
            quantity: String(item.quantity || 1),
            unitValue: item.unitValue ? maskCurrencyBRL(item.unitValue) : "",
            dailyRate: item.dailyRate ? maskCurrencyBRL(item.dailyRate) : "",
          }
        : { ...empty(), category },
    );
  }, [open, item, category]);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setForm((current) => ({ ...current, [key]: value }));

  async function pickPhoto(file?: File) {
    if (!file) return;
    if (!file.type.startsWith("image/")) return setError("Escolha uma imagem (PNG, JPG ou WEBP).");
    setUploading(true);
    setError("");
    try {
      set("photo", await uploadImage(file, "equipamentos", 900, 0.85));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível enviar a foto.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function save() {
    if (!form.name.trim()) return setError("Informe o nome do equipamento.");
    setSaving(true);
    setError("");
    try {
      const { name, brand, line, tags, photo, status, holder, returnDate, serial, purchaseDate, notes } = form;
      const payload: EquipmentPayload = {
        name, brand, line, tags, photo, status, holder, returnDate, serial, purchaseDate, notes,
        category: form.category,
        quantity: Number(form.quantity) || 1,
        unitValue: parseCurrencyBRL(form.unitValue),
        dailyRate: parseCurrencyBRL(form.dailyRate),
        links: form.links.filter((link) => link.url.trim()),
      };
      if (item) await equipmentApi.update(item._id, payload);
      else await equipmentApi.create(payload);
      onSaved();
    } catch (err) {
      setError(apiError(err, "Não foi possível salvar o equipamento."));
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!item) return;
    if (!(await confirmDialog({ title: `Excluir "${item.name}"?`, message: "Sai do inventário de vez. Se ele foi vendido ou quebrou, prefira a situação “Baixa”, que guarda o histórico.", confirmLabel: "Excluir", danger: true }))) return;
    setSaving(true);
    try {
      await equipmentApi.remove(item._id);
      onSaved();
    } catch (err) {
      setError(apiError(err, "Não foi possível excluir o equipamento."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      variant="drawer"
      size="lg"
      open={open}
      onClose={onClose}
      title={item ? "Editar equipamento" : "Adicionar equipamento"}
      footer={
        <>
          {item ? (
            <button type="button" className="btn-secondary mr-auto hover:!text-burgundy" disabled={saving} onClick={() => void remove()}>
              Excluir
            </button>
          ) : null}
          <button type="button" className="btn-secondary" disabled={saving} onClick={onClose}>
            Cancelar
          </button>
          <button type="button" className="btn-primary" disabled={saving || uploading} onClick={() => void save()}>
            {saving ? "Salvando..." : "Salvar equipamento"}
          </button>
        </>
      }
    >
      <form
        className="grid gap-4 pt-1 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <div className="flex items-center gap-4 sm:col-span-2">
          <button
            type="button"
            className="flex h-28 w-36 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-dashed border-charcoal/20 bg-charcoal/[0.04] text-charcoal/45 transition hover:border-tan/50"
            aria-label={form.photo ? "Trocar foto" : "Enviar foto"}
            onClick={() => fileRef.current?.click()}
          >
            {form.photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={form.photo} alt="" className="h-full w-full object-cover" />
            ) : (
              <HiOutlinePhoto className="h-7 w-7" />
            )}
          </button>
          <div className="text-sm">
            <button type="button" className="font-semibold text-tan hover:underline" disabled={uploading} onClick={() => fileRef.current?.click()}>
              {uploading ? "Enviando..." : form.photo ? "Trocar foto" : "Enviar foto"}
            </button>
            {form.photo ? (
              <button type="button" className="ml-3 font-semibold text-burgundy hover:underline" onClick={() => set("photo", "")}>
                Remover
              </button>
            ) : null}
            <p className="mt-1 text-xs text-charcoal/50">PNG, JPG ou WEBP.</p>
          </div>
          <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(event) => void pickPhoto(event.target.files?.[0])} />
        </div>
        <Field label="Nome *" full>
          <input className="input-search" autoFocus value={form.name} placeholder="Ex.: Câmera FX3" onChange={(event) => set("name", event.target.value)} />
        </Field>
        <Field label="Marca">
          <input className="input-search" value={form.brand} placeholder="Ex.: Sony" onChange={(event) => set("brand", event.target.value)} />
        </Field>
        <Field label="Linha ou modelo">
          <input className="input-search" value={form.line} placeholder="Ex.: Cinema Line" onChange={(event) => set("line", event.target.value)} />
        </Field>
        <Field label="Categoria">
          <OptionSelect list="equipmentCategory" value={form.category} emptyLabel="Sem categoria" onChange={(value) => set("category", value)} />
        </Field>
        <Field label="Quantidade">
          <input className="input-search" type="number" min={1} max={9999} step={1} inputMode="numeric" value={form.quantity} onChange={(event) => set("quantity", event.target.value)} />
        </Field>
        <Field label="Valor unitário (R$)" hint="Quanto vale cada unidade hoje.">
          <MoneyInput value={form.unitValue} onChange={(value) => set("unitValue", value)} ariaLabel="Valor unitário" />
        </Field>
        <Field label="Diária de aluguel (R$)" hint="Se você aluga para outras pessoas.">
          <MoneyInput value={form.dailyRate} onChange={(value) => set("dailyRate", value)} ariaLabel="Diária de aluguel" />
        </Field>
        <Field label="Situação" full group>
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(EQUIPMENT_STATUS) as EquipmentStatus[]).map((status) => (
              <button key={status} type="button" className="pill" aria-pressed={form.status === status} onClick={() => set("status", status)}>
                {EQUIPMENT_STATUS[status].label}
              </button>
            ))}
          </div>
        </Field>
        {isOut(form.status) ? (
          <>
            <Field label={HOLDER_LABEL[form.status] || "Com quem está"}>
              <input className="input-search" value={form.holder} placeholder="Nome da pessoa ou empresa" onChange={(event) => set("holder", event.target.value)} />
            </Field>
            <Field label="Devolução">
              <DateInput className="input-search" value={form.returnDate} onChange={(value) => set("returnDate", value)} clearLabel="Limpar data" />
            </Field>
          </>
        ) : null}
        <Field label="Links" hint="Link para emprestar ou alugar, nota fiscal, manual, termo de responsabilidade..." full group>
          <LinksInput value={form.links} onChange={(links) => set("links", links)} />
        </Field>
        <Field label="Etiquetas" full group>
          <TagsInput value={form.tags} onChange={(tags) => set("tags", tags)} suggestions={tagSuggestions} />
        </Field>
        <Field label="Número de série">
          <input className="input-search" value={form.serial} onChange={(event) => set("serial", event.target.value)} />
        </Field>
        <Field label="Data da compra">
          <DateInput className="input-search" value={form.purchaseDate} onChange={(value) => set("purchaseDate", value)} clearLabel="Limpar data" />
        </Field>
        <Field label="Observações" full>
          <textarea className="input-search min-h-[80px] resize-y" value={form.notes} onChange={(event) => set("notes", event.target.value)} />
        </Field>
        {error ? <p className="text-sm font-medium text-burgundy sm:col-span-2">{error}</p> : null}
        <button type="submit" className="hidden" aria-hidden />
      </form>
    </Modal>
  );
}
