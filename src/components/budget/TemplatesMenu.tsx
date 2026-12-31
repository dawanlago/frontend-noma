import { useState } from "react";
import Popover from "@mui/material/Popover";
import { HiChevronDown, HiOutlineTrash } from "react-icons/hi2";
import { showToast } from "@/components/ui/Toast";
import { useAuth } from "@/contexts/AuthContext";
import { budgetsApi, type BudgetTemplate } from "@/lib/budget/api";
import { applyTemplate, templateFrom, titleOf, type BudgetData } from "@/lib/budget/model";
import { apiError } from "@/lib/errors";

/** "Modelos": aplica, salva e exclui modelos de orçamento da equipe (aplicar e excluir têm "Desfazer"). */
export default function TemplatesMenu({ data, onApply }: { data: BudgetData; onApply: (data: BudgetData) => void }) {
  const { user, seesAll } = useAuth();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [templates, setTemplates] = useState<BudgetTemplate[] | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function load() {
    try {
      setTemplates(await budgetsApi.templates.list());
    } catch (failure) {
      setError(apiError(failure, "Não foi possível carregar os modelos."));
      setTemplates([]);
    }
  }

  function open(target: HTMLElement) {
    setAnchor(target);
    setError("");
    setName("");
    void load();
  }

  function apply(template: BudgetTemplate) {
    const before = data;
    onApply(applyTemplate(data, template.data));
    setAnchor(null);
    showToast({ message: `Modelo “${template.title}” aplicado`, action: { label: "Desfazer", onClick: () => onApply(before) }, duration: 10000 });
  }

  async function save() {
    const title = name.trim() || titleOf(data);
    setBusy(true);
    setError("");
    try {
      await budgetsApi.templates.create(title, templateFrom(data));
      setAnchor(null);
      showToast({ message: `Modelo “${title}” salvo` });
    } catch (failure) {
      setError(apiError(failure, "Não foi possível salvar o modelo."));
    } finally {
      setBusy(false);
    }
  }

  async function remove(template: BudgetTemplate) {
    setError("");
    try {
      await budgetsApi.remove(template._id);
      setTemplates((current) => (current || []).filter((item) => item._id !== template._id));
      showToast({
        message: `Modelo “${template.title}” excluído`,
        duration: 10000,
        action: {
          label: "Desfazer",
          onClick: () =>
            void budgetsApi.templates
              .create(template.title, template.data)
              .then((saved) => setTemplates((current) => [saved, ...(current || [])]))
              .catch((failure) => showToast({ message: apiError(failure, "Não foi possível trazer o modelo de volta.") })),
        },
      });
    } catch (failure) {
      setError(apiError(failure, "Não foi possível excluir o modelo."));
    }
  }

  return (
    <>
      <button type="button" className="seg-item is-active inline-flex items-center gap-1 py-1.5 text-[12.5px]" aria-haspopup="dialog" aria-expanded={Boolean(anchor)} onClick={(event) => open(event.currentTarget)}>
        Modelos <HiChevronDown className="h-3.5 w-3.5" />
      </button>
      <Popover
        open={Boolean(anchor)}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
        slotProps={{ paper: { sx: { width: 320, maxWidth: "92vw", mt: 1, p: 1.5 } } }}
      >
        <p className="label-caps px-1.5 pb-1.5">Aplicar um modelo</p>
        {templates === null ? (
          <div className="skeleton h-9" />
        ) : templates.length ? (
          <ul className="max-h-64 overflow-y-auto">
            {templates.map((template) => (
              <li key={template._id} className="flex items-center gap-1">
                <button type="button" className="min-w-0 flex-1 truncate rounded-lg px-1.5 py-2 text-left text-[13px] font-medium text-charcoal hover:bg-charcoal/[0.06]" onClick={() => apply(template)}>
                  {template.title}
                </button>
                {template.ownerId === user?._id || seesAll("orcamento") ? (
                  <button type="button" className="btn-ghost h-8 w-8 shrink-0 hover:text-burgundy" aria-label={`Excluir o modelo ${template.title}`} title="Excluir" onClick={() => void remove(template)}>
                    <HiOutlineTrash className="h-4 w-4" />
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-1.5 py-1 text-[12.5px] text-charcoal/50">Nenhum modelo salvo ainda.</p>
        )}
        <form
          className="mt-2 border-t border-charcoal/[0.08] pt-3"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <label className="label-caps block px-1.5 pb-1.5" htmlFor="budget-template-name">
            Salvar este orçamento como modelo
          </label>
          <div className="flex gap-2">
            <input id="budget-template-name" className="input-search" value={name} placeholder={titleOf(data)} onChange={(event) => setName(event.target.value)} />
            <button type="submit" className="btn-primary shrink-0" disabled={busy}>
              Salvar
            </button>
          </div>
        </form>
        {error ? <p className="mt-2 px-1.5 text-[12px] text-burgundy">{error}</p> : null}
      </Popover>
    </>
  );
}
