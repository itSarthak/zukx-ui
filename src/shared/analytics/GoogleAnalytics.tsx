import Script from "next/script";

const DEFAULT_GTM_ID = "GTM-WN4R2M57";
const DEFAULT_GA_MEASUREMENT_ID = "G-0DBJQKKHL5";

function resolveAnalyticsIds() {
  const isProd = process.env.NODE_ENV === "production";
  const gtmId =
    process.env.NEXT_PUBLIC_GTM_ID ?? (isProd ? DEFAULT_GTM_ID : "");
  const gaId =
    process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID ??
    (isProd ? DEFAULT_GA_MEASUREMENT_ID : "");
  return { gtmId: gtmId.trim(), gaId: gaId.trim() };
}

export function GoogleAnalytics() {
  const { gtmId, gaId } = resolveAnalyticsIds();
  if (!gtmId && !gaId) return null;

  const scriptSrc = gtmId
    ? `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(gtmId)}`
    : `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`;

  const configLine = gaId ? `gtag('config', ${JSON.stringify(gaId)});` : "";

  return (
    <>
      <Script src={scriptSrc} strategy="afterInteractive" />
      <Script id="zukx-gtag-init" strategy="afterInteractive">
        {`window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
window.gtag = gtag;
gtag('js', new Date());
${configLine}`}
      </Script>
    </>
  );
}
