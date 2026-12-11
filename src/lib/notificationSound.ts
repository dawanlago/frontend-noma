/**
 * Som curto e discreto dos avisos (sino, conversa dos espaços...). Gerado na hora com WebAudio — sem
 * arquivo para baixar. Cada pessoa liga/desliga em "Lembretes e avisos" (vale para este navegador; padrão:
 * ligado).
 *
 * Uso por outras telas: `playNotificationSound()` quando chegar algo novo. Só toca com a aba visível, no
 * máximo uma vez a cada poucos segundos, e só depois de a pessoa ter interagido com a página (regra dos
 * navegadores para áudio): antes disso, não faz nada.
 */

const SOUND_KEY = "noma:notification-sound";
const MIN_GAP_MS = 2500;

let context: AudioContext | null = null;
let lastPlayed = 0;
let unlockBound = false;

/** O som está ligado neste navegador? (padrão: sim) */
export function isNotificationSoundOn(): boolean {
  try {
    return window.localStorage.getItem(SOUND_KEY) !== "0";
  } catch {
    return true;
  }
}

export function setNotificationSoundOn(on: boolean) {
  try {
    window.localStorage.setItem(SOUND_KEY, on ? "1" : "0");
  } catch {
    // Sem armazenamento local: fica o padrão.
  }
}

function getContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (context) return context;
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    context = new Ctor();
  } catch {
    context = null;
  }
  return context;
}

/**
 * Prepara o áudio no primeiro clique/tecla da pessoa (os navegadores só liberam som depois de uma interação).
 * Chamado pelo sino ao montar; pode ser chamado de novo sem efeito.
 */
export function primeNotificationSound() {
  if (unlockBound || typeof window === "undefined") return;
  unlockBound = true;
  const unlock = () => {
    const ctx = getContext();
    if (ctx && ctx.state === "suspended") void ctx.resume().catch(() => undefined);
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
  };
  window.addEventListener("pointerdown", unlock, { passive: true });
  window.addEventListener("keydown", unlock);
}

/** Uma nota suave (seno com ataque curto e queda exponencial). */
function tone(ctx: AudioContext, frequency: number, start: number, duration: number, peak: number) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(frequency, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(peak, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

/**
 * Toca o alerta (duas notas curtas, ~0,4 s). `force` ignora a preferência e a aba escondida (ex.: botão
 * "Ouvir" nas preferências). Devolve se tocou.
 */
export function playNotificationSound(options: { force?: boolean } = {}): boolean {
  if (typeof window === "undefined") return false;
  if (!options.force) {
    if (!isNotificationSoundOn()) return false;
    if (document.visibilityState !== "visible") return false;
    if (Date.now() - lastPlayed < MIN_GAP_MS) return false;
  }
  const ctx = getContext();
  if (!ctx) return false;
  if (ctx.state === "suspended") {
    // Sem interação ainda: o navegador não deixa tocar (só tenta retomar; sem erro para a pessoa).
    void ctx.resume().catch(() => undefined);
    if (!options.force) return false;
  }
  lastPlayed = Date.now();
  const now = ctx.currentTime + 0.01;
  tone(ctx, 880, now, 0.22, 0.06);
  tone(ctx, 1318.5, now + 0.11, 0.3, 0.045);
  return true;
}
