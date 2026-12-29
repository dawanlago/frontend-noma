import { useState } from "react";
import { useRouter } from "next/router";
import { HiOutlineArrowTopRightOnSquare, HiOutlineCalendarDays, HiOutlineChatBubbleLeftRight, HiOutlineClipboardDocumentList, HiOutlineCog6Tooth, HiOutlineDocumentText, HiOutlineEnvelope, HiOutlineFilm, HiOutlineHandThumbUp, HiOutlineLink, HiOutlineViewColumns } from "react-icons/hi2";
import BoardSection from "@/components/clientArea/admin/BoardSection";
import AgreementsSection from "@/components/clientArea/admin/AgreementsSection";
import DeliveriesSection from "@/components/clientArea/admin/DeliveriesSection";
import MeetingsSection from "@/components/clientArea/admin/MeetingsSection";
import MessagesSection from "@/components/clientArea/admin/MessagesSection";
import NotifyClient, { waitingApproval } from "@/components/clientArea/admin/NotifyClient";
import OverviewSection from "@/components/clientArea/admin/OverviewSection";
import RecordingsSection from "@/components/clientArea/admin/RecordingsSection";
import ScriptsSection from "@/components/clientArea/admin/ScriptsSection";
import { copyText } from "@/components/clientArea/admin/shared";
import ListHeader from "@/components/ui/ListHeader";
import { useAsyncData } from "@/hooks/useAsyncData";
import { areaAdminApi, latestVersions, portalUrl } from "@/lib/clientArea";

type Section = "quadro" | "geral" | "roteiros" | "gravacoes" | "materiais" | "atas" | "combinados" | "mensagens";

/** Gestão de uma área do cliente (equipe). */
export default function ClientAreaManagePage() {
  const router = useRouter();
  const id = typeof router.query.id === "string" ? router.query.id : "";
  const { data, error, reload } = useAsyncData(() => (id ? areaAdminApi.get(id) : Promise.resolve(null)), [id]);
  const [section, setSection] = useState<Section>("materiais");
  const [notifying, setNotifying] = useState(false);

  if (error) return <p className="text-sm text-burgundy">{error}</p>;
  if (!data) return <p className="text-sm text-charcoal/55">Carregando…</p>;

  const unread = data.messages.filter((message) => message.from === "client" && !message.readAt).length;
  const requests = data.scripts.filter((script) => script.status === "alteracao").length;
  const reschedules = data.recordings.filter((recording) => recording.status === "remarcacao_pedida").length;
  const adjustments = latestVersions(data.deliveries).filter(({ current }) => current.status === "ajuste").length + data.approvals.filter((item) => item.status === "ajustes").length;
  const tabs: { key: Section; label: string; icon: typeof HiOutlineLink; badge?: number }[] = [
    { key: "materiais", label: "Materiais", icon: HiOutlineFilm, badge: adjustments },
    { key: "quadro", label: "Quadro", icon: HiOutlineViewColumns },
    { key: "roteiros", label: "Roteiros", icon: HiOutlineDocumentText, badge: requests },
    { key: "gravacoes", label: "Gravações", icon: HiOutlineCalendarDays, badge: reschedules },
    { key: "atas", label: "Atas", icon: HiOutlineClipboardDocumentList },
    { key: "combinados", label: "Combinados", icon: HiOutlineHandThumbUp },
    { key: "mensagens", label: "Mensagens", icon: HiOutlineChatBubbleLeftRight, badge: unread },
    { key: "geral", label: "Capa, link e vínculos", icon: HiOutlineCog6Tooth },
  ];
  const props = { areaId: id, detail: data, reload };
  const url = portalUrl(data.settings.token);

  return (
    <div>
      <ListHeader
        title={data.area.name}
        aside={data.area.sigla ? <span className="chip bg-charcoal/[0.07] text-charcoal/70">{data.area.sigla}</span> : null}
        description={`${data.counts.total} ${data.counts.total === 1 ? "item espera" : "itens esperam"} o cliente · ${data.videos.length} ${data.videos.length === 1 ? "vídeo" : "vídeos"}${data.settings.isActive ? "" : " · link desativado"}`}
        back={{ href: "/area-do-cliente", label: "Áreas" }}
        actions={
          data.settings.isActive ? (
            <>
              {waitingApproval(data).length ? (
                <button type="button" className="btn-secondary" onClick={() => setNotifying(true)}>
                  <HiOutlineEnvelope className="h-4 w-4" /> Avisar cliente
                </button>
              ) : null}
              <a href={url} target="_blank" rel="noopener noreferrer" className="btn-secondary">
                <HiOutlineArrowTopRightOnSquare className="h-4 w-4" /> Ver portal
              </a>
              <button type="button" className="btn-secondary" onClick={() => void copyText(url)}>
                <HiOutlineLink className="h-4 w-4" /> Copiar link
              </button>
            </>
          ) : null
        }
      />
      {notifying ? <NotifyClient {...props} onClose={() => setNotifying(false)} /> : null}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[190px_minmax(0,1fr)]">
        <div className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 [scrollbar-width:none] lg:sticky lg:top-24 lg:flex-col lg:self-start lg:overflow-visible" role="tablist" aria-label="Seções da área">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={section === tab.key}
              className={`flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[13.5px] font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-tan/40 ${section === tab.key ? "bg-charcoal/[0.09] text-charcoal" : "text-charcoal/65 hover:bg-charcoal/[0.05] hover:text-charcoal"}`}
              onClick={() => setSection(tab.key)}
            >
              <tab.icon className="h-[18px] w-[18px] shrink-0" aria-hidden />
              <span className="lg:flex-1">{tab.label}</span>
              {tab.badge ? <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-tan px-1 text-[10.5px] font-bold text-on-accent">{tab.badge}</span> : null}
            </button>
          ))}
        </div>
        <div className="min-w-0">
      {section === "quadro" ? <BoardSection {...props} /> : null}
      {section === "geral" ? <OverviewSection key={`${id}-${data.settings.token}-${data.settings.isActive}`} {...props} /> : null}
      {section === "roteiros" ? <ScriptsSection {...props} /> : null}
      {section === "gravacoes" ? <RecordingsSection {...props} /> : null}
      {section === "materiais" ? <DeliveriesSection {...props} /> : null}
      {section === "atas" ? <MeetingsSection {...props} /> : null}
      {section === "combinados" ? <AgreementsSection {...props} /> : null}
      {section === "mensagens" ? <MessagesSection {...props} /> : null}
        </div>
      </div>
    </div>
  );
}
