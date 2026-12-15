/*
 * Aviso leve de "atividade/demanda alterada" entre telas e abas do mesmo navegador.
 * Ex.: mudar a etapa ou concluir uma demanda nas Atividades atualiza na hora a página do projeto
 * aberta em outra aba (BroadcastChannel) ou na mesma aba (evento da janela), sem esperar o
 * intervalo de 30s.
 */

export interface TaskChange {
  taskId: string;
  /** Projeto da demanda (vazio = desconhecido, ex.: excluída). */
  projectId?: string;
}

const CHANNEL = "noma:tasks";
const EVENT = "noma:task-changed";

let channel: BroadcastChannel | null | undefined;

function getChannel() {
  if (channel !== undefined) return channel;
  channel = typeof window !== "undefined" && "BroadcastChannel" in window ? new BroadcastChannel(CHANNEL) : null;
  return channel;
}

/** Avisa as outras abas e a própria aba que a atividade mudou. */
export function announceTaskChange(change: TaskChange) {
  if (typeof window === "undefined" || !change.taskId) return;
  try {
    getChannel()?.postMessage(change);
  } catch {
    // Canal indisponível: as outras abas atualizam no intervalo/foco.
  }
  window.dispatchEvent(new CustomEvent<TaskChange>(EVENT, { detail: change }));
}

/** Escuta alterações (desta aba e das outras). Devolve a função que para de escutar. */
export function onTaskChange(listener: (change: TaskChange) => void) {
  if (typeof window === "undefined") return () => undefined;
  const onEvent = (event: Event) => listener((event as CustomEvent<TaskChange>).detail);
  const onMessage = (event: MessageEvent<TaskChange>) => {
    if (event.data?.taskId) listener(event.data);
  };
  window.addEventListener(EVENT, onEvent);
  const bc = getChannel();
  bc?.addEventListener("message", onMessage);
  return () => {
    window.removeEventListener(EVENT, onEvent);
    bc?.removeEventListener("message", onMessage);
  };
}
