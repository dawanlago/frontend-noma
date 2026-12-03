import type { ProposalTemplate } from "./model";

/**
 * CSS da proposta (landing page): capa em tela cheia e depois uma seção por página,
 * uma embaixo da outra, em qualquer tamanho de tela. As cores vêm de variáveis definidas em render.ts
 * e de cada template (TEMPLATE_CSS).
 */
export const BASE_CSS = `
*{box-sizing:border-box;margin:0;padding:0}
:root{--hx:clamp(22px,6vw,80px);--sy:clamp(76px,9.5vw,136px);--gg:12px}
html{-webkit-text-size-adjust:100%}
body{background:var(--bg);color:var(--fg);font-family:var(--bf);-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale;text-rendering:optimizeLegibility;overflow-x:hidden}
h1,h2,h3{font-family:var(--tf);font-weight:var(--tw);letter-spacing:-.025em;line-height:1.04;text-wrap:balance}
p{text-wrap:pretty}
img{display:block;max-width:100%}
main{display:block}
.sec{position:relative;overflow:hidden;background:var(--bg);color:var(--fg);padding:var(--sy) var(--hx)}
.sec.alt{--bg:var(--bg-alt)}
.wrap{position:relative;z-index:1;max-width:1160px;margin:0 auto}
.deco{position:absolute;display:none;pointer-events:none}
.kicker{display:flex;align-items:center;gap:12px;font-size:13px;font-weight:700;letter-spacing:.18em;text-transform:uppercase;color:var(--accent-ink);margin-bottom:22px}
.kicker:before{content:"";width:28px;height:2px;background:currentColor;flex:none}
.h2{font-size:calc(clamp(32px,4.4vw,56px) * var(--fit,1))}
.h-xl{font-size:calc(clamp(38px,6.4vw,84px) * var(--fit,1));line-height:1}
.lead{font-size:clamp(17px,1.45vw,20px);line-height:1.6;color:var(--muted);max-width:620px;margin-top:22px}
.hint{font-size:14px;color:var(--muted);border:1px dashed var(--line);border-radius:12px;padding:14px 18px;margin-top:22px;display:inline-block}
.ck{flex:none;display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:50%;background:var(--accent);color:var(--on-accent);margin-top:1px}
.ck svg{width:12px;height:12px}
.checks{list-style:none;margin-top:28px;display:grid;gap:13px}
.checks li{display:flex;gap:14px;align-items:flex-start;font-size:18px;line-height:1.4}
.wm{font-family:var(--tf);font-weight:700;letter-spacing:-.01em;text-transform:none;color:var(--fg);font-size:17px}

/* Topo fixo (aparece depois da capa) */
.lp-top{position:fixed;left:0;right:0;top:0;z-index:40;background:var(--top-bg,var(--bg));color:var(--fg);border-bottom:1px solid var(--line);backdrop-filter:saturate(1.4) blur(12px);-webkit-backdrop-filter:saturate(1.4) blur(12px);transform:translateY(-105%);transition:transform .35s cubic-bezier(.2,.7,.2,1)}
.lp-top.on{transform:none}
.lp-top-in{max-width:1240px;margin:0 auto;height:64px;padding:0 var(--hx);display:flex;align-items:center;gap:20px}
.lp-brand{display:flex;align-items:center;min-width:0}
.lp-brand img{height:min(calc(28px * var(--ls,1)),44px);width:auto;max-width:180px;object-fit:contain;object-position:left center}
.lp-for{flex:1;min-width:0;font-size:12px;font-weight:600;letter-spacing:.16em;text-transform:uppercase;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}

/* Botão de aceite */
.btn-accept{appearance:none;border:0;display:inline-flex;align-items:center;justify-content:center;gap:10px;background:var(--accent);color:var(--on-accent);font:700 15px/1 var(--bf);letter-spacing:.01em;padding:15px 26px;border-radius:999px;cursor:pointer;box-shadow:0 14px 34px -12px rgba(var(--accent-rgb),.7);transition:transform .2s,box-shadow .2s,opacity .2s;white-space:nowrap}
.btn-accept i{display:inline-flex;width:18px;height:18px;align-items:center;justify-content:center;border-radius:50%;background:var(--on-accent-card)}
.btn-accept i svg{width:11px;height:11px}
.btn-accept:hover:not(:disabled){transform:translateY(-1px);box-shadow:0 18px 40px -12px rgba(var(--accent-rgb),.8)}
.btn-accept:disabled{cursor:default;opacity:.55;box-shadow:none}
.btn-accept.is-done{opacity:1;background:#2F7D57;color:#fff;white-space:normal;text-align:center;line-height:1.25;letter-spacing:.01em}
.btn-accept.sm{padding:11px 18px;font-size:13px}
.btn-accept.lg{padding:19px 34px;font-size:17px}
.btn-accept.block{width:100%;padding:16px 20px;font-size:16px}

/* Capa (hero) */
.hero{min-height:100vh;min-height:100svh;display:flex;padding:0}
.cv{position:relative;z-index:1;flex:1;display:grid;padding:clamp(28px,4.6vw,60px) var(--hx) clamp(28px,4.2vw,54px);grid-template-columns:1fr auto;grid-template-rows:auto 1fr auto;grid-template-areas:"brand doc" "main main" "side side"}
.cv-brand{grid-area:brand;align-self:center}
.cv-brand img{height:calc(46px * var(--ls,1));width:auto;max-width:calc(260px * var(--ls,1));object-fit:contain;object-position:left center}
.cv-brand .wm{font-size:24px}
.cv-doc{grid-area:doc;align-self:center;font-size:12px;font-weight:600;letter-spacing:.18em;text-transform:uppercase;color:var(--muted)}
.cv-main{grid-area:main;align-self:center;padding:48px 0}
.cv-main h1{font-size:calc(clamp(46px,8.4vw,112px) * var(--fit,1));line-height:.96;letter-spacing:-.04em;max-width:1080px}
.cv-main h1 .dot{color:var(--accent)}
.cv-side{grid-area:side;display:flex;justify-content:space-between;align-items:flex-end;gap:40px;border-top:1px solid var(--line);padding-top:26px}
.cv-for span,.cv-meta span{display:block;font-size:11px;font-weight:600;letter-spacing:.18em;text-transform:uppercase;color:var(--muted);margin-bottom:8px}
.cv-for strong{display:block;font-family:var(--tf);font-weight:var(--tw);font-size:clamp(24px,2.4vw,30px);letter-spacing:-.02em;line-height:1.1}
.cv-for em{display:block;font-style:normal;color:var(--muted);font-size:15px;margin-top:6px}
.cv-meta{display:flex;gap:56px}
.cv-meta strong{display:block;font-size:17px;font-weight:600}
.cv-next{position:absolute;z-index:3;left:50%;bottom:clamp(120px,15vh,150px);transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:10px;font-size:10px;font-weight:700;letter-spacing:.22em;text-transform:uppercase;color:var(--muted);text-decoration:none;opacity:.8}
.cv-next i{width:22px;height:34px;border:1.5px solid currentColor;border-radius:12px;position:relative}
.cv-next i:after{content:"";position:absolute;left:50%;top:7px;width:3px;height:7px;margin-left:-1.5px;border-radius:2px;background:currentColor;animation:wheel 1.8s infinite}
@keyframes wheel{0%{opacity:0;transform:translateY(-2px)}30%{opacity:1}100%{opacity:0;transform:translateY(8px)}}

/* Sua empresa */
.co{display:grid;grid-template-columns:1.05fr 1fr;gap:clamp(40px,6vw,80px);align-items:center}
.metrics{display:grid;gap:16px}
.metrics.m-3,.metrics.m-4,.metrics.m-5,.metrics.m-6{grid-template-columns:1fr 1fr}
.metrics.m-3 .metric:first-child,.metrics.m-5 .metric:first-child{grid-column:span 2}
.metric{padding:28px 32px;border:1px solid var(--line);border-radius:18px;background:var(--card)}
.metric strong{display:block;font-family:var(--tf);font-weight:var(--tw);font-size:clamp(36px,4.2vw,54px);letter-spacing:-.035em;line-height:1;color:var(--accent-ink)}
.metric span{display:block;margin-top:10px;font-size:16px;line-height:1.4;color:var(--muted)}
.metrics.many .metric{padding:20px 24px}
.metrics.many .metric strong{font-size:clamp(30px,3vw,38px)}

/* Estrutura e galeria */
.st{display:grid;gap:clamp(28px,4vw,48px)}
.st-head{max-width:760px}
.st.solo .st-head{max-width:880px}
.gallery{display:grid;gap:var(--gg);height:clamp(340px,46vw,620px)}
.ph{position:relative;overflow:hidden;border-radius:14px;background:var(--card);min-height:0}
.ph img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.ph.empty{background:repeating-linear-gradient(135deg,var(--card) 0 14px,transparent 14px 28px);border:1px dashed var(--line)}
.g-1{grid-template-columns:1fr}
.g-2{grid-template-columns:1fr 1fr}
.g-3{grid-template-columns:1.6fr 1fr;grid-template-rows:1fr 1fr}.g-3 .ph:first-child{grid-row:span 2}
.g-4{grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr}
.g-5{grid-template-columns:1.6fr 1fr 1fr;grid-template-rows:1fr 1fr}.g-5 .ph:first-child{grid-row:span 2}
.g-6{grid-template-columns:repeat(3,1fr);grid-template-rows:1fr 1fr}
.gallery.free{display:flex;flex-wrap:wrap;justify-content:center;align-items:flex-start;height:auto}
.gallery.free .ph{flex:none;width:calc(var(--w) * 1% - var(--gg) * (1 - var(--w) / 100));aspect-ratio:4/3}
.gallery.free .ph.wide{aspect-ratio:16/9}
.ph.nat{aspect-ratio:auto!important;background:none}
.ph.nat img{position:static;height:auto}

/* Experiência */
.ex{display:grid;grid-template-columns:auto 1fr;gap:clamp(40px,7vw,88px);align-items:center}
.ex-num{font-family:var(--tf);font-weight:var(--tw);font-size:calc(clamp(110px,17vw,230px) * var(--fitn,1));line-height:.85;letter-spacing:-.06em;color:var(--accent-ink);white-space:nowrap}
.ex-desc{font-size:clamp(19px,1.8vw,24px);font-weight:500;margin-top:18px;max-width:360px}
.ex-copy{max-width:600px}

/* Objetivo e listas */
.ob{display:grid;grid-template-columns:.9fr 1.1fr;gap:clamp(40px,6vw,72px);align-items:center}
.ob-list{list-style:none;display:grid;grid-template-columns:1fr 1fr;gap:0 36px}
.ob-list.few{grid-template-columns:1fr}
.ob-list li{display:flex;gap:16px;align-items:baseline;padding:20px 0;border-top:1px solid var(--line);font-size:19px;line-height:1.35}
.ob-list.many li{padding:14px 0;font-size:17px}
.ob-list .n{flex:none;font-family:var(--tf);font-size:13px;font-weight:700;letter-spacing:.08em;color:var(--accent-ink)}

/* Portfólio */
.pf-head{display:flex;justify-content:space-between;align-items:flex-end;gap:32px;margin-bottom:clamp(36px,5vw,56px)}
.pi{max-width:860px}
.pi-count{flex:none;display:inline-flex;align-items:center;gap:14px;font-size:13px;font-weight:600;letter-spacing:.16em;text-transform:uppercase;color:var(--muted)}
.pi-count i{display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:50%;background:var(--accent);color:var(--on-accent)}
.pi-count svg,.play svg{width:16px;height:16px;margin-left:2px}
.videos{display:grid;gap:clamp(28px,3vw,40px) clamp(18px,2vw,26px)}
.v-1{grid-template-columns:minmax(0,860px);justify-content:center}
.v-2{grid-template-columns:1fr 1fr}
.v-3{grid-template-columns:repeat(3,1fr)}
.video{appearance:none;border:0;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer;display:flex;flex-direction:column;padding:0}
.thumb{position:relative;aspect-ratio:16/9;border-radius:14px;overflow:hidden;background:var(--card)}
.thumb:after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,transparent 55%,rgba(0,0,0,.35))}
.thumb img{position:absolute;inset:0;width:100%;height:100%;max-width:none}
.thumb .tb{object-fit:cover;filter:blur(22px) saturate(1.2);transform:scale(1.25);opacity:.7}
.thumb .tf{object-fit:contain;transition:transform .5s ease}
.video:hover .tf{transform:scale(1.03)}
.play{position:absolute;z-index:2;left:50%;top:50%;width:62px;height:62px;margin:-31px 0 0 -31px;border-radius:50%;background:var(--accent);color:var(--on-accent);display:flex;align-items:center;justify-content:center;box-shadow:0 12px 34px rgba(0,0,0,.3);transition:transform .25s}
.video:hover .play{transform:scale(1.08)}
.vnum{position:absolute;z-index:2;left:14px;top:12px;font-size:11px;font-weight:700;letter-spacing:.12em;color:#fff;background:rgba(0,0,0,.5);padding:5px 9px;border-radius:99px}
.vmeta{padding-top:16px}
.vmeta strong{display:block;font-family:var(--tf);font-weight:var(--tw);font-size:19px;letter-spacing:-.01em;line-height:1.25}
.vmeta p{margin-top:6px;font-size:14px;line-height:1.55;color:var(--muted)}

/* Investimento (seção em destaque) */
.k-investment{background:linear-gradient(rgba(var(--accent-rgb),.07),rgba(var(--accent-rgb),.07)),var(--bg)}
.inv{display:grid;grid-template-columns:1.1fr .9fr;gap:clamp(40px,5vw,64px);align-items:center}
.price{background:var(--card);border:1px solid var(--line);border-radius:24px;padding:clamp(28px,3.4vw,44px)}
.price-label{display:block;font-size:12px;font-weight:600;letter-spacing:.18em;text-transform:uppercase;color:var(--muted)}
.price-value{display:block;font-family:var(--tf);font-weight:var(--tw);font-size:calc(clamp(42px,5.2vw,68px) * var(--fitp,1));letter-spacing:-.035em;line-height:1;margin:18px 0 10px;white-space:nowrap}
.price-value small{font-size:.42em;letter-spacing:0;margin-right:8px;vertical-align:.95em;opacity:.75}
.price-bill{font-size:16px;font-weight:600;color:var(--accent-ink)}
.price-extra{margin-top:28px;padding-top:24px;border-top:1px solid var(--line);display:grid;gap:16px;font-size:15px;line-height:1.5}
.price-extra span{display:block;font-size:11px;font-weight:600;letter-spacing:.16em;text-transform:uppercase;color:var(--muted);margin-bottom:4px}
.pk-head{display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:clamp(30px,4vw,44px);gap:24px}
.pk-head>span{font-size:12px;font-weight:600;letter-spacing:.16em;text-transform:uppercase;color:var(--muted);white-space:nowrap}
.pk-rows{display:grid;gap:clamp(48px,6vw,80px)}
.pk-row+.pk-row{padding-top:clamp(48px,6vw,80px);border-top:1px solid var(--line)}
.pk-grid{display:grid;gap:20px;align-items:stretch}
.pk-grid.n-1{grid-template-columns:minmax(0,560px)}
.pk-grid.n-2{grid-template-columns:1fr 1fr}
.pk-grid.n-3{grid-template-columns:repeat(3,1fr)}
.pkg{display:flex;flex-direction:column;background:var(--card);border:1px solid var(--line);border-radius:20px;padding:30px}
.pkg-name{font-size:12px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:var(--accent-ink)}
.pkg h3{font-size:30px;margin-top:10px}
.pkg .d{font-size:15px;line-height:1.5;color:var(--muted);margin-top:8px}
.pkg .checks{margin-top:18px;gap:9px}
.pkg h3+.pkg-price,.pkg .d+.pkg-price{padding-top:20px}
.pkg .checks li{font-size:15px}
.pkg .ck{width:18px;height:18px}
.pkg .ck svg{width:10px;height:10px}
.pkg-price{margin-top:auto;padding-top:20px;border-top:1px solid var(--line)}
.pkg .checks{margin-bottom:24px}
.pkg .d+.pkg-price,.pkg h3+.pkg-price{margin-top:auto}
.pkg-price strong{display:block;font-family:var(--tf);font-weight:var(--tw);font-size:32px;letter-spacing:-.03em;white-space:nowrap}
.pkg-price strong small{font-size:.5em;margin-right:6px;opacity:.7;letter-spacing:0}
.pkg-price span{display:block;font-size:13px;color:var(--muted);margin-top:6px}
.pkg .note{font-size:12px;line-height:1.45;color:var(--muted);margin-top:8px}
.inv-cta{display:flex;align-items:center;gap:18px;flex-wrap:wrap;margin-top:clamp(36px,4vw,52px)}
.inv-cta span{font-size:14px;color:var(--muted)}
.cta-done .inv-cta span{display:none}

/* Fechamento */
.cl{display:grid;grid-template-columns:1.35fr .65fr;gap:clamp(40px,6vw,72px);align-items:end}
.contacts{display:grid;gap:20px;border-left:1px solid var(--line);padding-left:36px}
.contacts span{display:block;font-size:11px;font-weight:600;letter-spacing:.16em;text-transform:uppercase;color:var(--muted);margin-bottom:5px}
.contacts strong{display:block;font-size:18px;font-weight:600;word-break:break-word}
.cl-brand{margin-top:48px}
.cl-brand img{height:calc(40px * var(--ls,1));width:auto;max-width:calc(220px * var(--ls,1));object-fit:contain;object-position:left center}

/* Blocos livres */
.cu-text{display:grid;grid-template-columns:.85fr 1.15fr;gap:clamp(40px,6vw,72px);align-items:start}
.cu-prose{display:grid;gap:18px;font-size:clamp(17px,1.5vw,20px);line-height:1.7;color:var(--muted);max-width:660px}
.cu-prose p:first-child{color:var(--fg)}
.cu-hl{max-width:1020px;margin:0 auto}
.cu-hl blockquote{font-family:var(--tf);font-weight:var(--tw);letter-spacing:-.03em;line-height:1.05;text-wrap:balance}
.cu-by{margin-top:34px;font-size:15px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:var(--accent-ink)}
.cu-img{display:grid;grid-template-columns:minmax(0,340px) 1fr;gap:clamp(32px,5vw,56px);align-items:end}
.cu-img .ph{aspect-ratio:4/3}
.cu-img .ph.empty{display:flex;align-items:center;justify-content:center}
.cu-sized .cu-copy{max-width:760px;margin-bottom:clamp(28px,4vw,44px)}
.cu-fig{position:relative;width:calc(var(--w) * 1%);aspect-ratio:4/3;overflow:hidden;border-radius:14px;background:var(--card)}
.cu-fig.wide{aspect-ratio:16/9}
.cu-fig img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.cu-fig.nat{aspect-ratio:auto;background:none}
.cu-fig.nat img{position:static;height:auto}
.cu-fig.al-center{margin-left:auto;margin-right:auto}
.cu-fig.al-right{margin-left:auto}
.cu-fig.bleed{width:100vw;max-width:none;margin-left:calc(50% - 50vw);margin-right:0;border-radius:0}
.sec.cu-image:has(.cu-fig.bleed:last-child){padding-bottom:0}

/* Faixa final de aceite e rodapé */
.lp-cta{position:relative;background:var(--accent);color:var(--on-accent);padding:clamp(64px,8vw,110px) var(--hx)}
.lp-cta .wrap{display:flex;align-items:center;justify-content:space-between;gap:40px}
.lp-cta .kicker,.lp-cta .lead{color:var(--on-accent-muted)}
.lp-cta .lead{max-width:600px}
.lp-cta .h2{font-size:clamp(30px,3.6vw,48px)}
.lp-cta .btn-accept{background:var(--on-accent);color:var(--accent);box-shadow:0 18px 40px -16px rgba(0,0,0,.45)}
.lp-cta .btn-accept i{background:rgba(var(--accent-rgb),.14)}
.lp-cta .btn-accept.is-done{background:var(--on-accent);color:#2F7D57}
.lp-cta-act{flex:none}
.lp-foot{background:var(--bg);color:var(--muted);border-top:1px solid var(--line);padding:26px var(--hx);font-size:12px;font-weight:600;letter-spacing:.14em;text-transform:uppercase}
.lp-foot .wrap{display:flex;justify-content:space-between;align-items:center;gap:20px;flex-wrap:wrap}
.lp-foot .lp-brand img{height:min(calc(24px * var(--ls,1)),40px)}
.lp-bar{display:none}

/* Player do Google Drive */
#player{position:fixed;inset:0;z-index:60;display:none;align-items:center;justify-content:center;padding:56px 4vw 4vh;background:rgba(0,0,0,.88);backdrop-filter:blur(6px)}
#player.open{display:flex}
.pl-box{position:relative;width:min(100%,calc((100vh - 110px) * 16 / 9));aspect-ratio:16/9}
.pl-box iframe{width:100%;height:100%;border:0;border-radius:12px;background:#000}
.pl-bar{position:absolute;left:0;right:0;top:-44px;display:flex;justify-content:space-between;align-items:center;font:600 13px/1 var(--bf);color:#fff}
.pl-bar a{color:rgba(255,255,255,.7);text-decoration:none}
.pl-bar a:hover{color:#fff}
.pl-bar button{appearance:none;border:0;background:rgba(255,255,255,.12);color:#fff;font:inherit;padding:9px 14px;border-radius:99px;cursor:pointer}
.pl-bar button:hover{background:rgba(255,255,255,.22)}

/* Tablet */
@media (max-width:1100px){
.pk-grid.n-3,.v-3{grid-template-columns:1fr 1fr}
}

/* Celular e tablet em pé: uma coluna, CTA fixo no rodapé */
@media (max-width:900px){
:root{--sy:clamp(64px,14vw,96px)}
.lp-top{display:none}
.has-cta .lp-bar{display:block;position:fixed;left:0;right:0;bottom:0;z-index:45;padding:12px 16px max(12px,env(safe-area-inset-bottom));background:var(--top-bg,var(--bg));border-top:1px solid var(--line);backdrop-filter:saturate(1.4) blur(12px);-webkit-backdrop-filter:saturate(1.4) blur(12px)}
.has-cta .lp-foot{padding-bottom:104px}
.kicker{font-size:12px;margin-bottom:16px}
.lead{margin-top:16px}
.checks li{font-size:16px}
.co,.st,.ex,.ob,.inv,.cl,.cu-text,.cu-img{grid-template-columns:1fr!important;gap:34px!important;align-items:start}
.co-head,.ex-stat,.ex-copy{padding:0!important;border:0!important}
.st-head{order:0!important}
.cv{display:flex!important;flex-direction:column;gap:28px;padding:34px 22px 30px!important}
.cv-brand{padding:0!important;align-self:flex-start!important}
.cv-brand img{height:calc(36px * var(--ls,1))}
.cv-doc{display:none!important}
.cv-main{flex:1;display:flex!important;flex-direction:column;justify-content:center;padding:0!important;border:0!important;background:none!important}
.cv-main:before{margin-bottom:28px!important}
.cv-main h1{font-size:calc(clamp(42px,13vw,76px) * var(--fit,1))!important}
.cv-side{display:flex!important;flex-direction:column!important;align-items:flex-start!important;text-align:left!important;gap:20px!important;margin:0 -22px -30px!important;padding:24px 22px 28px!important}
.cv-meta{flex-direction:row!important;flex-wrap:wrap;gap:24px!important;border:0!important;padding:0!important;width:auto!important}
.cv-meta>div{padding:0!important;border:0!important}
.cv-for strong{font-size:26px!important}
.cv-next{display:none}
.metrics,.metrics[class*="m-"]{grid-template-columns:1fr 1fr!important;grid-auto-flow:row!important;gap:10px!important;padding:0!important}
.metric{padding:18px!important}
.metric strong{font-size:clamp(28px,8vw,40px)!important}
.metric span{font-size:14px}
.gallery:not(.free){grid-template-columns:1fr 1fr!important;grid-template-rows:none!important;grid-auto-rows:clamp(120px,34vw,240px);height:auto}
.gallery:not(.free) .ph{grid-row:auto!important}
.gallery:not(.free) .ph:first-child{grid-column:span 2}
.gallery.g-1{grid-auto-rows:clamp(200px,60vw,380px)}
.gallery.free .ph{width:100%}
.gallery.free .ph.half{width:calc(50% - var(--gg) / 2)}
.ex-num{font-size:calc(clamp(96px,32vw,170px) * var(--fitn,1))!important}
.ex-desc{font-size:20px!important;margin-top:12px!important}
.ob-list{grid-template-columns:1fr!important}
.ob-list li{font-size:16px;padding:14px 0}
.pf-head{flex-direction:column;align-items:flex-start;gap:24px}
.videos,.v-2,.v-3{grid-template-columns:1fr!important;gap:28px}
.price{padding:26px!important}
.price-value{font-size:calc(clamp(38px,12vw,58px) * var(--fitp,1))!important;white-space:normal}
.pk-head{flex-direction:column;align-items:flex-start;gap:8px}
.pk-grid,.pk-grid[class*="n-"]{grid-template-columns:1fr!important}
.inv-cta .btn-accept{display:none}
.contacts{border-left:0!important;padding:22px 0 0!important;border-top:1px solid var(--line)!important;background:none!important}
.cl-brand{margin-top:28px}
.cu-img .ph{aspect-ratio:4/3}
.cu-fig:not(.bleed){width:max(calc(var(--w) * 1%),66%)}
.lp-cta .wrap{flex-direction:column;align-items:flex-start;gap:28px}
.lp-cta-act{display:none}
.lp-foot .wrap{flex-direction:column;align-items:flex-start;gap:12px}
}

/* Impressão / PDF: páginas na proporção A4 com a largura da versão para computador. */
@media print{
@page{size:1280px 1810px;margin:0}
html,body{width:1280px;background:var(--bg)}
.lp-top,.lp-bar,#player,.lp-cta,.inv-cta,.cv-next{display:none!important}
.hero{min-height:1810px;break-after:page}
.metric,.pkg,.price,.video,.ph,.ob-list li,.cu-fig,.pk-row{break-inside:avoid}
.has-cta .lp-foot{padding-bottom:26px}
*{-webkit-print-color-adjust:exact;print-color-adjust:exact}
}
`;

export const TEMPLATE_CSS: Record<ProposalTemplate, string> = {
  dark: `
.tpl-dark{--page:#030303;--bg:#0A0A0B;--bg-alt:#101012;--fg:#F5F3EF;--muted:rgba(245,243,239,.56);--line:rgba(255,255,255,.1);--card:rgba(255,255,255,.035);--accent-ink:var(--ink-dark);--top-bg:rgba(10,10,11,.86)}
.tpl-dark .sec{background:radial-gradient(900px 600px at 105% -10%,rgba(var(--accent-rgb),.09),transparent 60%),var(--bg)}
.tpl-dark .hero{background:#070708}
.tpl-dark .k-investment{background:radial-gradient(1000px 700px at 85% 45%,rgba(var(--accent-rgb),.2),transparent 65%),radial-gradient(700px 500px at 0% 100%,rgba(var(--accent-rgb),.08),transparent 60%),#0C0C0E}
.tpl-dark .k-cover .deco-a{display:block;right:-260px;bottom:-420px;width:1000px;height:1000px;border-radius:50%;background:radial-gradient(circle,rgba(var(--accent-rgb),.85) 0%,rgba(var(--accent-rgb),.25) 35%,transparent 65%);filter:blur(10px)}
.tpl-dark .k-cover .deco-b{display:block;right:-140px;top:-200px;width:640px;height:640px;border-radius:50%;border:1px solid rgba(255,255,255,.08);box-shadow:0 0 0 90px rgba(255,255,255,.012),0 0 0 180px rgba(255,255,255,.01)}
.tpl-dark .k-closing .deco-a{display:block;left:-300px;bottom:-460px;width:980px;height:980px;border-radius:50%;background:radial-gradient(circle,rgba(var(--accent-rgb),.55),transparent 62%)}
.tpl-dark .k-portfolio .deco-a{display:block;left:-360px;top:-420px;width:900px;height:900px;border-radius:50%;background:radial-gradient(circle,rgba(var(--accent-rgb),.22),transparent 62%)}
.tpl-dark .metric{background:linear-gradient(180deg,rgba(255,255,255,.055),rgba(255,255,255,.012))}
.tpl-dark .metric strong{color:var(--fg)}
.tpl-dark .metric:first-child strong{color:var(--accent-ink)}
.tpl-dark .ex-num{background:linear-gradient(180deg,var(--accent-ink) 20%,rgba(var(--accent-rgb),.25));-webkit-background-clip:text;background-clip:text;color:transparent;padding-bottom:10px}
.tpl-dark .price{background:linear-gradient(155deg,rgba(var(--accent-rgb),.26),rgba(255,255,255,.03) 58%);border-color:rgba(var(--accent-rgb),.4);box-shadow:0 30px 80px rgba(0,0,0,.45)}
.tpl-dark .pkg{background:linear-gradient(180deg,rgba(255,255,255,.05),rgba(255,255,255,.015))}
.tpl-dark .pkg:first-child{border-color:rgba(var(--accent-rgb),.45);background:linear-gradient(160deg,rgba(var(--accent-rgb),.18),rgba(255,255,255,.02) 60%)}
.tpl-dark .thumb{box-shadow:0 20px 50px rgba(0,0,0,.5)}
.tpl-dark .lp-foot{background:#070708}
`,
  light: `
.tpl-light{--page:#E7E5E0;--bg:#FBFAF8;--bg-alt:#F3F2EE;--fg:#141416;--muted:#77777D;--line:rgba(20,20,22,.09);--card:#F3F2EE;--accent-ink:var(--ink-light);--top-bg:rgba(251,250,248,.9)}
.tpl-light .sec.alt{--card:#FBFAF8}
.tpl-light h1,.tpl-light h2,.tpl-light h3{letter-spacing:-.03em}
.tpl-light .lp-for{font-weight:500;letter-spacing:.2em}
.tpl-light .kicker{color:var(--muted);font-weight:500;letter-spacing:.22em;font-size:12px}
.tpl-light .kicker:before{width:7px;height:7px;border-radius:50%;background:var(--accent)}
.tpl-light .h2{font-size:calc(clamp(30px,4vw,50px) * var(--fit,1))}
.tpl-light .h-xl{font-size:calc(clamp(36px,5.8vw,74px) * var(--fit,1))}
.tpl-light .cv{padding-top:clamp(34px,5.6vw,72px);padding-bottom:clamp(30px,5.4vw,70px);grid-template-columns:1fr 1fr;grid-template-rows:auto 1fr auto;grid-template-areas:"brand side" ". side" "main main"}
.tpl-light .cv-doc{display:none}
.tpl-light .cv-side{flex-direction:column;align-items:flex-end;justify-content:flex-start;text-align:right;border:0;padding:0;gap:30px}
.tpl-light .cv-meta{flex-direction:column;gap:22px}
.tpl-light .cv-for strong{font-size:24px}
.tpl-light .cv-main{align-self:end;padding-bottom:0}
.tpl-light .cv-main:before{content:"";display:block;width:56px;height:3px;background:var(--accent);margin-bottom:40px}
.tpl-light .cv-main h1{font-size:calc(clamp(46px,7.6vw,100px) * var(--fit,1));letter-spacing:-.045em}
.tpl-light .cv-main h1 .dot{display:none}
.tpl-light .cv-next{bottom:auto;top:50%}
.tpl-light .co{grid-template-columns:1fr;gap:64px}
.tpl-light .metrics,.tpl-light .metrics.m-3,.tpl-light .metrics.m-4,.tpl-light .metrics.m-5,.tpl-light .metrics.m-6{grid-template-columns:none;grid-auto-flow:column;grid-auto-columns:1fr;gap:0}
.tpl-light .metrics .metric,.tpl-light .metrics.m-3 .metric:first-child,.tpl-light .metrics.m-5 .metric:first-child{grid-column:auto;background:none;border:0;border-left:1px solid var(--line);border-radius:0;padding:4px 32px}
.tpl-light .metric:first-child{border-left:0!important;padding-left:0!important}
.tpl-light .metric strong{color:var(--fg);font-size:clamp(40px,4.8vw,60px);letter-spacing:-.045em}
.tpl-light .metrics.many .metric strong{font-size:clamp(30px,3vw,38px)}
.tpl-light .gallery{--gg:10px}
.tpl-light .ph,.tpl-light .thumb,.tpl-light .cu-fig{border-radius:4px}
.tpl-light .ex-num{color:var(--fg);letter-spacing:-.07em}
.tpl-light .ex-desc{color:var(--accent-ink)}
.tpl-light .ob-list li{font-size:18px}
.tpl-light .price,.tpl-light .pkg{background:#fff;border-radius:8px;box-shadow:0 1px 0 rgba(0,0,0,.02),0 24px 60px -30px rgba(0,0,0,.18)}
.tpl-light .price{border-top:3px solid var(--accent)}
.tpl-light .pkg{padding:28px}
.tpl-light .ck{background:none;color:var(--accent-ink);border:1.5px solid currentColor}
.tpl-light .play{width:56px;height:56px;margin:-28px 0 0 -28px;background:rgba(255,255,255,.92);color:#111}
.tpl-light .pi-count i{background:none;border:1.5px solid var(--accent);color:var(--accent-ink)}
.tpl-light .k-closing .h-xl{max-width:760px}
.tpl-light .contacts{border-left:0;padding-left:0}
.tpl-light .btn-accept{border-radius:6px}
`,
  editorial: `
.tpl-editorial{--page:#D6CDBE;--bg:#F1EBE0;--bg-alt:#EAE2D4;--fg:#1D1B17;--muted:#71685B;--line:rgba(29,27,23,.2);--card:#E2D9CA;--accent-ink:var(--ink-light);--top-bg:rgba(241,235,224,.92)}
.tpl-editorial .lp-top{border-bottom-color:var(--fg)}
.tpl-editorial .lp-for{font-family:var(--tf);font-style:italic;text-transform:none;letter-spacing:0;font-size:17px;font-weight:400;color:var(--fg)}
.tpl-editorial .kicker{font-family:var(--tf);font-style:italic;text-transform:none;letter-spacing:0;font-size:22px;font-weight:400;color:var(--accent-ink);margin-bottom:18px}
.tpl-editorial .kicker:before{display:none}
.tpl-editorial .h2{font-size:calc(clamp(34px,4.8vw,64px) * var(--fit,1));line-height:1;letter-spacing:-.02em}
.tpl-editorial .h-xl{font-size:calc(clamp(40px,7vw,92px) * var(--fit,1));line-height:.95}
.tpl-editorial .lead{color:var(--fg);opacity:.78}
.tpl-editorial .wrap{border-top:1px solid var(--fg);padding-top:clamp(28px,3.4vw,44px)}
.tpl-editorial .hero .wrap,.tpl-editorial .lp-cta .wrap,.tpl-editorial .lp-foot .wrap{border-top:0;padding-top:0}
.tpl-editorial .cv{padding:0;grid-template-columns:1fr minmax(320px,34%);grid-template-rows:auto 1fr auto;grid-template-areas:"brand side" "main side" "doc side"}
.tpl-editorial .cv-brand{padding:clamp(32px,4.4vw,56px) clamp(24px,5vw,64px) 0}
.tpl-editorial .cv-main{padding:0 clamp(24px,5vw,64px) 40px;align-self:end}
.tpl-editorial .cv-main h1{font-size:calc(clamp(52px,9vw,124px) * var(--fit,1));line-height:.9;letter-spacing:-.03em}
.tpl-editorial .cv-main h1 .dot{color:var(--accent)}
.tpl-editorial .cv-doc{margin:0 clamp(24px,5vw,64px) 52px;padding-top:14px;border-top:1px solid var(--fg);color:var(--fg);align-self:end;font-family:var(--tf);font-style:italic;text-transform:none;letter-spacing:0;font-size:18px;font-weight:400}
.tpl-editorial .cv-side{background:var(--accent);color:var(--on-accent);flex-direction:column;align-items:flex-start;justify-content:space-between;border:0;padding:clamp(36px,4.4vw,56px) clamp(28px,3.8vw,48px) 52px}
.tpl-editorial .cv-side span{color:var(--on-accent-muted)}
.tpl-editorial .cv-for strong{font-size:clamp(30px,3.2vw,40px);line-height:1.02}
.tpl-editorial .cv-for em{color:var(--on-accent-muted)}
.tpl-editorial .cv-meta{flex-direction:column;gap:18px;width:100%;border-top:1px solid var(--on-accent-line);padding-top:22px}
.tpl-editorial .cv-next{left:33%}
.tpl-editorial .co{grid-template-columns:1fr 1fr;gap:0;align-items:stretch}
.tpl-editorial .co-head{padding-right:56px;border-right:1px solid var(--line);display:flex;flex-direction:column;justify-content:center}
.tpl-editorial .metrics,.tpl-editorial .metrics.m-3,.tpl-editorial .metrics.m-4,.tpl-editorial .metrics.m-5,.tpl-editorial .metrics.m-6{grid-template-columns:1fr;gap:0;align-content:center;padding-left:56px}
.tpl-editorial .metrics.m-4,.tpl-editorial .metrics.m-5,.tpl-editorial .metrics.m-6{grid-template-columns:1fr 1fr;column-gap:32px}
.tpl-editorial .metrics.m-5 .metric:first-child{grid-column:auto}
.tpl-editorial .metric{background:none;border:0;border-bottom:1px solid var(--line);border-radius:0;padding:22px 0}
.tpl-editorial .metric strong{font-size:clamp(48px,6vw,78px);color:transparent;-webkit-text-stroke:1.5px var(--fg);letter-spacing:-.02em}
.tpl-editorial .metric:first-child strong{color:var(--accent);-webkit-text-stroke:0}
.tpl-editorial .metrics.many .metric strong{font-size:clamp(36px,3.8vw,48px)}
.tpl-editorial .metric span{font-family:var(--tf);font-style:italic;font-size:18px;color:var(--fg)}
.tpl-editorial .st:not(.solo){grid-template-columns:1fr 250px;gap:40px}
.tpl-editorial .st:not(.solo) .st-head{order:2;align-self:start;border-top:3px solid var(--fg);padding-top:18px}
.tpl-editorial .st-head .h2{font-size:calc(clamp(32px,3.4vw,44px) * var(--fit,1))}
.tpl-editorial .gallery{--gg:8px}
.tpl-editorial .ph,.tpl-editorial .thumb,.tpl-editorial .cu-fig{border-radius:0}
.tpl-editorial .ex{grid-template-columns:1fr 1fr;gap:0}
.tpl-editorial .ex-stat{padding-right:48px}
.tpl-editorial .ex-num{font-size:calc(clamp(120px,19vw,260px) * var(--fitn,1));font-style:italic;letter-spacing:-.05em;color:var(--accent-ink);padding-right:.08em}
.tpl-editorial .ex-desc{font-family:var(--tf);font-style:italic;font-size:clamp(22px,2.2vw,28px);font-weight:400;margin-top:40px}
.tpl-editorial .ex-copy{border-left:1px solid var(--line);padding-left:48px}
.tpl-editorial .ob{grid-template-columns:.8fr 1.2fr}
.tpl-editorial .ob-list{gap:0 32px}
.tpl-editorial .ob-list li{flex-direction:column;gap:2px;border-top:1px solid var(--fg);padding:14px 0 18px;font-size:18px}
.tpl-editorial .ob-list .n{font-size:30px;font-weight:400;font-style:italic;letter-spacing:0}
.tpl-editorial .ob-list.many li{padding:10px 0 12px}
.tpl-editorial .ob-list.many .n{font-size:22px}
.tpl-editorial .price{background:none;border:0;border-top:3px solid var(--fg);border-radius:0;padding:26px 0 0}
.tpl-editorial .price-value{font-size:calc(clamp(48px,6.4vw,84px) * var(--fitp,1))}
.tpl-editorial .price-bill{font-family:var(--tf);font-style:italic;font-size:22px;font-weight:400}
.tpl-editorial .k-investment{background:var(--bg-alt)}
.tpl-editorial .pkg{background:none;border:0;border-top:3px solid var(--fg);border-radius:0;padding:20px 0 0}
.tpl-editorial .pkg:first-child{border-top-color:var(--accent)}
.tpl-editorial .pkg-name{font-family:var(--tf);font-style:italic;text-transform:none;letter-spacing:0;font-size:20px;font-weight:400}
.tpl-editorial .ck{background:none;color:var(--accent-ink);width:auto;border-radius:0}
.tpl-editorial .play{border-radius:0;background:var(--bg);color:var(--fg)}
.tpl-editorial .pi-count i{border-radius:0}
.tpl-editorial .k-closing .deco-a{display:block;right:0;top:0;bottom:0;width:44px;background:var(--accent)}
.tpl-editorial .contacts{border-left:0;padding-left:0;border-top:3px solid var(--fg);padding-top:18px}
.tpl-editorial .btn-accept{border-radius:0}
.tpl-editorial .lp-cta .kicker{color:var(--on-accent-muted)}
@media (max-width:900px){.tpl-editorial .k-closing .deco-a{width:12px}}
`,
  studio: `
.tpl-studio{--page:#C8CCD2;--bg:#ECEDEF;--bg-alt:#E3E5E8;--fg:#0F1012;--muted:#5C616A;--line:rgba(15,16,18,.16);--card:#FFFFFF;--grid:rgba(15,16,18,.055);--mono:ui-monospace,"SF Mono",SFMono-Regular,Menlo,Consolas,monospace;--accent-ink:var(--ink-light);--top-bg:rgba(236,237,239,.92)}
.tpl-studio .sec{background-color:var(--bg);background-image:linear-gradient(var(--grid) 1px,transparent 1px),linear-gradient(90deg,var(--grid) 1px,transparent 1px);background-size:40px 40px;background-position:-1px -1px;border-top:1px solid var(--fg)}
.tpl-studio .hero{border-top:0}
.tpl-studio .k-investment{background-image:linear-gradient(rgba(var(--accent-rgb),.07),rgba(var(--accent-rgb),.07)),linear-gradient(var(--grid) 1px,transparent 1px),linear-gradient(90deg,var(--grid) 1px,transparent 1px);background-size:auto,40px 40px,40px 40px}
.tpl-studio h1,.tpl-studio h2,.tpl-studio h3{letter-spacing:-.04em}
.tpl-studio .lp-top{border-bottom-color:var(--fg)}
.tpl-studio .lp-for{font-family:var(--mono);font-weight:500;letter-spacing:.06em;color:var(--fg)}
.tpl-studio .kicker{font-family:var(--mono);font-weight:500;font-size:12px;letter-spacing:.06em;color:var(--fg)}
.tpl-studio .kicker:before{width:10px;height:10px;background:var(--accent)}
.tpl-studio .h2{font-size:calc(clamp(30px,4.2vw,52px) * var(--fit,1))}
.tpl-studio .h-xl{font-size:calc(clamp(38px,6.2vw,80px) * var(--fit,1))}
.tpl-studio .lead{font-size:18px}
.tpl-studio .cv{padding:clamp(20px,3vw,40px);grid-template-columns:repeat(4,1fr);grid-template-rows:70px 1fr auto;grid-template-areas:"brand doc doc doc" "main main main main" "side side side side"}
.tpl-studio .cv-brand{align-self:stretch;display:flex;align-items:center;border:1px solid var(--fg);background:var(--card);padding:0 22px}
.tpl-studio .cv-brand img{height:calc(34px * var(--ls,1));max-height:64px;max-width:calc(200px * var(--ls,1))}
.tpl-studio .cv-doc{align-self:stretch;display:flex;align-items:center;justify-content:flex-end;border:1px solid var(--fg);border-left:0;background:var(--bg);padding:0 22px;font-family:var(--mono);font-weight:500;letter-spacing:.06em;color:var(--fg)}
.tpl-studio .cv-main{align-self:stretch;display:flex;flex-direction:column;justify-content:center;border:1px solid var(--fg);border-top:0;border-bottom:0;padding:48px clamp(24px,4.4vw,56px);background:rgba(236,237,239,.6)}
.tpl-studio .cv-main h1{font-size:calc(clamp(46px,8vw,104px) * var(--fit,1));letter-spacing:-.055em}
.tpl-studio .cv-main h1 .dot{color:var(--accent)}
.tpl-studio .cv-side{display:grid;grid-template-columns:2fr 2fr;gap:0;padding:0;border:1px solid var(--fg)}
.tpl-studio .cv-for{background:var(--accent);color:var(--on-accent);padding:24px 26px}
.tpl-studio .cv-for span,.tpl-studio .cv-for em{color:var(--on-accent-muted)}
.tpl-studio .cv-for strong{font-size:28px}
.tpl-studio .cv-meta{display:grid;grid-template-columns:1fr 1fr;gap:0;background:var(--card)}
.tpl-studio .cv-meta>div{padding:24px 26px;border-left:1px solid var(--fg)}
.tpl-studio .cv-next{font-family:var(--mono);letter-spacing:.06em;color:var(--fg)}
.tpl-studio .cv-for span,.tpl-studio .cv-meta span,.tpl-studio .price-label,.tpl-studio .price-extra span,.tpl-studio .contacts span,.tpl-studio .pk-head>span,.tpl-studio .pi-count,.tpl-studio .lp-foot{font-family:var(--mono);font-weight:500;letter-spacing:.06em}
.tpl-studio .k-cover .deco-a{display:block;z-index:2;right:84px;top:150px;width:34px;height:34px;background:linear-gradient(var(--fg),var(--fg)) center/1px 100% no-repeat,linear-gradient(var(--fg),var(--fg)) center/100% 1px no-repeat}
.tpl-studio .k-cover .deco-b{display:block;z-index:2;left:84px;bottom:190px;width:34px;height:34px;background:linear-gradient(var(--fg),var(--fg)) center/1px 100% no-repeat,linear-gradient(var(--fg),var(--fg)) center/100% 1px no-repeat}
.tpl-studio .metric{position:relative;border-radius:0;border:1px solid var(--fg);background:var(--card)}
.tpl-studio .metric:before{content:attr(data-i);position:absolute;right:14px;top:12px;font-family:var(--mono);font-size:10px;letter-spacing:.06em;opacity:.55}
.tpl-studio .metric strong{color:var(--fg);letter-spacing:-.05em}
.tpl-studio .metric:first-child{background:var(--accent);color:var(--on-accent);border-color:var(--accent)}
.tpl-studio .metric:first-child strong,.tpl-studio .metric:first-child span{color:var(--on-accent)}
.tpl-studio .metrics{gap:0}
.tpl-studio .metrics .metric+.metric{margin-top:-1px}
.tpl-studio .metrics.m-3 .metric,.tpl-studio .metrics.m-4 .metric,.tpl-studio .metrics.m-5 .metric,.tpl-studio .metrics.m-6 .metric{margin:0 0 -1px -1px}
.tpl-studio .gallery:not(.free){--gg:1px;background:var(--fg);border:1px solid var(--fg)}
.tpl-studio .ph,.tpl-studio .cu-fig{border-radius:0}
.tpl-studio .gallery.free .ph:not(.nat),.tpl-studio .cu-fig:not(.nat):not(.bleed),.tpl-studio .cu-img .ph:not(.nat){border:1px solid var(--fg)}
.tpl-studio .ph:after{content:attr(data-i);position:absolute;left:10px;bottom:8px;font-family:var(--mono);font-size:10px;color:#fff;background:rgba(0,0,0,.55);padding:3px 6px}
.tpl-studio .ph.empty:after,.tpl-studio .ph:not([data-i]):after{display:none}
.tpl-studio .ex-num{color:var(--fg);letter-spacing:-.07em}
.tpl-studio .ex-stat{border:1px solid var(--fg);background:var(--card);padding:34px 40px 30px;box-shadow:10px 10px 0 var(--accent)}
.tpl-studio .ex-desc{font-family:var(--mono);font-size:14px;letter-spacing:.04em;text-transform:uppercase}
.tpl-studio .ob-list,.tpl-studio .ob-list.few{gap:0;border-top:1px solid var(--fg);border-left:1px solid var(--fg)}
.tpl-studio .ob-list li{border-top:0;border-right:1px solid var(--fg);border-bottom:1px solid var(--fg);background:var(--card);padding:18px 20px;font-size:17px}
.tpl-studio .ob-list.many li{padding:12px 16px;font-size:15px}
.tpl-studio .ob-list .n{font-family:var(--mono);font-weight:500;font-size:11px}
.tpl-studio .price{border-radius:0;border:1px solid var(--fg);background:var(--card);box-shadow:12px 12px 0 var(--accent)}
.tpl-studio .price-extra{border-top-style:dashed;border-top-color:var(--fg)}
.tpl-studio .pkg{border-radius:0;border:1px solid var(--fg);background:var(--card)}
.tpl-studio .pkg:first-child{box-shadow:inset 0 6px 0 var(--accent)}
.tpl-studio .pkg-name{font-family:var(--mono);font-weight:500;letter-spacing:.06em}
.tpl-studio .pkg-price{border-top:1px dashed var(--fg)}
.tpl-studio .ck{border-radius:0}
.tpl-studio .thumb{border-radius:0;border:1px solid var(--fg)}
.tpl-studio .play,.tpl-studio .pi-count i{border-radius:0}
.tpl-studio .vnum{border-radius:0;font-family:var(--mono);font-weight:500}
.tpl-studio .contacts{background:var(--card);padding:26px 28px;border:1px solid var(--fg)}
.tpl-studio .btn-accept{border-radius:0;font-family:var(--mono);font-weight:600;letter-spacing:.02em;box-shadow:6px 6px 0 var(--fg)}
.tpl-studio .btn-accept:disabled{box-shadow:none}
.tpl-studio .lp-cta{border-top:1px solid var(--fg)}
@media (max-width:900px){
.tpl-studio .ex-stat{padding:26px!important;border:1px solid var(--fg)!important}
.tpl-studio .cv-side{margin:0!important;padding:0!important;gap:0!important;align-items:stretch!important}
.tpl-studio .cv-for{padding:20px!important}
.tpl-studio .cv-meta{padding:18px 20px!important}
.tpl-studio .contacts{padding:22px!important;border:1px solid var(--fg)!important;background:var(--card)!important}
.tpl-studio .k-cover .deco{display:none}
}
`,
  bold: `
.tpl-bold{--page:#0E0E0E;--bg:#FFFFFF;--bg-alt:#FFFFFF;--fg:#0E0E0E;--muted:rgba(14,14,14,.62);--line:rgba(14,14,14,.14);--card:#F1F1F1;--accent-ink:var(--ink-light);--top-bg:rgba(255,255,255,.94)}
.tpl-bold .sec{--bg:#FFFFFF;--fg:#0E0E0E;--muted:rgba(14,14,14,.62);--line:rgba(14,14,14,.14);--card:#F1F1F1;--accent-ink:var(--ink-light)}
.tpl-bold .sch-a{--bg:var(--accent);--fg:var(--on-accent);--muted:var(--on-accent-muted);--line:var(--on-accent-line);--card:var(--on-accent-card);--accent-ink:var(--on-accent)}
.tpl-bold .sch-k{--bg:#0E0E0E;--fg:#FFFFFF;--muted:rgba(255,255,255,.62);--line:rgba(255,255,255,.14);--card:#1B1B1B;--accent-ink:var(--ink-dark)}
.tpl-bold .k-investment{background:#0E0E0E}
.tpl-bold h1,.tpl-bold h2,.tpl-bold h3{text-transform:uppercase;letter-spacing:-.025em;line-height:1}
.tpl-bold .lp-top{border-bottom:3px solid #0E0E0E}
.tpl-bold .lp-for{font-weight:800;color:var(--fg)}
.tpl-bold .kicker{display:inline-flex;align-self:flex-start;background:var(--fg);color:var(--bg);padding:7px 12px;font-weight:800;letter-spacing:.12em;font-size:12px}
.tpl-bold .kicker:before{display:none}
.tpl-bold .sch-w .kicker{background:var(--accent);color:var(--on-accent)}
.tpl-bold .h2{font-size:calc(clamp(34px,5.2vw,66px) * var(--fit,1))}
.tpl-bold .h-xl{font-size:calc(clamp(40px,7vw,92px) * var(--fit,1));line-height:1}
.tpl-bold .lead{color:var(--fg);opacity:.8;font-weight:500}
.tpl-bold .cv{padding:clamp(28px,4.4vw,56px) var(--hx) 0}
.tpl-bold .cv-main h1{font-size:calc(clamp(52px,11vw,150px) * var(--fit,1));line-height:.92;letter-spacing:-.035em}
.tpl-bold .cv-main h1 .dot{color:var(--fg)}
.tpl-bold .cv-doc{color:var(--fg);font-weight:800}
.tpl-bold .cv-side{margin:0 calc(-1 * var(--hx));padding:26px var(--hx) 30px;background:#0E0E0E;color:#fff;border:0}
.tpl-bold .cv-side span,.tpl-bold .cv-for em{color:rgba(255,255,255,.6)}
.tpl-bold .cv-for strong{text-transform:uppercase;font-size:clamp(26px,2.6vw,32px)}
.tpl-bold .cv-next{color:var(--fg);bottom:clamp(140px,17vh,170px)}
.tpl-bold .k-cover .deco-a{display:block;right:80px;top:120px;width:170px;height:170px;border-radius:50%;background:var(--fg);opacity:.12}
.tpl-bold .metric{border:0;border-radius:0;background:var(--accent);color:var(--on-accent)}
.tpl-bold .metric strong{color:var(--on-accent);font-size:clamp(40px,5vw,66px);text-transform:uppercase;letter-spacing:-.04em}
.tpl-bold .metric span{color:var(--on-accent-muted);font-weight:600}
.tpl-bold .metric:nth-child(even){background:#0E0E0E;color:#fff}
.tpl-bold .metric:nth-child(even) strong{color:#fff}
.tpl-bold .metric:nth-child(even) span{color:rgba(255,255,255,.62)}
.tpl-bold .metrics.many .metric strong{font-size:clamp(32px,3.4vw,42px)}
.tpl-bold .ph,.tpl-bold .thumb,.tpl-bold .cu-fig{border-radius:0}
.tpl-bold .gallery{--gg:6px}
.tpl-bold .ex-num{font-size:calc(clamp(120px,20vw,280px) * var(--fitn,1));color:var(--fg);letter-spacing:-.07em}
.tpl-bold .ex-desc{font-weight:800;text-transform:uppercase;font-size:clamp(20px,2.2vw,26px);letter-spacing:-.01em}
.tpl-bold .ob-list li{border-top:3px solid var(--fg);font-weight:600}
.tpl-bold .ob-list .n{font-size:26px;font-weight:900;letter-spacing:-.02em}
.tpl-bold .ob-list.many .n{font-size:18px}
.tpl-bold .price{background:var(--accent);color:var(--on-accent);border:0;border-radius:0;padding:clamp(30px,3.8vw,48px)}
.tpl-bold .price-label,.tpl-bold .price-extra span{color:var(--on-accent-muted)}
.tpl-bold .price-bill{color:var(--on-accent);text-transform:uppercase;letter-spacing:.06em;font-weight:800}
.tpl-bold .price-extra{border-top-color:var(--on-accent-line)}
.tpl-bold .price-value{font-weight:900}
.tpl-bold .pkg{border:0;border-radius:0;border-top:10px solid var(--accent)}
.tpl-bold .pkg h3{font-size:34px}
.tpl-bold .ck{border-radius:0}
.tpl-bold .sch-a .ck{background:var(--fg);color:var(--bg)}
.tpl-bold .play{border-radius:0;width:70px;height:70px;margin:-35px 0 0 -35px}
.tpl-bold .pi-count i{border-radius:0;background:var(--fg);color:var(--bg)}
.tpl-bold .pi-count{color:var(--fg);font-weight:800}
.tpl-bold .vmeta strong{text-transform:uppercase}
.tpl-bold .contacts{border-left:4px solid var(--fg)}
.tpl-bold .btn-accept{border-radius:0;text-transform:uppercase;letter-spacing:.06em;font-weight:800}
.tpl-bold .lp-cta{background:#0E0E0E;color:#fff;--on-accent-muted:rgba(255,255,255,.66)}
.tpl-bold .lp-cta .kicker{background:var(--accent);color:var(--on-accent)}
.tpl-bold .lp-cta .btn-accept{background:var(--accent);color:var(--on-accent)}
.tpl-bold .lp-foot{background:#0E0E0E;color:rgba(255,255,255,.6);border-top:0}
.tpl-bold .lp-foot .wm{color:#fff}
`,
};
