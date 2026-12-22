/* Páginas mais usadas por pessoa, só neste navegador: base das sugestões do Acesso rápido (Meu painel). */

const key = (userId: string) => `noma:paginas-usadas:${userId}`;

function read(userId: string): Record<string, number> {
  try {
    const saved = JSON.parse(localStorage.getItem(key(userId)) || "{}");
    return saved && typeof saved === "object" ? saved : {};
  } catch {
    return {};
  }
}

export function countVisit(userId: string, href: string) {
  try {
    const counts = read(userId);
    counts[href] = (Number(counts[href]) || 0) + 1;
    localStorage.setItem(key(userId), JSON.stringify(counts));
  } catch {
    // Sem armazenamento: não há sugestões por uso.
  }
}

/** Da mais usada para a menos usada (a partir de 2 visitas). */
export function mostUsed(userId: string): string[] {
  return Object.entries(read(userId))
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1])
    .map(([href]) => href);
}
