import { boardApi } from "@/lib/projectBoard";
import { projectsApi } from "@/lib/projects";
import { resources } from "@/lib/resources";
import { scriptsApi } from "@/lib/scripts/api";
import { WARM_ROUTES } from "./registerSW";

const MAX_DETAILS = 150;
const DYNAMIC_PAGES: [string, string][] = [
  ["/projetos/", "project"],
  ["/crm/", "lead"],
];

async function warmPages(routes: string[]) {
  const registration = await navigator.serviceWorker?.getRegistration().catch(() => undefined);
  const worker = registration?.active;
  if (!worker) return false;
  return new Promise<boolean>((resolve) => {
    const channel = new MessageChannel();
    const timer = window.setTimeout(() => resolve(false), 90_000);
    channel.port1.onmessage = () => {
      window.clearTimeout(timer);
      resolve(true);
    };
    worker.postMessage({ type: "warm", routes }, [channel.port2]);
  });
}

/**
 * Baixa para este aparelho o que as telas principais usam (as respostas ficam no cache offline do
 * cliente da API). Áreas sem acesso são puladas. `failed` = quantos itens não vieram.
 */
export async function prepareOffline(userId: string, onProgress: (done: number, total: number) => void) {
  let done = 0;
  let total = 0;
  let failed = 0;
  const first: { project?: string; lead?: string } = {};
  const run = async (jobs: (() => Promise<unknown>)[]) => {
    total += jobs.length;
    onProgress(done, total);
    let cursor = 0;
    const worker = async () => {
      while (cursor < jobs.length) {
        const job = jobs[cursor++];
        try {
          await job();
        } catch (error) {
          // Sem acesso à área não é falha.
          if ((error as { response?: { status?: number } }).response?.status !== 403) failed += 1;
        }
        done += 1;
        onProgress(done, total);
      }
    };
    await Promise.all(Array.from({ length: 4 }, worker));
  };

  const details: (() => Promise<unknown>)[] = [];
  await run([
    () => resources.tasks.list(),
    // Mesmos filtros com que a Agenda e os Roteiros abrem.
    () => resources.tasks.list({ otherOrgs: "1" }),
    () => resources.users.list(),
    () => resources.contacts.list(),
    () => resources.funnels.list(),
    () => resources.notes.spaces.list(),
    () => boardApi.stages(),
    () => boardApi.stats(),
    async () => {
      const notes = await resources.notes.list();
      details.push(...notes.slice(0, MAX_DETAILS).map((note) => () => resources.notes.get(note._id)));
    },
    async () => {
      const projects = (await projectsApi.list()).filter((project) => !project.archivedAt);
      first.project = projects[0]?._id;
      details.push(...projects.slice(0, MAX_DETAILS).map((project) => () => projectsApi.get(project._id)));
    },
    async () => {
      const scripts = await scriptsApi.list();
      details.push(...scripts.slice(0, MAX_DETAILS).map((script) => () => scriptsApi.get(script._id)));
    },
    async () => {
      const leads = await resources.leads.list();
      const open = leads.filter((lead) => lead.status === "open");
      first.lead = open[0]?._id;
      details.push(...open.slice(0, MAX_DETAILS).map((lead) => () => resources.leads.get(lead._id)));
    },
  ]);
  await run(details);
  const pages = DYNAMIC_PAGES.flatMap(([base, key]) => (first[key as keyof typeof first] ? [`${base}${first[key as keyof typeof first]}`] : []));
  await run([
    async () => {
      if (!(await warmPages([...WARM_ROUTES, ...pages]))) throw new Error("Telas não baixadas");
    },
  ]);
  if (!failed) localStorage.setItem(`noma:offline-em:${userId}`, new Date().toISOString());
  return { failed };
}
