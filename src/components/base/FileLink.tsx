import type { AnchorHTMLAttributes } from "react";
import { isCloudinaryUrl, openFileUrl } from "@/lib/files";

/**
 * Link para arquivo enviado (ou qualquer link). Arquivos do Cloudinary abrem por link
 * assinado (GET /files/open-url), o que evita o "HTTP ERROR 401" dos PDFs.
 */
export default function FileLink({ href, onClick, children, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      {...rest}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented || !isCloudinaryUrl(href)) return;
        // Cmd/Ctrl+clique também passa pelo link assinado.
        event.preventDefault();
        void openFileUrl(href);
      }}
    >
      {children}
    </a>
  );
}
