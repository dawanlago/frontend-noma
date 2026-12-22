import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { HiOutlineLink, HiOutlinePlus } from "react-icons/hi2";
import EntityPicker, { type PickerItem } from "@/components/base/EntityPicker";
import BoardCover from "@/components/projects/BoardCover";
import ListHeader from "@/components/ui/ListHeader";
import Modal from "@/components/ui/Modal";
import { alertDialog } from "@/components/ui/DialogHost";
import { copyText } from "@/components/clientArea/admin/shared";
import { useAsyncData } from "@/hooks/useAsyncData";
import { areaAdminApi, portalUrl } from "@/lib/clientArea";
import { apiError } from "@/lib/errors";
import { resources } from "@/lib/resources";

/** Gestão das áreas do cliente: uma por cliente, com o link mágico. */
export default function ClientAreasPage() {
  const router = useRouter();
  const { data, isLoading, error } = useAsyncData(() => areaAdminApi.list(), []);
  const [creating, setCreating] = useState(false);
  const [search, setSearch] = useState("");

  const list = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (data || []).filter((area) => !term || `${area.name} ${area.sigla} ${area.contact?.name || ""} ${area.company?.name || ""}`.toLowerCase().includes(term));
  }, [data, search]);

  return (
    <div>
      <ListHeader
        title="Área do cliente"
        description="Portal de cada cliente: vídeos, roteiros para aprovar, gravações, atas, entregas e combinados. O cliente entra pelo link, sem senha."
        actions={
          <button type="button" className="btn-primary" onClick={() => setCreating(true)}>
            <HiOutlinePlus className="h-4 w-4" /> Nova área
          </button>
        }
      />
      <input className="input-search mb-4 max-w-sm" placeholder="Buscar cliente" value={search} onChange={(event) => setSearch(event.target.value)} />
      {error ? <p className="text-sm text-burgundy">{error}</p> : null}
      {isLoading && !data ? <p className="text-sm text-charcoal/55">Carregando…</p> : null}
      {data && !list.length ? (
        <div className="card-muted px-4 py-10 text-center text-sm text-charcoal/60">
          {data.length ? "Nada encontrado." : "Nenhuma área criada ainda. Crie a primeira e envie o link ao cliente."}
        </div>
      ) : null}
      <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {list.map((area) => (
          <li key={area.id} className="card flex flex-col overflow-hidden">
            <Link href={`/area-do-cliente/${area.id}`} className="min-w-0 flex-1">
              <BoardCover id={area.id} cover={area.cover} className="h-28 w-full" />
              <div className="px-4 pt-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-charcoal">
                    {area.name} {area.sigla ? <span className="text-charcoal/50">· {area.sigla}</span> : null}
                  </p>
                  <p className="truncate text-xs text-charcoal/55">{[area.company?.name, area.contact?.name].filter(Boolean).join(" · ") || "Sem vínculo com a base"}</p>
                </div>
                {!area.isActive ? <span className="chip bg-burgundy/15 text-burgundy">Link desativado</span> : null}
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <span className="chip bg-charcoal/[0.06] text-charcoal/70">{area.videos} {area.videos === 1 ? "vídeo" : "vídeos"}</span>
                {area.attention ? <span className="chip bg-tan/15 text-tan">{area.attention} com o cliente</span> : null}
                {area.pendingRequests ? <span className="chip bg-burgundy/15 text-burgundy">{area.pendingRequests} {area.pendingRequests === 1 ? "pedido" : "pedidos"} do cliente</span> : null}
                {area.unreadMessages ? <span className="chip bg-sage/15 text-sage">{area.unreadMessages} {area.unreadMessages === 1 ? "mensagem nova" : "mensagens novas"}</span> : null}
              </div>
              <p className="mt-2 text-[11px] text-charcoal/50">
                {area.lastVisitAt ? `Último acesso do cliente: ${new Date(area.lastVisitAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}` : "O cliente ainda não abriu o link"}
              </p>
              </div>
            </Link>
            <div className="mx-4 mt-3 flex gap-2 border-t border-charcoal/[0.07] py-3">
              <button type="button" className="btn-secondary px-3 py-1.5 text-xs" disabled={!area.isActive} onClick={() => void copyText(portalUrl(area.token))}>
                <HiOutlineLink className="h-4 w-4" /> Copiar link
              </button>
              <Link href={`/area-do-cliente/${area.id}`} className="btn-secondary px-3 py-1.5 text-xs">
                Gerenciar
              </Link>
            </div>
          </li>
        ))}
      </ul>
      <CreateAreaModal open={creating} onClose={() => setCreating(false)} onCreated={(id) => void router.push(`/area-do-cliente/${id}`)} />
    </div>
  );
}

function CreateAreaModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const [contacts, setContacts] = useState<PickerItem[]>([]);
  const [companies, setCompanies] = useState<PickerItem[]>([]);
  const [contactId, setContactId] = useState("");
  const [companyId, setCompanyId] = useState("");
  const [name, setName] = useState("");
  const [sigla, setSigla] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    void Promise.all([resources.contacts.list(), resources.companies.list()])
      .then(([contactList, companyList]) => {
        setContacts(contactList.map((item) => ({ id: item._id, label: item.name, sublabel: item.phone || item.email || "" })));
        setCompanies(companyList.map((item) => ({ id: item._id, label: item.name })));
      })
      .catch(() => undefined);
  }, [open]);

  const submit = async () => {
    setBusy(true);
    try {
      const created = await areaAdminApi.create({ name: name.trim() || undefined, sigla: sigla.trim() || undefined, contactId: contactId || undefined, companyId: companyId || undefined });
      onClose();
      onCreated(created.id);
    } catch (err) {
      void alertDialog({ title: "Não foi possível criar", message: apiError(err, "Tente de novo.") });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Nova área do cliente"
      description="Vincule ao contato e/ou empresa da base: os projetos e demandas deles viram os vídeos da área."
      footer={
        <div className="flex w-full justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="button" className="btn-primary" disabled={busy || (!name.trim() && !contactId && !companyId)} onClick={submit}>
            Criar área
          </button>
        </div>
      }
    >
      <div className="space-y-3">
        <div>
          <p className="label-caps mb-1">Empresa</p>
          <EntityPicker items={companies} value={companyId} onChange={setCompanyId} placeholder="Buscar empresa" square />
        </div>
        <div>
          <p className="label-caps mb-1">Contato</p>
          <EntityPicker items={contacts} value={contactId} onChange={setContactId} placeholder="Buscar contato" />
        </div>
        <div className="grid grid-cols-[1fr_110px] gap-2">
          <label>
            <span className="label-caps">Nome na área</span>
            <input className="input-search mt-1" placeholder="Padrão: nome da empresa/contato" value={name} onChange={(event) => setName(event.target.value)} />
          </label>
          <label>
            <span className="label-caps">Sigla</span>
            <input className="input-search mt-1" placeholder="CE" maxLength={12} value={sigla} onChange={(event) => setSigla(event.target.value.toUpperCase())} />
          </label>
        </div>
      </div>
    </Modal>
  );
}
