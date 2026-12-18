/** Backoffice da Noma (sessão própria, fora do login e do menu do sistema). */
export function isBackofficeRoute(pathname: string): boolean {
  return pathname === "/backoffice" || pathname.startsWith("/backoffice/");
}

/** Telas de acesso (login e senha): públicas, mas seguem o tema escolhido. */
export function isAuthRoute(pathname: string): boolean {
  return pathname === "/login" || pathname === "/esqueci-senha" || pathname === "/redefinir-senha";
}

export function isPublicRoute(pathname: string): boolean {
  return isAuthRoute(pathname) || isBackofficeRoute(pathname) || pathname === "/cobranca/[token]" || pathname === "/f/[publicId]" || pathname === "/nps/responder/[token]" || pathname === "/p/[token]" || pathname === "/r/[token]" || pathname === "/agendar/[slug]" || pathname === "/cliente/[token]";
}

export function isAdminRoute(pathname: string): boolean {
  return pathname === "/usuarios" || pathname.startsWith("/usuarios/");
}
