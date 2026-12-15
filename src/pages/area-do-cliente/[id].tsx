import { useState } from "react";
import { useRouter } from "next/router";
import { HiOutlineLink } from "react-icons/hi2";
import BoardSection from "@/components/clientArea/admin/BoardSection";
import AgreementsSection from "@/components/clientArea/admin/AgreementsSection";
import DeliveriesSection from "@/components/clientArea/admin/DeliveriesSection";
import MeetingsSection from "@/components/clientArea/admin/MeetingsSection";
import MessagesSection from "@/components/clientArea/admin/MessagesSection";
import OverviewSection from "@/components/clientArea/admin/OverviewSection";
import RecordingsSection from "@/components/clientArea/admin/RecordingsSection";
import ScriptsSection from "@/components/clientArea/admin/ScriptsSection";
import { copyText } from "@/components/clientArea/admin/shared";
import ListHeader from "@/components/ui/ListHeader";
import { useAsyncData } from "@/hooks/useAsyncData";
import { areaAdminApi, portalUrl } from "@/lib/clientArea";

type Section = "quadro" | "geral" | "roteiros" | "gravacoes" | "entregas" | "atas" | "combinados" | "mensagens";

/** Gestão de uma área do cliente (equipe). */
export default function ClientAreaManagePage() {
  const router = useRouter();
  const id = typeof router.query.id === "string" ? router.query.id : "";
  const { data, error, reload } = useAsyncData(() => (id ? areaAdminApi.get(id) : Promise.resolve(null)), [id]);
  const [section, setSection] = useState<Section>("quadro");

  if (error) return <p className="text-sm text-burgundy">{error}</p>;
  if (!data) return <p className="text-sm text-charcoal/55">Carregando…</p>;

  const unread = data.messages.filter((message) => message.from === "client" && !message.readAt).length;
  const requests = data.scripts.filter((script) => script.status === "alteracao").length;
  const reschedules = data.recordings.filter((recording) => recording.status === "remarcacao_pedida").length;
  const tabs: { key: Section; label: string; badge?: number }[] = [
    { key: "quadro", label: "Quadro", badge: data.videos.filter((video) => video.approval === "ajustes").length },
    { key: "geral", label: "Visão geral" },
    { key: "roteiros", label: "Roteiros", badge: requests },
    { key: "gravacoes", label: "Gravações", badge: reschedules },
    { key: "entregas", label: "Entregas" },
    { key: "atas", label: "Atas" },
    { key: "combinados", label: "Combinados" },
    { key: "mensagens", label: "Mensagens", badge: unread },
  ];
  const props = { areaId: id, detail: data, reload };

  return (
    <div>
      <ListHeader
        title={data.area.name}
        aside={data.area.sigla ? <span className="chip bg-charcoal/[0.07] text-charcoal/70">{data.area.sigla}</span> : null}
        description={`${data.counts.total} item(ns) esperando o cliente · ${data.videos.length} vídeo(s)${data.settings.isActive ? "" : " · link desativado"}`}
        back={{ href: "/area-do-cliente", label: "Áreas" }}
        actions={
          data.settings.isActive ? (
            <button type="button" className="btn-secondary" onClick={() => void copyText(portalUrl(data.settings.token))}>
              <HiOutlineLink className="h-4 w-4" /> Copiar link
            </button>
          ) : null
        }
      />
      <div className="seg mb-4" role="tablist">
        {tabs.map((tab) => (
          <button key={tab.key} type="button" role="tab" aria-selected={section === tab.key} className="seg-item inline-flex items-center gap-1.5" onClick={() => setSection(tab.key)}>
            {tab.label}
            {tab.badge ? <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-tan px-1 text-[10.5px] font-bold text-on-accent">{tab.badge}</span> : null}
          </button>
        ))}
      </div>
      {section === "quadro" ? <BoardSection {...props} /> : null}
      {section === "geral" ? <OverviewSection key={`${id}-${data.settings.token}-${data.settings.isActive}`} {...props} /> : null}
      {section === "roteiros" ? <ScriptsSection {...props} /> : null}
      {section === "gravacoes" ? <RecordingsSection {...props} /> : null}
      {section === "entregas" ? <DeliveriesSection {...props} /> : null}
      {section === "atas" ? <MeetingsSection {...props} /> : null}
      {section === "combinados" ? <AgreementsSection {...props} /> : null}
      {section === "mensagens" ? <MessagesSection {...props} /> : null}
    </div>
  );
}
