import { useState } from "react";
import { HiOutlineBookmark, HiOutlineXMark } from "react-icons/hi2";
import FinishNoticeFields from "@/components/projects/FinishNoticeFields";
import { confirmDialog } from "@/components/ui/DialogHost";
import Select from "@/components/ui/Select";
import { useAuth } from "@/contexts/AuthContext";
import { apiError } from "@/lib/errors";
import { finishApi, noticeDraft, noticeFromDraft, spaceChoices, type FinishOptions, type NoticeDraft, type NoticePreset } from "@/lib/finishNotice";

export const NO_SPACE = "none";

interface Props {
  draft: NoticeDraft;
  /** Id do espaço ou "none" (não avisar no espaço). */
  space: string;
  options: FinishOptions;
  onDraft: (draft: NoticeDraft) => void;
  onSpace: (space: string) => void;
  /** Lista de predefinições mudou (salvou ou apagou). */
  onPresets: (presets: NoticePreset[]) => void;
}

const same = (a: string[], b: string[]) => a.length === b.length && a.every((item) => b.includes(item));

/** Quem avisar ao concluir: predefinições, pessoas e canais, e se a conclusão vai para um espaço. */
export default function FinishNoticeForm({ draft, space, options, onDraft, onSpace, onPresets }: Props) {
  const { user } = useAuth();
  const [name, setName] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const spaces = spaceChoices(options);
  const [lastSpace, setLastSpace] = useState(space !== NO_SPACE ? space : options.space?._id || spaces[0]?._id || "");
  const on = space !== NO_SPACE;

  const spaceOf = (preset: NoticePreset) => (preset.space === NO_SPACE ? NO_SPACE : spaces.some((item) => item._id === preset.space) ? preset.space : options.space?._id || NO_SPACE);

  function active(preset: NoticePreset) {
    const result = noticeFromDraft(draft);
    if ("error" in result || !result.notice) return false;
    const { notice } = result;
    return spaceOf(preset) === space && (["channels", "userIds", "emails", "phones"] as const).every((key) => same(notice[key], preset.notice[key]));
  }

  function apply(preset: NoticePreset) {
    const next = noticeDraft(preset.notice, options);
    // Quem saiu da empresa não volta pela predefinição.
    onDraft({ ...next, userIds: next.userIds.filter((id) => options.people.some((person) => person._id === id)) });
    onSpace(spaceOf(preset));
    setError("");
  }

  async function save() {
    if (!name?.trim()) return;
    const result = noticeFromDraft(draft);
    if ("error" in result || !result.notice) {
      setError("error" in result ? result.error : "Escolha quem avisar antes de salvar.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const saved = await finishApi.savePreset({ name: name.trim(), notice: result.notice, space });
      onPresets([...options.presets.filter((item) => item._id !== saved._id), saved].sort((a, b) => a.name.localeCompare(b.name, "pt-BR")));
      setName(null);
    } catch (err) {
      setError(apiError(err, "Não foi possível salvar a predefinição."));
    } finally {
      setBusy(false);
    }
  }

  async function remove(preset: NoticePreset) {
    if (!(await confirmDialog({ title: `Apagar a predefinição "${preset.name}"?`, message: "Ela some para toda a equipe. Os quadros que já usam essa escolha não mudam.", confirmLabel: "Apagar", danger: true }))) return;
    try {
      await finishApi.removePreset(preset._id);
      onPresets(options.presets.filter((item) => item._id !== preset._id));
    } catch (err) {
      setError(apiError(err, "Não foi possível apagar a predefinição."));
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <p className="label-caps mb-1.5">Quem avisar</p>
        {options.presets.length ? (
          <div className="mb-2.5 flex flex-wrap gap-1.5" aria-label="Predefinições">
            {options.presets.map((preset) => {
              const selected = active(preset);
              return (
                <span key={preset._id} className={`inline-flex items-center rounded-full border text-[12.5px] font-semibold transition ${selected ? "border-tan bg-tan/10 text-charcoal" : "border-charcoal/[0.12] text-charcoal/75 hover:border-charcoal/25"}`}>
                  <button type="button" aria-pressed={selected} className="max-w-[12rem] truncate py-1.5 pl-3 pr-2" onClick={() => apply(preset)}>
                    {preset.name}
                  </button>
                  {preset.createdBy === user?._id || options.canManagePresets ? (
                    <button type="button" className="mr-1 flex h-6 w-6 items-center justify-center rounded-full text-charcoal/45 hover:bg-charcoal/[0.08] hover:text-burgundy" aria-label={`Apagar a predefinição ${preset.name}`} onClick={() => void remove(preset)}>
                      <HiOutlineXMark className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </span>
              );
            })}
          </div>
        ) : null}
        <FinishNoticeFields draft={draft} options={options} onChange={onDraft} />
      </div>

      <div>
        <label className="flex cursor-pointer items-center justify-between gap-3 text-[13.5px] font-medium text-charcoal">
          Avisar no espaço
          <input
            type="checkbox"
            role="switch"
            className="peer sr-only"
            checked={on}
            disabled={!spaces.length}
            onChange={(event) => {
              if (!event.target.checked) setLastSpace(space);
              onSpace(event.target.checked ? lastSpace || spaces[0]?._id || NO_SPACE : NO_SPACE);
            }}
          />
          <span aria-hidden className={`relative h-6 w-10 shrink-0 rounded-full transition peer-focus-visible:ring-2 peer-focus-visible:ring-tan/50 ${on ? "bg-tan" : "bg-charcoal/20"} ${spaces.length ? "" : "opacity-50"}`}>
            <span className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${on ? "translate-x-4" : ""}`} />
          </span>
        </label>
        {on ? (
          <div className="mt-2">
            <Select value={space} onChange={onSpace} options={spaces.map((item) => ({ value: item._id, label: item.name }))} />
          </div>
        ) : (
          <p className="mt-1 text-[12px] text-charcoal/55">{spaces.length ? "A conclusão não aparece em nenhum espaço." : "Você ainda não participa de nenhum espaço."}</p>
        )}
      </div>

      {name !== null ? (
        <div className="flex gap-2">
          <input
            autoFocus
            className="input-search min-w-0 flex-1"
            maxLength={60}
            placeholder="Nome (ex.: Avisar o cliente)"
            aria-label="Nome da predefinição"
            value={name}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void save();
              }
              if (event.key === "Escape") {
                event.stopPropagation();
                setName(null);
              }
            }}
          />
          <button type="button" className="btn-secondary" disabled={busy || !name.trim()} onClick={() => void save()}>
            Salvar
          </button>
        </div>
      ) : draft.mode !== "default" ? (
        <button type="button" className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-tan hover:underline" onClick={() => setName("")}>
          <HiOutlineBookmark className="h-4 w-4" /> Salvar como predefinição
        </button>
      ) : null}
      {error ? (
        <p className="text-[12.5px] text-burgundy" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
