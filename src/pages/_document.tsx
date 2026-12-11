import { Html, Head, Main, NextScript } from "next/document";
import { APPEARANCE_BOOT_SCRIPT } from "@/theme/appearance";

export default function Document() {
  return (
    <Html lang="pt-BR">
      <Head>
        {/* Ícones com o "n" branco; o ?v= força os navegadores a trocar o ícone antigo guardado em cache. */}
        <link rel="icon" href="/favicon.ico?v=2" sizes="any" />
        <link rel="icon" type="image/png" sizes="64x64" href="/brand/favicon.png?v=2" />
        <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png?v=2" />
        <link rel="icon" type="image/png" sizes="16x16" href="/favicon-16.png?v=2" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png?v=2" />
        <meta name="theme-color" content="#1b1614" />
        <link rel="manifest" href="/manifest.webmanifest" />
        {/* Aplica tema e cor salvos antes da primeira pintura. */}
        <script dangerouslySetInnerHTML={{ __html: APPEARANCE_BOOT_SCRIPT }} />
      </Head>
      <body>
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}
