import { useEffect, useState } from "react";
import Link from "next/link";
import { HiOutlineChevronRight, HiOutlineDocumentText } from "react-icons/hi2";
import { FormResponsesList } from "@/components/crm/FormResponses";
import { resources } from "@/lib/resources";
import type { FormResponseView, LinkedBriefing } from "@/types";
import { formatDateTime } from "@/utils/format";

/** Perfil do contato: formulários que ele respondeu (direto ou nas negociações) e briefings ligados a ele. */
export default function ContactForms({ contactId, contactName }: { contactId: string; contactName: string }) {
  const [data, setData] = useState<{ responses: FormResponseView[]; briefings: LinkedBriefing[] } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    setData(null);
    setFailed(false);
    resources.contacts
      .formResponses(contactId)
      .then((result) => alive && setData(result))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [contactId]);

  // Sem acesso (403) ou erro: a seção some em vez de mostrar um aviso no perfil.
  if (failed) return null;
  const total = data ? data.responses.length + data.briefings.length : 0;

  return (
    <section className="card p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold text-charcoal">Formulários e briefings respondidos</h2>
        {data && total ? (
          <span className="text-xs text-charcoal/50">
            {data.responses.length} formulário{data.responses.length === 1 ? "" : "s"} · {data.briefings.length} briefing{data.briefings.length === 1 ? "" : "s"}
          </span>
        ) : null}
      </div>
      {!data ? (
        <div className="space-y-2">
          <div className="skeleton h-14" />
          <div className="skeleton h-14" />
        </div>
      ) : !total ? (
        <p className="text-sm text-charcoal/50">Nenhum formulário respondido nem briefing ligado a este contato.</p>
      ) : (
        <div className="space-y-5">
          {data.responses.length ? (
            <FormResponsesList responses={data.responses} subject={contactName} showLead openFirst={false} />
          ) : null}
          {data.briefings.length ? (
            <div>
              <p className="label-caps mb-2">Briefings</p>
              <ul className="divide-y divide-charcoal/[0.06] rounded-xl border border-charcoal/[0.08]">
                {data.briefings.map((briefing) => (
                  <li key={briefing._id}>
                    <Link href={`/briefing?id=${briefing._id}`} className="flex items-center gap-3 px-4 py-3 transition hover:bg-beige/50">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-beige text-tan" aria-hidden>
                        <HiOutlineDocumentText className="h-[18px] w-[18px]" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-charcoal">{briefing.title || "Briefing sem título"}</span>
                        <span className="block truncate text-xs text-charcoal/50">
                          {[briefing.projectName, briefing.leadName ? `Negociação: ${briefing.leadName}` : briefing.clientName ? `Cliente: ${briefing.clientName}` : "", `atualizado em ${formatDateTime(briefing.updatedAt)}`]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </span>
                      <HiOutlineChevronRight className="h-4 w-4 shrink-0 text-charcoal/35" />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}
