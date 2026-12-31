import { useEffect } from "react";
import type { AppProps } from "next/app";
import AppLayout from "@/components/layout/AppLayout";
import AuthGate from "@/components/auth/AuthGate";
import DialogHost from "@/components/ui/DialogHost";
import FinishDialogHost from "@/components/projects/FinishDialog";
import SettingsShell from "@/components/settings/SettingsShell";
import OfflineIndicator from "@/components/offline/OfflineIndicator";
import ToastHost from "@/components/ui/Toast";
import { AppearanceProvider } from "@/contexts/AppearanceContext";
import { AuthProvider } from "@/contexts/AuthContext";
import { WorkspaceProvider } from "@/contexts/WorkspaceContext";
import { WorkspaceModeProvider } from "@/contexts/WorkspaceModeContext";
import "@/lib/offline/install";
import { isAuthRoute, isBackofficeRoute, isPublicRoute } from "@/lib/routes";
import { inter } from "@/theme/font";
import "@/styles/globals.css";

export default function App({ Component, pageProps, router }: AppProps) {
  const isPublic = isPublicRoute(router.pathname);

  useEffect(() => {
    document.documentElement.classList.add(inter.className, inter.variable);
    document.body.classList.add(inter.className, inter.variable);
    return () => {
      document.documentElement.classList.remove(inter.className, inter.variable);
      document.body.classList.remove(inter.className, inter.variable);
    };
  }, []);

  return (
    // Formulário, NPS e proposta públicos são vistos pelo cliente: sempre no tema claro (a Área do cliente segue o tema escuro padrão).
    <AppearanceProvider forceLight={isPublic && !isAuthRoute(router.pathname) && !isBackofficeRoute(router.pathname) && router.pathname !== "/cliente/[token]"}>
      <div className={`${inter.className} ${inter.variable} h-full`}>
        <AuthProvider>
          <WorkspaceProvider>
            <WorkspaceModeProvider>
            <AuthGate>
              {isPublic ? (
                <Component {...pageProps} />
              ) : (
                <AppLayout>
                  {router.pathname.startsWith("/configuracoes/") ? (
                    <SettingsShell>
                      <Component {...pageProps} />
                    </SettingsShell>
                  ) : (
                    <Component {...pageProps} />
                  )}
                </AppLayout>
              )}
            </AuthGate>
            </WorkspaceModeProvider>
          </WorkspaceProvider>
          <DialogHost />
          {isPublic ? null : <FinishDialogHost />}
          <ToastHost />
          <OfflineIndicator />
        </AuthProvider>
      </div>
    </AppearanceProvider>
  );
}
