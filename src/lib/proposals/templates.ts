import { newCustomBlock, type Billing, type ProposalData, type ProposalTemplate } from "./model";

/* Modelos prontos: conteúdo inicial por tipo de trabalho. Os valores ficam zerados para a produtora preencher. */

export interface ReadyTemplate {
  key: string;
  name: string;
  description: string;
  template: ProposalTemplate;
  heading: string;
  objectives: { title: string; items: string[] };
  service: { name: string; description: string; items: string[]; billing: Billing };
  /** Vários planos para o cliente escolher (em vez de um valor só). */
  packages?: { name: string; title: string; description: string; items: string[] }[];
  steps: string[];
  closing: string;
}

export const READY_TEMPLATES: ReadyTemplate[] = [
  {
    key: "social",
    name: "Social media mensal",
    description: "Pacotes de vídeos por mês, com roteiro, gravação e edição.",
    template: "dark",
    heading: "Conteúdo mensal para redes sociais",
    objectives: { title: "Presença constante nas redes para:", items: ["Gerar autoridade.", "Atrair novos clientes.", "Criar constância.", "Produzir sem improviso."] },
    service: { name: "Conteúdo mensal", description: "", items: ["Planejamento", "Roteiros", "Captação", "Edição"], billing: "mensal" },
    packages: [
      { name: "Essencial", title: "4 vídeos por mês", description: "Meia diária de gravação.", items: ["Planejamento", "Captação", "Edição"] },
      { name: "Crescimento", title: "8 vídeos por mês", description: "Uma diária de gravação.", items: ["Planejamento", "Roteiros", "Captação", "Edição"] },
      { name: "Autoridade", title: "12 vídeos por mês", description: "Duas diárias de gravação.", items: ["Planejamento", "Roteiros", "Captação", "Edição", "Relatório do mês"] },
    ],
    steps: ["Reunião de alinhamento", "Calendário e roteiros aprovados", "Dia de gravação", "Edição e aprovação", "Entrega para publicar"],
    closing: "Vamos colocar a sua marca em movimento todos os meses?",
  },
  {
    key: "institucional",
    name: "Vídeo institucional",
    description: "Um filme que apresenta a empresa, com entrevista e imagens de apoio.",
    template: "editorial",
    heading: "Vídeo institucional",
    objectives: { title: "Contar a história da empresa para:", items: ["Apresentar quem faz e como faz.", "Dar confiança a quem ainda não conhece.", "Apoiar vendas, site e eventos."] },
    service: { name: "Vídeo institucional", description: "Versão completa e cortes para redes sociais.", items: ["Pesquisa e roteiro", "Entrevistas", "Imagens de apoio", "Edição, trilha e cor", "Legendas"], billing: "por projeto" },
    steps: ["Imersão e pesquisa", "Roteiro aprovado", "Gravação", "Primeiro corte", "Ajustes e entrega final"],
    closing: "Vamos contar essa história juntos?",
  },
  {
    key: "evento",
    name: "Cobertura de evento",
    description: "Equipe no dia, vídeo resumo e cortes rápidos.",
    template: "bold",
    heading: "Cobertura audiovisual do evento",
    objectives: { title: "Registrar o evento para:", items: ["Mostrar a energia de quem esteve lá.", "Divulgar a próxima edição.", "Entregar conteúdo a patrocinadores."] },
    service: { name: "Cobertura do evento", description: "", items: ["Equipe de captação", "Vídeo resumo", "Cortes verticais", "Depoimentos"], billing: "por diária" },
    steps: ["Roteiro de captação", "Cobertura no dia", "Cortes rápidos", "Vídeo resumo", "Entrega dos arquivos"],
    closing: "Vamos registrar esse momento?",
  },
  {
    key: "campanha",
    name: "Campanha publicitária",
    description: "Do conceito ao filme final, com versões para cada canal.",
    template: "studio",
    heading: "Campanha publicitária",
    objectives: { title: "Uma campanha criada para:", items: ["Lançar ou reposicionar a oferta.", "Gerar desejo e lembrança.", "Ter peças prontas para cada canal."] },
    service: { name: "Campanha publicitária", description: "", items: ["Conceito criativo", "Roteiro e storyboard", "Produção e elenco", "Filmagem", "Finalização e versões"], billing: "por projeto" },
    steps: ["Briefing e conceito", "Pré-produção", "Filmagem", "Pós-produção", "Entrega das versões"],
    closing: "Pronto para tirar essa campanha do papel?",
  },
  {
    key: "podcast",
    name: "Podcast ou videocast",
    description: "Gravação de episódios com várias câmeras e cortes.",
    template: "light",
    heading: "Produção de videocast",
    objectives: { title: "Um canal próprio para:", items: ["Aprofundar assuntos da sua área.", "Aproximar convidados e parceiros.", "Render cortes para o mês inteiro."] },
    service: { name: "Produção por episódio", description: "", items: ["Gravação multicâmera", "Captação de áudio", "Edição do episódio", "Cortes verticais", "Capa"], billing: "mensal" },
    steps: ["Pauta e convidados", "Gravação", "Edição do episódio", "Cortes", "Publicação"],
    closing: "Vamos colocar esse episódio no ar?",
  },
];

/** Aplica o modelo pronto sobre os dados da produtora (empresa, cor e fontes continuam as suas). */
export function applyReadyTemplate(base: ProposalData, ready: ReadyTemplate): ProposalData {
  const zero = "R$ 0,00";
  const timeline = { ...newCustomBlock("list"), kicker: "Etapas", title: "Como vai funcionar", items: [...ready.steps] };
  const order = base.layout.order.filter((key) => !key.startsWith("custom:"));
  const at = order.indexOf("investment");
  order.splice(at >= 0 ? at : order.length, 0, `custom:${timeline.id}`);
  return {
    ...base,
    client: { ...base.client, title: ready.heading },
    objectives: { title: ready.objectives.title, items: [...ready.objectives.items] },
    investment: {
      ...base.investment,
      mode: ready.packages ? "packages" : "single",
      single: { ...base.investment.single, ...ready.service, items: [...ready.service.items], value: zero },
      packages: ready.packages
        ? ready.packages.map((item, index) => ({ ...item, id: `${timeline.id}-${index}`, items: [...item.items], value: zero, payment: "", note: "" }))
        : base.investment.packages,
    },
    closing: { ...base.closing, call: ready.closing },
    identity: { ...base.identity, template: ready.template },
    customBlocks: [timeline],
    layout: { ...base.layout, order },
  };
}
