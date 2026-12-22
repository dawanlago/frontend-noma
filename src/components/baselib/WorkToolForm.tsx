import { useEffect, useState } from "react";
import LockOutlined from "@mui/icons-material/LockOutlined";
import OptionSelect from "@/components/options/OptionSelect";
import Field from "@/components/tools/Field";
import { confirmDialog } from "@/components/ui/DialogHost";
import DateInput from "@/components/ui/DateInput";
import Modal from "@/components/ui/Modal";
import MoneyInput from "@/components/ui/MoneyInput";
import { baseLibraryApi, WORK_TOOL_STATUS_LABELS, type WorkTool, type WorkToolPayload, type WorkToolStatus } from "@/lib/baseLibrary";
import { apiError } from "@/lib/errors";
import { maskCurrencyBRL, parseCurrencyBRL } from "@/utils/format";
import LinksInput from "./LinksInput";

interface Member {
  id: string;
  name: string;
}

interface WorkToolFormProps {
  open: boolean;
  tool: WorkTool | null;
  members: Member[];
  onClose: () => void;
  onSaved: (tool: WorkTool) => void;
  onDeleted: (id: string) => void;
}

type Draft = Omit<WorkToolPayload, "monthlyCost"> & { monthlyCost: string };

function emptyDraft(): Draft {
  return {
    name: "",
    purpose: "",
    category: "",
    url: "",
    account: "",
    plan: "",
    monthlyCost: "",
    renewalDate: "",
    userIds: [],
    status: "active",
    notes: "",
    links: [],
  };
}

/** Cadastro/edição de uma ferramenta de uso (conta, plano, custo, quem usa). */
export default function WorkToolForm({ open, tool, members, onClose, onSaved, onDeleted }: WorkToolFormProps) {
  const [form, setForm] = useState<Draft>(emptyDraft);
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(
      tool
        ? {
            ...emptyDraft(),
            ...tool,
            monthlyCost: tool.monthlyCost ? maskCurrencyBRL(tool.monthlyCost) : "",
            links: tool.links || [],
            userIds: tool.userIds || [],
          }
        : emptyDraft(),
    );
    setError("");
  }, [open, tool]);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setForm((current) => ({ ...current, [key]: value }));

  function toggleMember(id: string) {
    set("userIds", form.userIds.includes(id) ? form.userIds.filter((item) => item !== id) : [...form.userIds, id]);
  }

  async function handleSave() {
    if (!form.name.trim()) {
      setError("Informe o nome da ferramenta.");
      return;
    }
    setIsSaving(true);
    setError("");
    try {
      const payload: WorkToolPayload = {
        ...form,
        monthlyCost: parseCurrencyBRL(form.monthlyCost),
        links: form.links.filter((item) => item.url.trim()),
      };
      const saved = tool ? await baseLibraryApi.tools.update(tool._id, payload) : await baseLibraryApi.tools.create(payload);
      onSaved(saved);
    } catch (err) {
      setError(apiError(err, "Não foi possível salvar a ferramenta."));
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete() {
    if (!tool) return;
    const ok = await confirmDialog({
      title: `Excluir "${tool.name}"?`,
      message: "A ferramenta sai da base de dados. Isso não cancela a assinatura no serviço.",
      confirmLabel: "Excluir",
      danger: true,
    });
    if (!ok) return;
    setIsSaving(true);
    try {
      await baseLibraryApi.tools.remove(tool._id);
      onDeleted(tool._id);
    } catch (err) {
      setError(apiError(err, "Não foi possível excluir a ferramenta."));
    } finally {
      setIsSaving(false);
    }
  }

  // Quem já foi marcado mas saiu da equipe continua aparecendo (para poder desmarcar).
  const memberList = [
    ...members,
    ...form.userIds.filter((id) => !members.some((member) => member.id === id)).map((id) => ({ id, name: "Usuário removido" })),
  ];

  return (
    <Modal
      variant="drawer"
      open={open}
      onClose={onClose}
      size="lg"
      title={tool ? "Editar ferramenta" : "Nova ferramenta"}
      footer={
        <>
          {tool ? (
            <button type="button" className="btn-secondary mr-auto hover:!text-burgundy" onClick={() => void handleDelete()} disabled={isSaving}>
              Excluir
            </button>
          ) : null}
          <button type="button" className="btn-secondary" onClick={onClose} disabled={isSaving}>
            Cancelar
          </button>
          <button type="button" className="btn-primary" onClick={() => void handleSave()} disabled={isSaving}>
            {isSaving ? "Salvando..." : "Salvar ferramenta"}
          </button>
        </>
      }
    >
      <form
        className="grid gap-4 pt-1 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          void handleSave();
        }}
      >
        <Field label="Nome *">
          <input className="input-search" value={form.name} autoFocus placeholder="Ex.: Adobe Premiere" onChange={(e) => set("name", e.target.value)} />
        </Field>
        <Field label="Categoria">
          <OptionSelect list="toolCategory" value={form.category} emptyLabel="Sem categoria" onChange={(category) => set("category", category)} />
        </Field>
        <Field label="Para que serve" full>
          <textarea
            className="input-search min-h-[64px] resize-y"
            value={form.purpose || ""}
            maxLength={600}
            placeholder="Ex.: revisar vídeos com o cliente comentando no tempo certo"
            onChange={(e) => set("purpose", e.target.value)}
          />
        </Field>
        <Field label="Já foi assinada?" full group>
          <div className="seg" role="tablist">
            {(Object.keys(WORK_TOOL_STATUS_LABELS) as WorkToolStatus[]).map((status) => (
              <button
                key={status}
                type="button"
                role="tab"
                aria-selected={form.status === status}
                className="seg-item px-4"
                onClick={() => set("status", status)}
              >
                {WORK_TOOL_STATUS_LABELS[status]}
              </button>
            ))}
          </div>
          {form.status === "wishlist" ? <span className="mt-1.5 block text-xs text-charcoal/55">Fica guardada para consulta e não entra no custo mensal.</span> : null}
        </Field>
        <Field label="Link" full>
          <input className="input-search" value={form.url} placeholder="https://" inputMode="url" onChange={(e) => set("url", e.target.value)} />
        </Field>
        <Field label="Login / dono da conta" full>
          <input
            className="input-search"
            value={form.account}
            placeholder="Ex.: financeiro@produtora.com (conta da Lai)"
            autoComplete="off"
            onChange={(e) => set("account", e.target.value)}
          />
          <span className="mt-1.5 flex items-center gap-1.5 text-xs text-charcoal/55">
            <LockOutlined sx={{ fontSize: 14 }} />
            Não guarde senhas aqui: use o gerenciador de senhas da equipe.
          </span>
        </Field>
        <Field label="Plano">
          <input className="input-search" value={form.plan} placeholder="Ex.: Equipe, Pro, anual" onChange={(e) => set("plan", e.target.value)} />
        </Field>
        <Field label="Custo (R$/mês)" hint="Plano anual: divida por 12.">
          <MoneyInput value={form.monthlyCost} onChange={(monthlyCost) => set("monthlyCost", monthlyCost)} ariaLabel="Custo mensal" />
        </Field>
        <Field label="Renovação">
          <DateInput className="input-search" value={form.renewalDate} onChange={(renewalDate) => set("renewalDate", renewalDate)} clearLabel="Limpar data" />
        </Field>
        <Field label="Quem usa" full group>
          {memberList.length ? (
            <div className="flex flex-wrap gap-1.5">
              {memberList.map((member) => (
                <button
                  key={member.id}
                  type="button"
                  className="pill"
                  aria-pressed={form.userIds.includes(member.id)}
                  onClick={() => toggleMember(member.id)}
                >
                  {member.name}
                </button>
              ))}
            </div>
          ) : (
            <p className="text-sm text-charcoal/50">Nenhum membro da equipe encontrado.</p>
          )}
        </Field>
        <Field label="Links e anexos" full group>
          <LinksInput value={form.links} onChange={(links) => set("links", links)} />
        </Field>
        <Field label="Observações" full>
          <textarea className="input-search min-h-[80px] resize-y" value={form.notes} onChange={(e) => set("notes", e.target.value)} />
        </Field>
        {error ? <p className="text-sm font-medium text-burgundy sm:col-span-2">{error}</p> : null}
        <button type="submit" className="hidden" aria-hidden />
      </form>
    </Modal>
  );
}
