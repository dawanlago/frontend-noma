import { useCallback, useEffect, useRef, useState } from "react";
import { HiOutlinePlus, HiOutlineTrash } from "react-icons/hi2";
import { Toggle } from "@/components/notes/noteUi";
import { apiError } from "@/lib/errors";
import AlertPrefsForm from "./alerts/AlertPrefsForm";
import RuleBuilder from "./alerts/RuleBuilder";
import { alertsApi, type AlertRule, type SpaceAlertPrefs, type SpaceAlerts } from "./alerts/api";

/*
 * Aba "Avisos" do espaço (painel direito e botão "Avisos" do cabeçalho dos Espaços).
 * Cada pessoa escolhe, espaço por espaço, o que quer receber e monta avisos personalizados
 * (área → evento → onde → etapa → canais). Tudo é da pessoa logada; salva a cada mudança.
 */

export default function SpaceAlertsPanel({ spaceId }: { spaceId: string }) {
  const [data, setData] = useState<SpaceAlerts | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [status, setStatus] = useState<"" | "saving" | "saved">("");
  const [building, setBuilding] = useState(false);
  const [ruleWhatsapp, setRuleWhatsapp] = useState(false);
  const saveTimer = useRef<number>();

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError("");
    setBuilding(false);
    alertsApi
      .get(spaceId)
      .then((result) => alive && setData(result))
      .catch((err) => alive && setError(apiError(err, "Não foi possível carregar os avisos.")))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [spaceId]);

  const savePrefs = useCallback(
    (patch: Partial<SpaceAlertPrefs>) => {
      setData((current) => (current ? { ...current, prefs: { ...current.prefs, ...patch, events: { ...current.prefs.events, ...(patch.events || {}) } } } : current));
      setStatus("saving");
      setError("");
      alertsApi
        .savePrefs(spaceId, patch)
        .then(() => {
          setStatus("saved");
          window.clearTimeout(saveTimer.current);
          saveTimer.current = window.setTimeout(() => setStatus(""), 1800);
        })
        .catch((err) => {
          setStatus("");
          setError(apiError(err, "Não foi possível salvar."));
          alertsApi.get(spaceId).then(setData).catch(() => undefined);
        });
    },
    [spaceId],
  );

  useEffect(() => () => window.clearTimeout(saveTimer.current), []);

  const setRules = (update: (rules: AlertRule[]) => AlertRule[]) => setData((current) => (current ? { ...current, rules: update(current.rules) } : current));

  async function toggleRule(rule: AlertRule, enabled: boolean) {
    setRules((rules) => rules.map((item) => (item._id === rule._id ? { ...item, enabled } : item)));
    try {
      await alertsApi.toggleRule(spaceId, rule._id, enabled);
    } catch (err) {
      setRules((rules) => rules.map((item) => (item._id === rule._id ? { ...item, enabled: !enabled } : item)));
      setError(apiError(err, "Não foi possível alterar o aviso."));
    }
  }

  async function removeRule(rule: AlertRule) {
    if (!window.confirm("Remover este aviso personalizado?")) return;
    try {
      await alertsApi.removeRule(spaceId, rule._id);
      setRules((rules) => rules.filter((item) => item._id !== rule._id));
    } catch (err) {
      setError(apiError(err, "Não foi possível remover o aviso."));
    }
  }

  if (loading) return <div className="p-4 text-[13px] text-charcoal/55">Carregando avisos…</div>;
  if (!data) return <div className="p-4 text-[13px] text-burgundy">{error || "Espaço não encontrado."}</div>;

  const off = !data.prefs.enabled;

  return (
    <div className="space-y-5 p-1">
      <div className="flex items-baseline justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold text-charcoal">Avisos</h3>
          <p className="truncate text-[12px] text-charcoal/55">O que você recebe de {data.spaceName}</p>
        </div>
        <span className="shrink-0 text-[11.5px] text-charcoal/50" aria-live="polite">
          {status === "saving" ? "Salvando…" : status === "saved" ? "Salvo" : ""}
        </span>
      </div>

      {error && <p className="text-[12.5px] text-burgundy">{error}</p>}

      <AlertPrefsForm prefs={data.prefs} channels={data.channels} onChange={savePrefs} needsPhone={ruleWhatsapp || data.rules.some((rule) => rule.channels.includes("whatsapp"))} />

      <section className={`transition-opacity ${off ? "pointer-events-none select-none opacity-40" : ""}`}>
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="label-caps">Avisos personalizados</p>
          {!building && (
            <button type="button" className="btn-secondary !px-3 !py-1.5 !text-[12.5px]" onClick={() => setBuilding(true)} disabled={off}>
              <HiOutlinePlus className="h-4 w-4" aria-hidden />
              Novo aviso
            </button>
          )}
        </div>

        {building && (
          <div className="mb-3">
            <RuleBuilder
              spaceId={spaceId}
              channels={data.channels}
              phone={data.prefs.phone}
              onWhatsapp={setRuleWhatsapp}
              onCancel={() => {
                setBuilding(false);
                setRuleWhatsapp(false);
              }}
              onCreated={(rule) => {
                setRules((rules) => [...rules, rule]);
                setBuilding(false);
              }}
            />
          </div>
        )}

        {data.rules.length ? (
          <ul className="space-y-2">
            {data.rules.map((rule) => (
              <li key={rule._id} className={`card flex items-start gap-3 p-3 ${rule.enabled ? "" : "opacity-60"}`}>
                <p className="min-w-0 flex-1 text-[13px] leading-snug text-charcoal">{rule.sentence}</p>
                <div className="flex shrink-0 items-center gap-1">
                  <Toggle checked={rule.enabled} onChange={(enabled) => void toggleRule(rule, enabled)} label={rule.enabled ? "Desativar aviso" : "Ativar aviso"} />
                  <button type="button" className="btn-ghost !h-8 !w-8" onClick={() => void removeRule(rule)} aria-label="Remover aviso" title="Remover">
                    <HiOutlineTrash className="h-4 w-4" aria-hidden />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          !building && (
            <p className="card-muted px-3.5 py-3 text-[12.5px] text-charcoal/60">
              Nenhum aviso personalizado. Ex.: &quot;Quando uma demanda entrar em Aprovação interna, avisar no sistema e na conversa do espaço&quot;.
            </p>
          )
        )}
      </section>
    </div>
  );
}
