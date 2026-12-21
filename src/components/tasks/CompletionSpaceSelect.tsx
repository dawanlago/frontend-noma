import { useEffect, useState } from "react";
import Select from "@/components/ui/Select";
import { finishApi, type CompletionSpaceOption } from "@/lib/finishNotice";

/** O Select trata "" como vazio: valor próprio para "o do projeto". */
const DEFAULT = "*";

/** Espaço que recebe "✅ fulano concluiu…" desta atividade: "" = padrão, "none" = não publicar, ou o id. */
export default function CompletionSpaceSelect({ value, hasProject, onChange }: { value: string; hasProject: boolean; onChange: (value: string) => void }) {
  const [spaces, setSpaces] = useState<CompletionSpaceOption[]>([]);
  useEffect(() => {
    let alive = true;
    finishApi
      .spaces()
      .then((list) => alive && setSpaces(list))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  const known = !value || value === "none" || spaces.some((space) => space._id === value);
  return (
    <Select
      value={value || DEFAULT}
      onChange={(next) => onChange(next === DEFAULT ? "" : next)}
      options={[
        { value: DEFAULT, label: hasProject ? "O espaço do projeto (padrão)" : "Nenhum espaço" },
        ...spaces.map((space) => ({ value: space._id, label: space.name })),
        ...(known ? [] : [{ value, label: "Outro espaço" }]),
        ...(hasProject ? [{ value: "none", label: "Não publicar" }] : []),
      ]}
    />
  );
}
