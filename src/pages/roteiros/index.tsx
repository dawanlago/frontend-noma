import { useRouter } from "next/router";
import ScriptEditor from "@/components/scripts/ScriptEditor";
import ScriptList from "@/components/scripts/ScriptList";
import { useAuth } from "@/contexts/AuthContext";
import { alertDialog, confirmDialog } from "@/components/ui/DialogHost";
import { apiError } from "@/lib/errors";
import { scriptsApi } from "@/lib/scripts/api";

export default function ScriptsPage() {
  const router = useRouter();
  const { can } = useAuth();
  const id = typeof router.query.id === "string" ? router.query.id : null;

  if (!router.isReady) return null;

  const open = (docId: string) => void router.push({ pathname: router.pathname, query: { id: docId } });
  // Quem só recebeu o roteiro (sem a ferramenta) volta para o início.
  const back = () => void router.push(can("roteiros") ? router.pathname : "/");

  if (!id) return <ScriptList onOpen={open} />;

  return (
    <ScriptEditor
      key={id}
      id={id}
      onBack={back}
      onDuplicate={async () => {
        try {
          const copy = await scriptsApi.duplicate(id);
          open(copy._id);
        } catch (err) {
          void alertDialog({ title: "Não foi possível duplicar", message: apiError(err, "Tente de novo em instantes.") });
        }
      }}
      onDelete={async () => {
        if (!(await confirmDialog({ title: "Excluir este roteiro?", message: "Essa ação não pode ser desfeita.", confirmLabel: "Excluir", danger: true }))) return;
        try {
          await scriptsApi.remove(id);
          back();
        } catch (err) {
          void alertDialog({ title: "Não foi possível excluir", message: apiError(err, "Tente de novo em instantes.") });
        }
      }}
    />
  );
}
