import Link from "next/link";
import { splitMentions } from "@/lib/mentionables";

/** Texto de uma mensagem com as menções "[@Nome](/contatos/id)" como links (pessoas: só destaque). */
export default function MentionText({ text, className = "" }: { text: string; className?: string }) {
  return (
    <span className={`whitespace-pre-wrap break-words ${className}`}>
      {splitMentions(text).map((part, index) =>
        part.type === "text" ? (
          <span key={index}>{part.text}</span>
        ) : part.href.startsWith("/usuarios/") ? (
          <span key={index} className="font-semibold text-tan">
            {part.text}
          </span>
        ) : (
          <Link key={index} href={part.href} className="font-semibold text-tan hover:underline" onClick={(event) => event.stopPropagation()}>
            {part.text}
          </Link>
        ),
      )}
    </span>
  );
}
