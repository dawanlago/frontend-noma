import { HiOutlineClipboardDocument } from "react-icons/hi2";
import Modal from "@/components/ui/Modal";
import { showToast } from "@/components/ui/Toast";
import { copyText } from "@/utils/document";

/** Link para a pessoa criar a senha dela. */
export default function InviteModal({ name, link, emailed, onClose }: { name: string; link: string; emailed: boolean; onClose: () => void }) {
  return (
    <Modal open title="Convite pronto" description={emailed ? `O convite foi enviado por e-mail para ${name}.` : `Mande este link para ${name}.`} onClose={onClose}>
      <p className="mb-3 text-[13px] text-charcoal/65">Quem abrir o link cria a senha da conta. Ele vale por 7 dias e funciona uma vez.</p>
      <div className="flex items-center gap-2">
        <input readOnly className="input-search" value={link} aria-label="Link do convite" onFocus={(event) => event.target.select()} />
        <button type="button" className="btn-primary shrink-0" onClick={() => void copyText(link).then(() => showToast({ message: "Link copiado." }))}>
          <HiOutlineClipboardDocument className="h-4 w-4" /> Copiar
        </button>
      </div>
    </Modal>
  );
}
