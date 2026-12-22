/* Leva uma pergunta de outra tela para o Assistente (sem passar pela URL). */
const KEY = "noma:assistente:pergunta";

export function giveAssistantQuestion(question: string) {
  try {
    sessionStorage.setItem(KEY, question.slice(0, 2000));
  } catch {
    // Sem armazenamento: o Assistente abre vazio.
  }
}

export function takeAssistantQuestion(): string {
  try {
    const question = sessionStorage.getItem(KEY) || "";
    sessionStorage.removeItem(KEY);
    return question;
  } catch {
    return "";
  }
}
