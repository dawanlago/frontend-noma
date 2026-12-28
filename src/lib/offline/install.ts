/** Convite de instalação do navegador (Chrome/Edge): chega cedo, então é guardado ao carregar o app. */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let promptEvent: InstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    promptEvent = event as InstallPromptEvent;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    promptEvent = null;
    installed = true;
    emit();
  });
}

export type InstallState = "installed" | "ready" | "manual";

export function subscribeInstall(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getInstallState(): InstallState {
  const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
  if (installed || standalone) return "installed";
  return promptEvent ? "ready" : "manual";
}

export async function promptInstall() {
  if (!promptEvent) return;
  const event = promptEvent;
  await event.prompt();
  await event.userChoice;
  // O convite do navegador só serve uma vez.
  promptEvent = null;
  emit();
}
