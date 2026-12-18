import type { ReactNode } from "react";
import { useRouter } from "next/router";
import { useEffect } from "react";
import CircularProgress from "@mui/material/CircularProgress";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useAuth } from "@/contexts/AuthContext";
import { LOGO_DARK_THEME, LOGO_RED } from "@/components/ui/LogoMark";
import { moduleForPath } from "@/lib/modules";
import { isAdminRoute, isPublicRoute } from "@/lib/routes";

export default function AuthGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { isAuthenticated, isLoading, isAdmin, can } = useAuth();
  const isPublic = isPublicRoute(router.pathname);
  const needsAdmin = isAdminRoute(router.pathname);
  // Roteiro compartilhado abre pelo link mesmo sem o acesso a Roteiros (o servidor confere a pessoa).
  const sharedScript = router.pathname === "/roteiros" && typeof router.query.id === "string";
  const requiredModule = sharedScript ? null : moduleForPath(router.pathname);
  const blocked =
    !isPublic && isAuthenticated && ((needsAdmin && !isAdmin) || (requiredModule !== null && !can(requiredModule)));

  useEffect(() => {
    if (isLoading) return;

    if (!isAuthenticated && !isPublic) {
      void router.replace("/login");
      return;
    }

    if (isAuthenticated && router.pathname === "/login") {
      void router.replace("/");
      return;
    }

    if (blocked) {
      void router.replace("/");
    }
  }, [blocked, isAuthenticated, isLoading, isPublic, router]);

  if (isPublic) {
    return <>{children}</>;
  }

  if (isLoading || !isAuthenticated || blocked) {
    return (
      // Cores só pelas variáveis do CSS (já aplicadas pelo script do <head>): não pisca o tema errado
      // enquanto o React ainda não leu a aparência salva.
      <Stack spacing={2.5} className="noma-backdrop" sx={{ minHeight: "100vh", alignItems: "center", justifyContent: "center" }}>
        <span className="block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={LOGO_DARK_THEME} alt="Noma" className="noma-only-dark h-[22px] w-auto" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={LOGO_RED} alt="Noma" className="noma-only-light h-[22px] w-auto" />
        </span>
        <CircularProgress size={28} sx={{ color: "hsl(var(--c-tan))" }} />
        <Typography className="text-charcoal/60" sx={{ color: "inherit" }}>
          {isLoading ? "Abrindo o painel..." : "Redirecionando..."}
        </Typography>
      </Stack>
    );
  }

  return <>{children}</>;
}
