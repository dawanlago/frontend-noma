import RecordNotes from "@/components/notes/RecordNotes";

/*
 * Na página da negociação: as notas, pareceres, atas e mensagens das conversas que mencionam ou
 * vinculam a negociação (ver RecordNotes). Só aparece para quem usa as Anotações e quando há algum registro.
 */
export default function LeadNotes({ leadId }: { leadId: string }) {
  return <RecordNotes type="lead" id={leadId} bare hideEmpty title="Nas anotações" />;
}
