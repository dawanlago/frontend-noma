import { makeItem, makeLink, type BoardData, type BoardItem, type BoardLink, type LinkStyle } from "./types";

/* Modelos prontos do quadro. */

const [YELLOW, GOLD, BLUE, GREEN, CORAL, LILAC, TEAL, SAND] = ["#F3D673", "#E0AC47", "#93B2DE", "#93C79A", "#E88573", "#B9A0DE", "#7CC7C0", "#DAD5C8"];

function org(): BoardData {
  const card = (text: string, color: string, x: number, y: number) => makeItem("card", { text, color, x, y, w: 170, h: 64 });
  const boss = card("Direção\nNome", GOLD, 210, 0);
  const team = [card("Produção\nNome", BLUE, 0, 130), card("Edição\nNome", BLUE, 210, 130), card("Comercial\nNome", BLUE, 420, 130)];
  const last = [card("Captação\nNome", SAND, 0, 260), card("Atendimento\nNome", SAND, 420, 260)];
  const style: LinkStyle = { shape: "tree", tip: "arrow", dash: "solid", width: 2, color: "" };
  return {
    mode: "org",
    items: [boss, ...team, ...last],
    links: [...team.map((item) => makeLink(boss.id, item.id, style)), makeLink(team[0].id, last[0].id, style), makeLink(team[2].id, last[1].id, style)],
  };
}

function mind(): BoardData {
  const root = makeItem("card", { text: "Ideia central", color: "#F4F1EA", corner: "round", x: 0, y: 0, w: 180, h: 64, size: 17 });
  const items: BoardItem[] = [root];
  const links: BoardLink[] = [];
  const branches: [string, string, 1 | -1, number][] = [
    ["Tema 1", BLUE, -1, -130],
    ["Tema 2", CORAL, -1, 0],
    ["Tema 3", LILAC, -1, 130],
    ["Tema 4", GREEN, 1, -80],
    ["Tema 5", TEAL, 1, 80],
  ];
  for (const [text, color, side, y] of branches) {
    const branch = makeItem("card", { text, color, corner: "round", w: 140, h: 48, x: side > 0 ? 270 : -230, y: y + 8 });
    items.push(branch);
    links.push(makeLink(root.id, branch.id, { shape: "curve", tip: "none", dash: "solid", width: 3, color }));
    for (const [index, dy] of [-30, 30].entries()) {
      const leaf = makeItem("card", { text: `Detalhe ${index + 1}`, color: "#3A3631", corner: "round", w: 120, h: 36, size: 13, bold: false, x: side > 0 ? 480 : -420, y: y + 14 + dy });
      items.push(leaf);
      links.push(makeLink(branch.id, leaf.id, { shape: "curve", tip: "none", dash: "solid", width: 2, color }));
    }
  }
  return { mode: "mind", items, links };
}

function columns(names: string[], colors: string[], sample: string[][]): BoardData {
  const items: BoardItem[] = [];
  names.forEach((name, index) => {
    const x = index * 250;
    const cards = sample[index] || [];
    items.push(makeItem("highlight", { text: name, color: colors[index % colors.length], x, y: 0, w: 230, h: 420 }));
    cards.forEach((text, row) => items.push(makeItem("card", { text, x: x + 15, y: 56 + row * 76, w: 200, h: 62, bold: false, align: "left" })));
  });
  return { mode: "free", items, links: [] };
}

const kanban = () => columns(["A fazer", "Fazendo", "Revisão", "Feito"], [SAND, BLUE, YELLOW, GREEN], [["Tarefa 1", "Tarefa 2"], ["Tarefa 3"], [], ["Tarefa 4"]]);
const week = () => columns(["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"], [BLUE, TEAL, GREEN, YELLOW, GOLD, CORAL, LILAC], []);

export const MONTHS = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

function year(value: number): BoardData {
  const items: BoardItem[] = [makeItem("text", { text: String(value), size: 40, bold: true, x: 0, y: -80, w: 300, h: 56 })];
  [BLUE, GREEN, GOLD, CORAL].forEach((color, quarter) => {
    const x = quarter * 300;
    items.push(makeItem("highlight", { text: `${quarter + 1}º trimestre`, color, x, y: 0, w: 280, h: 480 }));
    MONTHS.slice(quarter * 3, quarter * 3 + 3).forEach((month, row) => items.push(makeItem("card", { text: month, x: x + 20, y: 56 + row * 138, w: 240, h: 122, align: "left" })));
  });
  return { mode: "free", items, links: [] };
}

/** Calendário do mês: semana de segunda a domingo. */
export function monthBoard(yearValue: number, month: number): BoardData {
  const [w, h, gap] = [150, 110, 8];
  const items: BoardItem[] = [makeItem("text", { text: `${MONTHS[month]} ${yearValue}`, size: 34, bold: true, x: 0, y: -100, w: 500, h: 48 })];
  ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"].forEach((day, index) => items.push(makeItem("text", { text: day, size: 14, bold: true, x: index * (w + gap), y: -36, w, h: 24 })));
  const first = (new Date(yearValue, month, 1).getDay() + 6) % 7;
  const days = new Date(yearValue, month + 1, 0).getDate();
  for (let day = 1; day <= days; day += 1) {
    const cell = first + day - 1;
    items.push(makeItem("card", { text: String(day), color: cell % 7 > 4 ? "#C9C2B2" : SAND, corner: "soft", align: "left", x: (cell % 7) * (w + gap), y: Math.floor(cell / 7) * (h + gap), w, h }));
  }
  return { mode: "free", items, links: [] };
}

export const BUILT_IN: { key: string; label: string; build: () => BoardData }[] = [
  { key: "org", label: "Organograma", build: org },
  { key: "mind", label: "Mapa mental", build: mind },
  { key: "kanban", label: "Kanban", build: kanban },
  { key: "week", label: "Semana", build: week },
  { key: "year", label: "Ano por trimestre", build: () => year(new Date().getFullYear()) },
  { key: "month", label: "Mês", build: () => monthBoard(new Date().getFullYear(), new Date().getMonth()) },
];
