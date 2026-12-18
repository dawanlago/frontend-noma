import { useCallback, useEffect, useState } from "react";
import Head from "next/head";
import { useRouter } from "next/router";
import QRCode from "qrcode";
import { HiOutlineCheckCircle, HiOutlineClipboardDocument } from "react-icons/hi2";
import { AuthSpinner } from "@/components/auth/AuthCard";
import { LOGO_RED } from "@/components/ui/LogoMark";
import { backofficeApi, formatCents, type PublicCharge } from "@/lib/backoffice";
import { apiError } from "@/lib/errors";
import { copyText } from "@/utils/document";
import { formatDateOnly } from "@/utils/format";

/** Página que o cliente abre para pagar: valor, vencimento e o Pix com QR Code. */
export default function ChargePage() {
  const router = useRouter();
  const token = typeof router.query.token === "string" ? router.query.token : "";
  const [charge, setCharge] = useState<PublicCharge | null>(null);
  const [error, setError] = useState("");
  const [qr, setQr] = useState("");
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    setError("");
    try {
      const data = await backofficeApi.publicCharge(token);
      setCharge(data);
      setQr(data.pix ? await QRCode.toDataURL(data.pix, { width: 480, margin: 1 }) : "");
    } catch (err) {
      setError(apiError(err, "Não foi possível abrir a cobrança."));
    }
  }, [token]);
  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="flex min-h-[100dvh] flex-col items-center bg-canvas px-4 py-8 text-charcoal sm:py-14">
      <Head>
        <title>{charge ? `Cobrança nº ${charge.number} | Noma` : "Cobrança | Noma"}</title>
        <meta name="robots" content="noindex,nofollow" />
      </Head>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={LOGO_RED} alt="Noma" className="mb-7 h-6 w-auto" />
      <main className="card w-full max-w-[440px] p-6 sm:p-8">
        {error ? (
          <div className="text-center text-sm">
            <p role="alert">{error}</p>
            <button type="button" className="btn-secondary mt-4" onClick={() => void load()}>
              Tentar de novo
            </button>
          </div>
        ) : !charge ? (
          <div className="flex justify-center py-16 text-charcoal/50">
            <AuthSpinner />
          </div>
        ) : (
          <>
            <p className="text-[13px] text-charcoal/60">
              Cobrança nº {charge.number}
              {charge.installments > 1 ? ` · parcela ${charge.installment} de ${charge.installments}` : ""}
            </p>
            <h1 className="mt-1 text-lg font-semibold leading-snug">{charge.description}</h1>
            <p className="mt-0.5 text-[13px] text-charcoal/60">Para {charge.customerName}</p>
            <p className="mt-5 text-[34px] font-semibold leading-none tracking-tight tabular-nums">{formatCents(charge.amountCents)}</p>
            {charge.state === "paid" ? (
              <p className="mt-5 flex items-center gap-2 rounded-xl bg-sage/15 px-4 py-3 text-sm font-semibold">
                <HiOutlineCheckCircle className="h-5 w-5 text-sage" aria-hidden /> Paga em {formatDateOnly(charge.paidDate)}. Obrigado!
              </p>
            ) : charge.state === "canceled" ? (
              <p className="mt-5 rounded-xl bg-charcoal/[0.06] px-4 py-3 text-sm">Esta cobrança foi cancelada. Não é preciso pagar.</p>
            ) : (
              <>
                <p className={`mt-2 text-sm ${charge.state === "overdue" ? "font-semibold text-burgundy" : "text-charcoal/65"}`}>
                  {charge.state === "overdue" ? "Venceu" : "Vence"} em {formatDateOnly(charge.dueDate)}
                </p>
                {charge.pix ? (
                  <div className="mt-6 border-t border-charcoal/[0.08] pt-6 text-center">
                    <p className="text-sm font-semibold">Pague com Pix</p>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {qr ? <img src={qr} alt="QR Code do Pix" className="mx-auto mt-3 h-[210px] w-[210px] rounded-xl bg-white p-1" /> : null}
                    <button
                      type="button"
                      className="btn-primary mt-4 w-full !py-3"
                      onClick={() => void copyText(charge.pix).then(() => setCopied(true))}
                    >
                      <HiOutlineClipboardDocument className="h-4 w-4" /> {copied ? "Código copiado" : "Copiar código Pix"}
                    </button>
                    <p className="mt-3 text-xs text-charcoal/60">O valor já vai preenchido. Confira no banco se quem recebe é {charge.pixName}.</p>
                  </div>
                ) : null}
                {charge.instructions ? <p className="mt-5 whitespace-pre-line border-t border-charcoal/[0.08] pt-5 text-[13px] leading-6 text-charcoal/75">{charge.instructions}</p> : null}
                {!charge.pix && !charge.instructions ? <p className="mt-5 text-sm text-charcoal/70">Fale com a Noma para combinar o pagamento.</p> : null}
              </>
            )}
          </>
        )}
      </main>
    </div>
  );
}
