// Made by build.mjs from tunes.css and sleeve.mjs, fade.mjs, hand.mjs, card.mjs, meters.mjs, hear.mjs, tunes.mjs. Change those, not this.
export default (in_clips, in_glass, in_notes, in_beats, in_visitors) => {
document.head.append(Object.assign(document.createElement("style"), { textContent: "\n.playlist{max-width:1080px}\n.tunerow{--wave:28px;position:relative;display:grid;grid-template-columns:minmax(0,1fr) auto 48px;grid-template-rows:34px calc(var(--wave) + 14px);align-items:center;gap:0 10px;padding:0 10px;margin:0 -10px;border-radius:20px;cursor:pointer;touch-action:manipulation;user-select:none;-webkit-user-select:none}\n.tunerow{border:0}.tunerow::after{content:\"\";position:absolute;left:80px;right:10px;bottom:0;height:1px;background:rgba(255,255,255,.12);transition:opacity .42s}.tunerow:is(.on,:last-child)::after{opacity:0}\n.tunerow .open{grid-area:1/1/3/3;display:grid;grid-template-columns:56px minmax(0,1fr);gap:14px;align-self:stretch;min-height:0;padding:0;border-radius:18px}\n.tunerow .kind{position:relative;width:56px;height:56px;background:rgba(255,255,255,.08);align-self:center}\n.tunerow .name{display:flex;flex-wrap:wrap;align-items:baseline;gap:9px;align-self:start;height:33px;overflow:hidden;padding:11px 44px 0 0;line-height:22px}\n.tunerow strong{flex:0 1 auto;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.tunerow .under{display:contents;white-space:nowrap;font-size:13px}.tunerow .under:empty{display:none}.tunerow .best{order:1}.tunerow .under .last{order:2}\n.tunerow .long{transition:color .42s;grid-area:1/2;align-self:start;padding-top:12px;pointer-events:none;color:var(--mut);font-size:14px;line-height:21px;font-variant-numeric:tabular-nums}\n.tunerow .into{grid-area:1/3/3/4;width:48px;height:64px;border-radius:18px;background:none;color:var(--mut)}.tunerow .into svg{width:22px;height:22px;transform:scaleX(-1)}\n.rowwave{position:relative;grid-area:2/1/3/3;z-index:1;align-self:start;margin-left:70px;height:var(--wave)}\n.rowwave>svg{display:block;width:100%;height:100%;opacity:.42}\n.tunerow:not(.on) .rowwave{pointer-events:none}\n.rowwave .done{pointer-events:none}\n.tunerow{isolation:isolate}.tunerow::before{content:\"\";position:absolute;inset:0;z-index:-1;border-radius:inherit;background:rgba(255,255,255,.12);opacity:0;transition:opacity .42s}\n.tunerow.on{--wave:56px}.tunerow.on::before{opacity:1}\n.tunerow.on .long{color:#fff}\n.rowwave .wave{height:56px;margin:0;touch-action:pan-y}.rowwave .wave svg{top:8px;height:40px}.rowwave .loupe{height:56px}.rowwave .loupe .mag{top:-22px}.rowwave .wave .loupe .mag svg{top:26px;height:48px}\n.dance{position:absolute;inset:0;display:flex;opacity:0;transition:opacity .42s;align-items:center;justify-content:center;gap:4px;background:rgba(0,0,0,.5)}\n.on .dance{opacity:1}\n.dance i{width:4px;height:22px;border-radius:2px;background:#fff;transform:scaleY(.3)}.dance i:nth-child(2){transform:scaleY(.6)}\n@media(prefers-reduced-motion:no-preference){.on.goes .dance i{animation:dances .5s ease-in-out infinite alternate}.on.goes .dance i:nth-child(2){animation-duration:.38s}.on.goes .dance i:nth-child(3){animation-duration:.62s}}\n:root.lock .dance i{animation-play-state:paused!important} /* the list is out of sight */\n@keyframes dances{from{transform:scaleY(.25)}to{transform:none}}\n@media(hover:hover){.tunerow:not(.on):hover{background:rgba(255,255,255,.06)}.tunerow:hover .into{color:#fff}}\n@media(min-width:800px){\n.tunerow{--wave:44px;grid-template-columns:minmax(200px,300px) minmax(0,1fr) 48px 52px;grid-template-rows:80px;gap:0 20px}\n.tunerow .open{grid-area:1/1}\n.tunerow .name{display:block;align-self:center;height:auto;padding:0}.tunerow strong{display:block}.tunerow .under{display:block;margin-top:2px;overflow:hidden;text-overflow:ellipsis;font-size:14px}.tunerow .under span+span::before{content:\", \"}\n.rowwave{grid-area:1/2;align-self:center;margin:0}\n.tunerow .long{grid-area:1/3;align-self:center;padding:0;text-align:right;font-size:15px}.tunerow .into{grid-area:1/4}\n}\n\n#groups{margin:0 0 14px}\n#groups .seg{--tab:min(112px,(100vw - 40px)/var(--n));height:48px;-webkit-backdrop-filter:none;backdrop-filter:none;touch-action:pan-y}\n#groups .run>span{font-size:clamp(10.5px,3.1vw,15px);letter-spacing:-.01em}#groups .run i{font-style:normal;opacity:.55}#groups .run .on i{opacity:1}\n.sheet .four{grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin:0}\n.four button{min-height:48px;padding:0;font-size:clamp(12px,3.2vw,14px)}\n@media(max-width:350px){.sheet .four{grid-template-columns:1fr 1fr}}\n\n#mini{position:fixed;z-index:6;left:16px;right:16px;bottom:calc(84px + var(--sb));height:60px;border-radius:99px;display:flex;align-items:center;gap:2px;padding:0 6px;-webkit-backdrop-filter:blur(14px) saturate(1.8) brightness(.55);backdrop-filter:blur(14px) saturate(1.8) brightness(.55);transition:bottom .42s var(--mo),left .42s var(--mo),right .42s var(--mo),height .42s var(--mo);animation:rise .5s var(--sp);user-select:none;-webkit-user-select:none}\n#tothe{flex:1;display:flex;align-items:center;gap:12px;height:100%;overflow:hidden}\n#mini .says2{position:relative;min-width:0}#mini .mug{position:relative;overflow:hidden;width:44px;height:44px;border-radius:50%;flex:none;margin-left:2px;transition:width .42s var(--mo),height .42s var(--mo)}.mug img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}\n#mini strong{display:block;font-weight:600;font-size:16px;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n#mini .under{margin:0;white-space:nowrap}\n#mini .round{width:46px;height:46px}#mini .round svg{width:24px;height:24px}\n#mini .line{position:absolute;left:66px;right:104px;bottom:6px;height:2px;border-radius:2px;overflow:hidden;background:rgba(255,255,255,.22)}\n#mini .line i{position:absolute;inset:0;background:#fff;transform-origin:0 0;transform:scaleX(0)} /* no glide: it moves half a pixel at a time, and every step of a glide draws all the glass around it anew */\n.plays #home{padding-bottom:calc(200px + var(--sb))}\n@media(min-width:800px){#mini{left:50%;right:auto;width:470px;margin-left:-235px}}\n@media(max-width:799px){\n.plays #dock #search{margin-left:auto}\n.plays:has(#dock.tiny) #mini{left:72px;right:72px;bottom:calc(14px + var(--sb));height:48px;padding-left:2px}\n.plays:has(#dock.tiny #add) #mini{right:130px}\n.plays:has(#dock.tiny) #mini .mug{width:38px;height:38px}\n.plays:has(#dock.tiny) :is(#mnext,#mini .under,#mini .line){display:none}\n.plays:has(#dock.tiny) #mini .round{width:42px;height:42px}\n}\n.plays:has(.find) #mini{bottom:calc(84px + var(--sb))}\n\n.tunes .glass{-webkit-backdrop-filter:saturate(1.8) brightness(1.08);backdrop-filter:saturate(1.8) brightness(1.08)}\n.tunes .more .two{gap:6px}\n.tunes.player{touch-action:pan-y;--strip:72px}\n.tune{margin:auto 0;display:grid;grid-template-columns:minmax(0,1fr);z-index:1}\n.tunes .foot{display:contents}\n.meters{position:relative;display:block;height:var(--strip);margin:12px 16px 0;padding:10px 12px;border-radius:20px;background:rgba(0,0,0,.36);touch-action:manipulation;box-shadow:inset 0 0 0 .5px rgba(255,255,255,.16)}\n.meters canvas{display:block;width:100%;height:100%}\n.loudness{position:absolute;display:flex;flex-direction:column;justify-content:center;line-height:1.15;font-variant-numeric:tabular-nums;white-space:nowrap}\n.loudness b{font-size:16px;font-weight:700}.loudness i{font-style:normal;font-size:10px;color:rgba(255,255,255,.75)}.loudness small{font-size:10px;color:rgba(255,255,255,.75)}\n.loudness .far,.big .loudness .near{display:none}.big .loudness .far{display:inline}\n.tunes.big{--strip:min(calc(100vw - 32px),max(190px,calc(100dvh - 432px)))}.big .art{display:none}\n.big .loudness b{font-size:30px}.big .loudness :is(i,small){font-size:13px}\n.art{position:relative;flex:none;width:min(calc(100vw - 40px),max(150px,calc(100dvh - 516px)));aspect-ratio:1;margin:10px auto 0}\n.sleeve{position:absolute;inset:0;display:block;width:100%;height:100%;background:var(--ink);border-radius:22px;overflow:hidden}\n.sleeve img{position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;-webkit-user-drag:none}\n.sleeve img,.hearing img{object-fit:cover}\n.tunes .glows i{position:absolute;inset:0;background:radial-gradient(95vw 95vw at 50% 33%,color-mix(in srgb,var(--ink) 42%,transparent),transparent 72%) var(--ground)}.tunes .glows i+i{will-change:opacity}\n#look{position:absolute;right:10px;bottom:10px;width:44px;height:44px;background:rgba(0,0,0,.62)}#look svg{width:21px;height:21px}\n.tunes .info p{font-size:15px}.tunes .info .facts{color:#fff;font-weight:600;font-size:16px}\n.tunes .info{padding-top:14px}\n.tunes #tedit{margin-left:auto}\n#takes .seg.small{--tab:48px;height:48px}#takes select{min-height:48px;border:0;font-size:15px}#takes option{color:#000;background:#fff}\n#tloop[aria-pressed=true]{background:#fff;color:#1b0a10}\n.tunes #tsave{text-decoration:none}\n@media(max-width:799px){.tunes .when{display:none}.tunes .keys .round.big{width:78px;height:78px}.tunes .keys .round{width:56px;height:56px}.tunes .info{padding-top:12px}}\n@media(max-width:799px){\n.tunes.player{container:beat/size}\n.tune{flex:1 0 auto;margin:0;padding-top:8px;grid-template-rows:minmax(110px,1fr)}\n.tunes .art{width:auto;height:min(100%,100vw - 40px);aspect-ratio:1;margin:0;place-self:center}\n.tunes.big .tune{grid-template-rows:minmax(190px,1fr)}.tunes.big .meters{height:min(100% - 12px,100vw - 32px);align-self:center}\n.tunes .info h2{font-size:clamp(20px,(100vw - 90px)/(var(--signs,1)*.7),clamp(26px,7vw,34px));line-height:1.15}\n.tunes .clock{margin-top:2px}.tunes .wave{margin-top:0}\n.tunes .time{min-height:18px;margin-top:4px;z-index:1}\n.tunes .keys{gap:clamp(6px,5.6vw,22px);margin:-6px 0 0!important}\n.tunes .more{min-height:44px;margin-top:-4px}.tunes .more .round{width:44px;height:44px}\n#takes .seg.small{height:44px}#takes select{min-height:44px}\n}\n@media(max-width:345px){#takes .seg.small{--tab:38px}.tunes .keys .round{width:48px;height:48px}.tunes .keys .round.big{width:66px;height:66px}}\n.bare{display:none;position:absolute;inset:0}.bare>span{position:absolute;inset:0;display:grid;place-items:center}.bare svg{width:76%;height:44%}\n@media(max-width:799px){@container beat (max-height:560px){\n.tune{flex:none;margin:auto 0;padding:0;grid-template-columns:min(150px,38vw) minmax(0,1fr);grid-template-rows:none;column-gap:16px}\n.tunes .art{width:auto;height:auto;place-self:auto;margin:8px 0 0 20px}.tunes .art .sleeve{border-radius:16px}\n.tunes .info{align-self:center;padding:8px 20px 0 0}.tunes .info h2{font-size:clamp(18px,(62vw - 86px)/(var(--signs,1)*.7),24px)}\n:is(.meters,.tunes .controls){grid-column:1/-1}\n.meters{grid-row:2}.tunes .info{grid-row:1;grid-column:2}\n.tunes.big .tune{flex:1 0 auto;grid-template-rows:auto minmax(190px,1fr)}.tunes.big .info{grid-column:1/-1;padding:0 20px}\n.sleeve.plain .bare{display:block}\n}}\n@media(min-width:800px){.meters{margin-inline:24px}}\n@media(min-width:960px){\n.tunes.player{--strip:124px}.tunes.big{--strip:min(300px,34dvh)}\n.tunes .tune{grid-template-columns:min(440px,38vw,calc(100dvh - 176px - var(--strip))) minmax(0,1fr);grid-template-rows:1fr auto auto;column-gap:clamp(28px,4.4vw,64px);width:min(1180px,calc(100vw - 48px));margin:auto}\n.tunes .art,.tunes.big .art{display:block;width:100%;margin:0;grid-area:1/1/3/2}.sleeve{border-radius:28px}\n.tunes .glows i{background:radial-gradient(48vw 48vw at 28% 46%,color-mix(in srgb,var(--ink) 42%,transparent),transparent 72%) var(--ground)}\n.tunes :is(.info,.controls){width:auto;margin:0}\n.tunes .info{padding:0 0 10px;grid-area:1/2;align-self:end}.tunes .info h2{font-size:clamp(34px,4.2vw,60px);line-height:1}\n.tunes .info .facts{font-size:20px;margin-top:12px}\n.tunes .controls{grid-area:2/2}\n.meters{grid-area:3/1/4/-1;margin:26px 0 0;padding:14px 18px;border-radius:26px}\n.loudness .near{display:none}.loudness .far{display:inline}\n.loudness b{font-size:26px}.loudness :is(i,small){font-size:13px}.big .loudness b{font-size:44px}\n}\n@media(min-width:800px){.clock{grid-column:1/-1}.tunes .keys{grid-area:4/2}.tunes .more .two{grid-area:4/3}.tunes #takes{grid-area:4/1;justify-self:start}}\n@media(min-width:960px) and (max-width:1120px){.tunes .controls{grid-template-columns:auto 1fr auto;column-gap:10px}.tunes .keys{gap:12px;justify-content:center}.tunes .keys .round{width:48px;height:48px}.tunes .keys .round.big{width:68px;height:68px}}\n\n:root{--fade:.65s cubic-bezier(.4,0,.2,1)}\nhtml:has(.playlist){transition:background-color var(--fade)}\n.tunes.player{transition:background-color var(--fade)}\n:is(.tunes,.rowwave) .loupe{transition:scale .5s var(--sp),background-color var(--fade)}\n:is(.tunes,.rowwave) .wave.run .loupe{transition:translate .26s linear,scale .5s var(--sp),background-color var(--fade)}\n:is(.tunes,.rowwave) .wave.leap .loupe{transition:translate .28s cubic-bezier(.2,.8,.2,1),scale .5s var(--sp),background-color var(--fade)}\n.gone{position:absolute!important;margin:0!important;pointer-events:none}.rowwave>.gone{left:0;right:0;top:0}\n.tunes .info{position:relative}\n.tunes :is(.rise,.info,.controls,.meters){animation:comes .5s cubic-bezier(.2,.8,.2,1) backwards}.tunes .meters{animation-delay:.05s}.tunes .info{animation-delay:.08s}.tunes .controls{animation-delay:.11s}\n@keyframes comes{from{opacity:0;transform:translateY(20px)}}\n.tunes.player[hidden]{opacity:0;pointer-events:none;transition:opacity .28s,display .28s allow-discrete}\n\n.art{perspective:900px;cursor:grab;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}.art:active{cursor:grabbing}\n.leans{position:absolute;inset:0;transform-style:preserve-3d;-webkit-transform-style:preserve-3d}\n.shade{position:absolute;inset:6% 5% 0;border-radius:28px;background:rgba(0,0,0,.5);filter:blur(18px);transform:translate(0,10px)}\n.shine{position:absolute;inset:-60%;opacity:0;pointer-events:none;background:radial-gradient(closest-side,rgba(255,255,255,.34),rgba(255,255,255,.12) 42%,transparent 72%)}\n.sleeve::after{content:\"\";position:absolute;inset:0;border-radius:inherit;pointer-events:none;box-shadow:inset 0 0 0 1px rgba(255,255,255,.1),inset 0 1px 0 rgba(255,255,255,.2)}\n.leans>#look{transform:translateZ(26px)}.leans>#look:is(:active,.down){transform:translateZ(26px) scale(1.1)}\n\n.hearing{display:grid;grid-template-columns:104px 1fr;gap:16px;align-items:center;margin-bottom:6px}\n.hearing img,.hearing .blank{width:104px;height:104px;border-radius:18px;display:block}\n.hearing .blank{background:rgba(0,0,0,.3);display:flex;align-items:center;justify-content:center;gap:5px}\n.blank i{width:6px;height:44px;border-radius:3px;background:#fff;animation:nods .7s ease-in-out infinite alternate}.blank i:nth-child(2){animation-delay:-.35s}.blank i:nth-child(3){animation-delay:-.6s}\n@keyframes nods{from{transform:scaleY(.25)}}\n.hearing b{display:block;font-size:17px;overflow-wrap:anywhere}\n.pair{display:grid;grid-template-columns:1fr 1fr;gap:0 12px}\n.count{display:flex;border-radius:14px;background:rgba(0,0,0,.36);align-items:center}\n.sheet .count input{background:none;text-align:center;padding:13px 0;font-variant-numeric:tabular-nums;-moz-appearance:textfield;appearance:textfield;width:100%;border:0;color:#fff;font-size:16px}\n.count input::-webkit-inner-spin-button{display:none;-webkit-appearance:none}\n.count button{flex:none;width:44px;height:48px;text-align:center;font-weight:600}\n.sheet .hint2{font-size:13px;margin-top:6px}\n.stays{margin-top:18px;padding:14px 16px;border-radius:18px;background:rgba(0,0,0,.28)}\n.stays b{display:block;font-size:15px;overflow-wrap:anywhere}.stays p{font-size:14px}\n.sheet .stays label.tick{margin-top:4px}\n.where.pick{margin:16px 0 0}\n\n.shown{position:relative;width:min(220px,30dvh);aspect-ratio:1;margin:0 auto 16px;border-radius:22px;overflow:hidden;background:var(--ink)}\n.shown img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}\n.inks{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:4px;justify-items:center}\n.inks button{width:44px;height:44px;border-radius:50%;padding:5px;background:linear-gradient(var(--a),var(--a)) content-box;overflow:hidden;position:relative}\n.inks button::before{content:\"\";position:absolute;inset:5px;border-radius:50%;background:linear-gradient(115deg,var(--a) 62%,var(--b) 62%)}\n.inks [aria-pressed=true]{box-shadow:inset 0 0 0 2.5px #fff}\n.sheet .same{min-height:44px;font-size:14px;text-decoration:underline;text-underline-offset:3px}\n.recover{margin-top:14px}.recover summary{min-height:44px;display:flex;align-items:center;font-weight:600;font-size:15px;cursor:pointer;text-decoration:underline;text-underline-offset:3px}\n@media(min-width:520px){.inks{grid-template-columns:repeat(12,minmax(0,1fr));gap:0}.inks button{width:34px;height:44px;padding:0;background:none}.inks button::before{inset:7px 2px}}\n\n.clock{display:flex;align-items:center;min-height:20px;font-size:14px;font-weight:600;line-height:20px;font-variant-numeric:tabular-nums}\n.clock #tnow{margin-left:auto}.clock #tlength:not(:empty)::before{content:\"/\";margin:0 5px;opacity:.6}\n.best{flex:none;padding:0 7px;border-radius:99px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.4);color:rgba(255,255,255,.85);font-size:11px;font-weight:600;line-height:18px;letter-spacing:.01em}\n.tunerow .best{align-self:center}\n.offer{position:absolute;inset:0;display:grid;place-items:center;font-size:14px;font-weight:600;color:rgba(255,255,255,.85)}\n.meters.bare :is(canvas,.loudness){opacity:.25}.meters.bare .loudness{visibility:hidden}\n\n#going:not(:empty){margin-bottom:26px;max-width:620px}\n.up1{display:grid;grid-template-columns:72px 1fr;gap:16px;align-items:center}.up1 img{width:72px;height:72px;border-radius:14px;object-fit:cover;display:block}\n.up1 .tail button{margin-left:auto}.up1 .tail button+button{margin-left:0}\n.plays #picked{bottom:calc(156px + var(--sb))}\n\n#tedit{width:44px;height:44px;margin-block:-5px;flex:none;border-radius:50%;display:grid;place-items:center;opacity:.8}#tedit svg{width:20px;height:20px}\n.time:has(#ttalk:not([hidden])){align-items:center;height:var(--talk);margin-top:6px}\n#ttalk{width:var(--talk);height:var(--talk)}\n#ttalk::after{content:\"\";position:absolute;inset:-4px}\n.time:has(#ttalk:not([hidden])) #tsaid{top:7px}\n@media(max-width:799px) and (max-height:690px){.time:has(#ttalk:not([hidden])){--talk:38px;margin-top:4px}.time:has(#ttalk:not([hidden]))+.keys{margin:0 0 6px}}\n.tunes.writes .time>:not(#twrite){visibility:hidden}\n#twrite{position:absolute;inset:0;display:flex;align-items:center;gap:8px;animation:opens .4s var(--sp);transform-origin:0 50%}\n#twrite button{flex:none;width:40px;height:40px;border-radius:50%;display:grid;place-items:center;background:rgba(255,255,255,.14)}\n#twrite #tland{background:#fff;color:#1b0a10}#twrite svg{width:20px;height:20px}\n#twrite input{flex:1;height:40px;border:0;border-radius:99px;padding:0 15px;background:rgba(0,0,0,.42);color:#fff;font-size:16px;user-select:text;-webkit-user-select:text}\n#twrite input::placeholder{color:rgba(255,255,255,.72)}#twrite input:focus{outline:2px solid rgba(255,255,255,.75);outline-offset:0}\n#tsaid{position:absolute;z-index:3;left:0;top:-2px;max-width:min(100%,460px);margin:0;padding:6px 12px;border-radius:12px;background:#0d0a0b;color:#fff;font-size:14px;font-weight:600;line-height:1.3;pointer-events:none;overflow-wrap:anywhere;transform-origin:var(--tip,18px) 0}\n#tsaid::before{content:\"\";position:absolute;left:var(--tip,18px);top:-4px;width:10px;height:10px;margin-left:-5px;rotate:45deg;border-radius:2px;background:inherit}\n" }));
// ---- sleeve.mjs
const in_sleeve = (() => {
const INKS = [["#c5301d", "#ffe3c4"], ["#db5a14", "#fff0cf"], ["#e8a317", "#3a1608"], ["#a3a11c", "#fffbd6"], ["#2b7a3d", "#f3f7c4"], ["#0b7566", "#ffe9c7"], ["#0c6c94", "#e2f7ff"], ["#1c50b8", "#ffe9d2"], ["#3a3cad", "#fff0d9"], ["#642b94", "#ffe3ee"], ["#97226d", "#ffe7d1"], ["#b01d47", "#ffe2dc"]];
const COLOURS = INKS.length;
const inksOf = (ink) => INKS[ink];
const inkOfTitle = (title) => [...title.toLowerCase()].reduce((sum, sign) => (sum * 31 + sign.codePointAt(0)) % 9973, 7) % COLOURS;
const inkOfKey = (key, title) => (key < 0 ? inkOfTitle(title) : ((key % 12) * 7 + (key >= 12 ? 9 : 0)) % 12);
const FONT = 'Archivo, "Arial Black", sans-serif';
function drawCover(pen, size, { title, ink, line }) {
  const [ground, text] = INKS[ink];
  pen.fillStyle = ground;
  pen.fillRect(0, 0, size, size);
  pen.fillStyle = text;
  pen.textBaseline = "alphabetic";
  const edge = size * 0.075;
  const wide = size - edge * 2;
  const words = title.trim().split(/\s+/);
  const width = (what, tall) => { pen.font = `700 ${tall}px ${FONT}`; return pen.measureText(what).width; };
  let best = { tall: 0 };
  for (let many = 1; many <= Math.min(5, words.length); many++) {
    const lines = Array(many).fill("");
    let k = 0;
    const share = title.length / many;
    for (const word of words) { if (lines[k] && k < many - 1 && (lines[k].length + word.length / 2 > share || words.length <= many)) k++; lines[k] += (lines[k] ? " " : "") + word; }
    const full = lines.filter(Boolean);
    const tall = Math.min(wide / Math.max(...full.map((one) => width(one, 100) / 100)), (size * 0.74) / full.length / 0.92, size * 0.34);
    if (tall > best.tall * 1.05) best = { tall, full };
  }
  pen.font = `700 ${best.tall}px ${FONT}`;
  best.full.forEach((one, i) => pen.fillText(one, edge - best.tall * 0.04, edge + best.tall * (0.74 + i * 0.92)));
  pen.font = `700 ${size * 0.05}px ${FONT}`;
  pen.fillText(line, edge, size - edge);
}
async function movesAs(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const says = (at, word) => [...word].every((sign, i) => bytes[at + i] === sign.charCodeAt(0));
  if (says(0, "RIFF") && says(8, "WEBP")) return says(12, "VP8X") && bytes[20] & 2 ? "webp" : "";
  if (!says(0, "GIF8")) return "";
  let frames = 0;
  for (let i = 13; i < bytes.length - 3 && frames < 2; i++) if (bytes[i] === 0x21 && bytes[i + 1] === 0xf9 && bytes[i + 2] === 4) frames++; // what stands before every frame
  return frames > 1 ? "gif" : "";
}

return { COLOURS, inksOf, inkOfKey, drawCover, movesAs };
})();

// ---- fade.mjs
const in_fade = (() => {
const { still } = in_glass;

const FADE = 650; // milliseconds. The same as --fade in tunes.css
const EASE = "cubic-bezier(.4,0,.2,1)";
const quiet = () => still.matches || document.hidden;
const fade = (one, frames, duration = FADE) => (quiet() ? undefined : one.animate(frames, { duration, easing: EASE }));
const seen = (one) => { const now = parseFloat(getComputedStyle(one).opacity); return Number.isNaN(now) ? 1 : now; };
function goes(one, from, duration = FADE) {
  const run = from > 0.01 && fade(one, [{ opacity: from }, { opacity: 0 }], duration);
  const gone = () => one.remove();
  if (run) run.finished.then(gone, gone);
  else gone();
}
function ghost(one) {
  one.classList.add("gone");
  one.setAttribute("aria-hidden", "true");
  for (const name of ["id", "role", "tabindex", "aria-label"]) one.removeAttribute(name);
  return one;
}

const parse = (colour) => (colour[0] === "#" ? colour.match(/\w\w/g).map((two) => parseInt(two, 16)) : colour.match(/[\d.]+/g).map(Number));
const mix = (from, to, part) => from.map((one, i) => one + (to[i] - one) * part);
function makeWash(place) {
  place.innerHTML = "<i></i><i></i>";
  const [under, over] = place.children;
  const paint = (layer, colours) => ["--ground", "--ink"].forEach((name, i) => layer.style.setProperty(name, `rgb(${colours[i].map((one) => one.toFixed(1)).join(" ")})`));
  let [below, above, run] = [null, null, null];
  return function set(ground, ink, atOnce = false) {
    const next = [parse(ground), parse(ink)];
    if (above && !atOnce && String(next) === String(above)) return;
    if (!above || atOnce || quiet()) {
      run?.cancel();
      run = null;
      above = below = next;
      paint(under, next);
      return paint(over, next);
    }
    const part = seen(over);
    below = below.map((colour, i) => mix(colour, above[i], part));
    above = next;
    paint(under, below);
    paint(over, above);
    run?.cancel();
    run = fade(over, [{ opacity: 0 }, { opacity: 1 }]);
  };
}

function makePicture(place) {
  let wanted = place.querySelector("img").getAttribute("src");
  return function show(src, atOnce = false) {
    if (src === wanted) return;
    const first = !wanted;
    wanted = src;
    const all = [...place.querySelectorAll("img")];
    if (first || atOnce || quiet()) {
      all.slice(0, -1).forEach((one) => one.remove());
      return void (all.at(-1).src = src);
    }
    const next = all.at(-1).cloneNode();
    next.src = src;
    const put = () => {
      if (wanted !== src) return;
      const old = [...place.querySelectorAll("img")];
      old.at(-1).after(next);
      const clear = () => old.forEach((one) => one.remove());
      const run = fade(next, [{ opacity: 0 }, { opacity: 1 }]);
      if (run) run.finished.then(clear, clear);
      else clear();
    };
    if (next.decode) next.decode().then(put, put);
    else put();
  };
}

function showText(one, text, atOnce = false) {
  if (one.textContent === text) return;
  if (!atOnce && !quiet() && one.offsetWidth) {
    const old = ghost(one.cloneNode(true));
    Object.assign(old.style, { left: `${one.offsetLeft}px`, top: `${one.offsetTop}px`, width: `${one.offsetWidth + 1}px` });
    one.parentNode.append(old);
    goes(old, seen(one), 240);
    fade(one, [{ opacity: 0 }, { opacity: 0, offset: 0.12 }, { opacity: 1 }], 480);
  }
  one.textContent = text;
}

function crossWave(bar, change) {
  if (!quiet()) for (const one of bar.querySelectorAll(":scope>:is(.dim,.done):not(.gone)")) {
    const old = ghost(one.cloneNode(true));
    const from = seen(one);
    one.before(old);
    goes(old, from);
  }
  change();
  for (const one of bar.querySelectorAll(":scope>:is(.dim,.done,.marks):not(.gone),.mag")) fade(one, [{ opacity: 0 }, {}]);
}

function crossInside(place, html) {
  for (const one of quiet() ? [] : place.querySelectorAll(":scope>:not(.gone)")) {
    const from = seen(one);
    one.style.height = `${one.getBoundingClientRect().height}px`;
    goes(ghost(one), from, 320);
  }
  if (quiet()) place.innerHTML = "";
  place.insertAdjacentHTML("beforeend", html);
  fade(place.lastElementChild, [{ opacity: 0 }, {}], 420);
  return place.lastElementChild;
}

function crossPlate(plate) {
  if (quiet() || !plate.width || !plate.clientWidth) return;
  const old = ghost(document.createElement("canvas"));
  [old.width, old.height] = [plate.width, plate.height];
  old.getContext("2d").drawImage(plate, 0, 0);
  Object.assign(old.style, { left: `${plate.offsetLeft}px`, top: `${plate.offsetTop}px`, width: `${plate.clientWidth}px`, height: `${plate.clientHeight}px` });
  const from = seen(plate);
  plate.after(old);
  goes(old, from);
  fade(plate, [{ opacity: 0 }, { opacity: 1 }]);
}

const slides = new WeakMap();
function slideRows(rows, change) {
  if (quiet()) return change();
  const top = (row) => row.getBoundingClientRect().top;
  const was = rows.map(top);
  change();
  for (const row of rows) slides.get(row)?.cancel();
  const now = rows.map(top);
  rows.forEach((row, i) => {
    const by = was[i] - now[i];
    if (Math.abs(by) < 0.5 || Math.min(was[i], now[i]) > innerHeight || Math.max(was[i], now[i]) < -200) return;
    slides.set(row, row.animate([{ transform: `translateY(${by}px)` }, { transform: "none" }], { duration: 420, easing: "cubic-bezier(.2,.8,.2,1)" }));
  });
}

return { FADE, makeWash, makePicture, showText, crossWave, crossInside, crossPlate, slideRows };
})();

// ---- hand.mjs
const in_hand = (() => {
const OUT = 260; // milliseconds
const IN = 45; // short, or the first beat of a bar would lose its kick
const LATEST = 1500; // the next one may be a while coming: no longer than this does the old one play on

function makeHands(ears) {
  const make = () => {
    const one = new Audio();
    one.preload = "metadata";
    for (const [name, hear] of Object.entries(ears)) one[`on${name}`] = () => one === hands.now && hear();
    return one;
  };
  const idle = [];
  const leaving = new Set();
  const ramps = new Map();
  let loud = 1; // as the owner of these ears wants it
  const parts = new WeakMap(); // how much of that each one has: less than all of it only while they fade
  const partOf = (one) => parts.get(one) ?? 1;
  const give = (one, part) => {
    parts.set(one, part);
    one.volume = Math.max(0, Math.min(1, part * loud));
  };
  function ramp(one, to, time, then) {
    clearInterval(ramps.get(one));
    const [from, since] = [partOf(one), performance.now()];
    const go = () => {
      const part = Math.min(1, (performance.now() - since) / time);
      give(one, to > from ? from + (to - from) * Math.sin((part * Math.PI) / 2) : to + (from - to) * Math.cos((part * Math.PI) / 2));
      if (part < 1) return;
      clearInterval(ramps.get(one));
      ramps.delete(one);
      then?.();
    };
    ramps.set(one, setInterval(go, 15));
    go();
  }
  const still = (one) => {
    clearInterval(ramps.get(one));
    ramps.delete(one);
  };
  let waits = null; // calls off the hand-over that waits for its next sound
  const end = (one) => {
    leaving.delete(one);
    still(one);
    one.pause();
    one.removeAttribute("src");
    one.load();
    idle.push(one);
  };
  const hands = {
    now: null,
    fades: false, // whether this browser lets a page set the loudness
    next(softly, at) {
      const old = hands.now;
      if (!softly || !hands.fades || old.paused || document.hidden) {
        hands.alone();
        return old;
      }
      const silent = Boolean(waits); // it was only on its way itself
      waits?.();
      if (silent) end(old);
      else {
        still(old);
        leaving.add(old);
      }
      const one = idle.pop() ?? make();
      hands.now = one;
      give(one, 0);
      const pass = () => {
        waits();
        ramp(one, 1, at > 0.05 ? OUT / 2 : IN);
        for (const each of leaving) ramp(each, 0, OUT, () => end(each));
      };
      const late = setTimeout(pass, LATEST);
      one.addEventListener("playing", pass);
      waits = () => {
        waits = null;
        clearTimeout(late);
        one.removeEventListener("playing", pass);
      };
      return one;
    },
    alone() {
      waits?.();
      for (const one of leaving) end(one);
      still(hands.now);
      give(hands.now, 1);
    },
    volume(to) {
      loud = to * to;
      for (const one of [hands.now, ...leaving]) give(one, partOf(one));
    },
    uses: (url) => [hands.now, ...leaving].some((one) => one.src === url),
  };
  hands.now = make();
  const probe = new Audio();
  probe.volume = 0.4;
  const apple = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1); // an iPad says it is a Mac
  hands.settled = new Promise((resolve) => setTimeout(() => resolve((hands.fades = Math.abs(probe.volume - 0.4) < 0.01 && !apple)), 60));
  return hands;
}

return { makeHands };
})();

// ---- card.mjs
const in_card = (() => {
const { still } = in_glass;

const MOST = 15; // degrees
const between = (low, value, high) => Math.max(low, Math.min(high, value));

function makeLean(place, not) {
  const [card, shine, shade] = [".leans", ".shine", ".shade"].map((one) => place.querySelector(one));
  const at = { x: 0, y: 0 }; // from -1 to 1, how far it leans to each side
  const speed = { x: 0, y: 0 };
  const goal = { x: 0, y: 0 };
  let held = null; // the finger that is on it
  let running = 0;
  let last = 0;

  function draw() {
    const calm = !at.x && !at.y;
    card.style.transform = calm ? "" : `rotateX(${(-at.y * MOST).toFixed(2)}deg) rotateY(${(at.x * MOST).toFixed(2)}deg)`;
    shine.style.transform = `translate(${(-at.x * 24).toFixed(1)}%, ${(-at.y * 24).toFixed(1)}%)`;
    shine.style.opacity = between(0, Math.hypot(at.x, at.y) * 1.1, 1).toFixed(3);
    shade.style.transform = `translate(${(-at.x * 14).toFixed(1)}px, ${(10 - at.y * 12).toFixed(1)}px)`;
  }
  function run(now) {
    const past = Math.min(0.032, (now - last) / 1000 || 0.016);
    last = now;
    let busy = false;
    for (const axis of ["x", "y"]) {
      speed[axis] += ((goal[axis] - at[axis]) * (held === null ? 110 : 260) - speed[axis] * (held === null ? 13 : 26)) * past;
      at[axis] += speed[axis] * past;
      if (Math.abs(goal[axis] - at[axis]) > 0.002 || Math.abs(speed[axis]) > 0.02) busy = true;
    }
    if (!busy) Object.assign(at, goal);
    draw();
    running = busy ? requestAnimationFrame(run) : 0;
  }
  function to(x, y) {
    if (still.matches) return; // no moves for those who asked for none
    Object.assign(goal, { x, y });
    if (running) return;
    last = performance.now();
    running = requestAnimationFrame(run);
  }
  const follow = (event) => {
    const box = place.getBoundingClientRect(); // of the place, which doesn't lean itself
    to(between(-1, ((event.clientX - box.left) / box.width) * 2 - 1, 1), between(-1, ((event.clientY - box.top) / box.height) * 2 - 1, 1));
  };
  place.onpointerdown = (event) => {
    if (event.button || held !== null || event.target.closest(not)) return;
    held = event.pointerId;
    place.setPointerCapture(held);
    follow(event);
  };
  place.onpointermove = (event) => {
    if (held === null ? event.pointerType === "mouse" : event.pointerId === held) follow(event);
  };
  place.onpointerup = place.onpointercancel = (event) => {
    if (event.pointerId !== held) return;
    held = null;
    if (event.pointerType !== "mouse" || event.type === "pointercancel") to(0, 0);
  };
  place.onpointerleave = () => held === null && to(0, 0);
}

return { makeLean };
})();

// ---- meters.mjs
const in_meters = (() => {
const RATE = 48000;
const TENTH = RATE / 10;
const PEAK = 480; // samples in a peak: 10 ms
const COL = 240; // samples in a column of the waveform: 5 ms

const PIECE = 24000; // samples between two looks at the clock
const WORK = 8; // milliseconds before the page gets its turn, or a phone drops pictures
async function study(left, right, rest = async () => {}) {
  const long = left.length;
  let since = performance.now();
  const breathe = async () => {
    if (performance.now() - since < WORK) return;
    await rest();
    since = performance.now();
  };
  const tenths = new Float64Array(Math.floor(long / TENTH));
  const peaks = [left, right].map(() => new Float32Array(Math.ceil(long / PEAK)));
  for (const [side, sound] of [left, right].entries()) {
    let [x1, x2, y1, y2, z1, z2] = [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < long; i++) {
      const x = sound[i];
      const y = 1.53512485958697 * x - 2.69169618940638 * x1 + 1.19839281085285 * x2 + 1.69065929318241 * y1 - 0.73248077421585 * y2;
      const z = y - 2 * y1 + y2 + 1.99004745483398 * z1 - 0.99007225036621 * z2;
      x2 = x1; x1 = x; y2 = y1; y1 = y; z2 = z1; z1 = z;
      const t = (i / TENTH) | 0;
      if (t < tenths.length) tenths[t] += z * z;
      const p = (i / PEAK) | 0;
      const tall = x < 0 ? -x : x;
      if (tall > peaks[side][p]) peaks[side][p] = tall;
      if (i % PIECE === PIECE - 1) await breathe();
    }
  }
  for (let i = 0; i < tenths.length; i++) tenths[i] /= TENTH;
  const count = Math.ceil(long / COL);
  const wave = { up: new Float32Array(count), down: new Float32Array(count), low: new Float32Array(count), high: new Float32Array(count) };
  const a = 1 - Math.exp((-2 * Math.PI * 180) / RATE);
  const b = 1 - Math.exp((-2 * Math.PI * 3500) / RATE);
  let [l1, l2, h1] = [0, 0, 0];
  for (let c = 0; c < count; c++) {
    let [up, down, low, high, all] = [0, 0, 0, 0, 1e-9];
    for (let i = c * COL; i < Math.min(long, (c + 1) * COL); i++) {
      const x = (left[i] + right[i]) / 2;
      if (x > up) up = x;
      if (x < down) down = x;
      l1 += a * (x - l1); l2 += a * (l1 - l2); h1 += b * (x - h1);
      low += l2 * l2; high += (x - h1) * (x - h1); all += x * x;
    }
    wave.up[c] = up; wave.down[c] = down; wave.low[c] = Math.min(1, low / all); wave.high[c] = Math.min(1, high / all);
    if (c % 100 === 99) await breathe();
  }
  let top = 0;
  for (const side of peaks) for (const one of side) if (one > top) top = one;
  const unit = top / 32767 || 1;
  const times = 1 / unit;
  const kept = [];
  for (const sound of [left, right]) {
    const half = new Int16Array(long);
    for (let from = 0; from < long; from += PIECE) {
      for (let i = from, to = Math.min(long, from + PIECE); i < to; i++) half[i] = sound[i] * times;
      await breathe();
    }
    kept.push(half);
  }
  return { left: kept[0], right: kept[1], unit, long, tenths, peaks, wave, whole: wholeOf(tenths) };
}
const lufs = (power) => (power > 0 ? -0.691 + 10 * Math.log10(power) : -Infinity);
const between = (tenths, from, to) => { let sum = 0; for (let i = from; i < to; i++) sum += tenths[i]; return sum / (to - from); };
function wholeOf(tenths) {
  const pieces = [];
  for (let i = 0; i + 4 <= tenths.length; i++) pieces.push(between(tenths, i, i + 4));
  const mean = (list) => list.reduce((sum, one) => sum + one, 0) / (list.length || 1);
  const heard = pieces.filter((one) => lufs(one) > -70);
  const gate = lufs(mean(heard)) - 10;
  return lufs(mean(heard.filter((one) => lufs(one) > gate)));
}
function loudAt({ tenths }, time) {
  const to = Math.min(tenths.length, Math.floor(time * 10 + 1e-6));
  return to >= 30 ? lufs(between(tenths, to - 30, to)) : null;
}
const db = (tall) => 20 * Math.log10(Math.max(tall, 1e-6));
const FALL = 10 ** (-0.24 / 20); // in the 10 ms between two peaks
function peakAt({ peaks }, side, time) {
  const now = Math.min(peaks[side].length - 1, Math.floor((time * RATE) / PEAK));
  let best = 0;
  let much = 1;
  for (let back = 0; back < 200 && now - back >= 0; back++, much *= FALL) if (peaks[side][now - back] * much > best) best = peaks[side][now - back] * much;
  return db(best);
}
function togetherAt({ left, right, long }, time, count = 4800) {
  const to = Math.min(long, Math.round(time * RATE));
  let [lr, ll, rr] = [0, 0, 0];
  for (let i = Math.max(0, to - count); i < to; i++) { lr += left[i] * right[i]; ll += left[i] * left[i]; rr += right[i] * right[i]; }
  return ll && rr ? lr / Math.sqrt(ll * rr) : 1;
}

const SIZE = 4096;
const HALF = SIZE / 2;
const [re, im] = [new Float32Array(HALF), new Float32Array(HALF)];
const BELL = Float32Array.from({ length: SIZE }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE));
const TURN = [Float64Array.from({ length: HALF }, (_, i) => Math.cos((-2 * Math.PI * i) / SIZE)), Float64Array.from({ length: HALF }, (_, i) => Math.sin((-2 * Math.PI * i) / SIZE))];
function fft() {
  for (let i = 1, j = 0; i < HALF; i++) {
    let bit = HALF >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { const [x, y] = [re[i], im[i]]; re[i] = re[j]; im[i] = im[j]; re[j] = x; im[j] = y; }
  }
  for (let size = 2; size <= HALF; size <<= 1) {
    const jump = SIZE / size;
    for (let k = 0; k < size / 2; k++) {
      const c = TURN[0][k * jump];
      const s = TURN[1][k * jump];
      for (let i = k; i < HALF; i += size) {
        const j = i + size / 2;
        const x = re[j] * c - im[j] * s;
        const y = re[j] * s + im[j] * c;
        re[j] = re[i] - x; im[j] = im[i] - y; re[i] += x; im[i] += y;
      }
    }
  }
}
function powerOf(k) {
  const [a, b, c, d] = [re[k], im[k], re[(HALF - k) % HALF], im[(HALF - k) % HALF]];
  const [er, ei, or, oi] = [(a + c) / 2, (b - d) / 2, (b + d) / 2, (c - a) / 2];
  const x = er + or * TURN[0][k] - oi * TURN[1][k];
  const y = ei + or * TURN[1][k] + oi * TURN[0][k];
  return x * x + y * y;
}
const FROM = 30; // Hz
const TO = 18000;
const POINTS = 120;
const pitchOf = (i) => FROM * (TO / FROM) ** (i / (POINTS - 1));
const FULL = (4 / SIZE) ** 2;
const loud = (power) => 10 * Math.log10(Math.max(power * FULL, 1e-12));
const BINS = Array.from({ length: POINTS }, (_, i) => {
  const middle = (pitchOf(i) * SIZE) / RATE;
  const under = Math.floor(middle);
  const part = middle - under;
  return { under, soft: part * part * (3 - 2 * part), low: Math.ceil((pitchOf(i - 0.5) * SIZE) / RATE), high: Math.floor((pitchOf(i + 0.5) * SIZE) / RATE) };
});
function spectrumAt({ left, right, unit, long }, time, out = new Float32Array(POINTS)) {
  const from = Math.round(time * RATE) - SIZE;
  const at = (i) => { const k = from + i; return k >= 0 && k < long ? ((left[k] + right[k]) / 2) * unit * BELL[i] : 0; };
  for (let i = 0; i < HALF; i++) { re[i] = at(2 * i); im[i] = at(2 * i + 1); }
  fft();
  for (let i = 0; i < POINTS; i++) {
    const { under, soft, low, high } = BINS[i];
    let top = 0;
    for (let k = low; k <= high; k++) top = Math.max(top, powerOf(k));
    out[i] = Math.max(loud(powerOf(under)) * (1 - soft) + loud(powerOf(under + 1)) * soft, loud(top)); // the lows have several points between two of the bins
  }
  return out;
}

/* ---- drawing ---- */
const rgbOf = (hex) => hex.match(/\w\w/g).map((one) => parseInt(one, 16));
const mix = (hex, much) => { const rgb = rgbOf(hex); const top = Math.max(...rgb, 1); return rgb.map((one) => Math.round((one / top) * 255 * (1 - much) + 255 * much)); };
const ink = (rgb, much = 1) => `rgba(${rgb.join(",")},${much})`;
const coloursOf = (ground) => ({ low: mix(ground, 0.14), mid: mix(ground, 0.6), high: [255, 255, 255], hot: [255, 98, 66] });
const SECONDS = 3; // of the waveform
const now = new Float32Array(POINTS);
const LIFT = Array.from({ length: POINTS }, (_, i) => 4.5 * Math.log2(pitchOf(i) / 1000));

function placesOf(wide, tall, gap) {
  if (tall > wide * 0.5) {
    const [w, h] = [(wide - gap) / 2, (tall - gap) / 2];
    return { wave: [0, 0, w, h], spectrum: [w + gap, 0, w, h], stereo: [0, h + gap, w, h], loud: [w + gap, h + gap, w, h] };
  }
  const square = Math.min(tall, wide * 0.22);
  const loud = Math.max(tall * 1.25, wide * 0.15);
  const rest = wide - square - loud - gap * 3;
  const first = rest * 0.55;
  return { wave: [0, 0, first, tall], spectrum: [first + gap, 0, rest - first, tall], stereo: [rest + gap * 2, 0, square, tall], loud: [wide - loud, 0, loud, tall] };
}
const barsWide = (tall, dot) => Math.max(5 * dot, Math.min(11 * dot, tall * 0.07)) * 2 + 3 * dot;
const pill = (pen, x, y, w, h, r) => { pen.beginPath(); pen.roundRect(x, y, w, Math.max(h, 0.01), Math.min(r, w / 2, Math.max(h, 0) / 2)); pen.fill(); };
const hair = (pen, x, y, w, h) => { pen.fillStyle = "rgba(255,255,255,.09)"; pen.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h))); };
const word = (pen, text, x, y, dot, align = "left") => { pen.font = `600 ${9.5 * dot}px -apple-system, "Segoe UI", Roboto, sans-serif`; pen.textAlign = align; pen.textBaseline = "alphabetic"; pen.fillStyle = "rgba(255,255,255,.5)"; pen.fillText(text, x, y); };

const SHAPES = 3;
const CHUNK = 16; // columns. An even number, so that pieces meet on a whole pixel
function drawWave(pen, [x, y, w, h], wave, time, colours, memory, dot) {
  hair(pen, x, y + h / 2, w, dot / 2);
  const step = Math.round(3 * dot) / 2; // pixels a column
  const per = (SECONDS * RATE) / COL / (w / step);
  const end = (time * RATE) / COL / per - 1; // the column at the right edge
  const [left, wide, top, tall] = [Math.round(x), Math.round(w), Math.floor(y), Math.ceil(h) + 1];
  const name = [w, h, y - top, dot, colours.low, colours.mid].join();
  let tape = memory.tape;
  if (tape?.name !== name || tape.wave !== wave) {
    const [plate, sight] = [tape?.plate, tape?.sight].map((one) => one ?? document.createElement("canvas"));
    plate.width = wide * 3;
    sight.width = wide;
    plate.height = sight.height = tall * SHAPES;
    const show = sight.getContext("2d");
    const fade = show.createLinearGradient(0, 0, wide, 0);
    for (const [at, much] of [[0, 0], [0.22, 0.75], [1, 1]]) fade.addColorStop(at, `rgba(0,0,0,${much})`);
    tape = memory.tape = { name, wave, plate, sight, pen: plate.getContext("2d"), show, fade, from: 0, to: 0 };
  }
  const first = Math.floor((end - w / step) / CHUNK) * CHUNK - CHUNK;
  const last = Math.ceil(end) + 1;
  const room = Math.floor((wide * 3) / step);
  if (first < tape.from || first > tape.to || tape.to === tape.from) { // a jump: from the start
    tape.pen.clearRect(0, 0, tape.plate.width, tape.plate.height);
    tape.from = tape.to = first;
  } else if (last + CHUNK - tape.from > room) { // the end of the tape: what still shows goes to its start
    const gone = (first - tape.from) * step;
    tape.pen.globalCompositeOperation = "copy";
    tape.pen.drawImage(tape.plate, -gone, 0);
    tape.pen.globalCompositeOperation = "source-over";
    tape.from = first;
  }
  for (; tape.to < last; tape.to += CHUNK) paintTape(tape, wave, per, step, tall, y - top + h / 2, h / 2 - dot, colours, dot);
  tape.show.globalCompositeOperation = "copy";
  tape.show.drawImage(tape.plate, wide - Math.round((end - tape.from) * step), 0);
  tape.show.globalCompositeOperation = "destination-in";
  tape.show.fillStyle = tape.fade;
  tape.show.fillRect(0, 0, wide, tall * SHAPES);
  for (let shape = 0; shape < SHAPES; shape++) {
    pen.globalAlpha = shape === 2 ? 0.95 : 1;
    pen.drawImage(tape.sight, 0, shape * tall, wide, tall, left, top, wide, tall);
  }
  pen.globalAlpha = 1;
}
function paintTape({ pen, from, to }, { up, down, low, high }, per, step, tall, middle, half, colours, dot) {
  const many = Math.max(1, Math.round(per));
  const some = [];
  for (let c = 0; c <= CHUNK; c++) {
    const start = Math.floor((to + c) * per);
    let [u, d, l, t] = [0, 0, 0, 0];
    for (let k = Math.max(0, start); k < Math.min(up.length, start + many); k++) { u = Math.max(u, up[k]); d = Math.min(d, down[k]); l += low[k]; t += high[k]; }
    some.push([(to + c - from) * step, u, d, Math.sqrt(Math.max(0, 1 - l / many)) * 0.86, Math.sqrt(Math.min(1, t / many)) * 0.8]);
  }
  for (const [shape, colour] of [colours.low, colours.mid, colours.high].entries()) {
    const much = (one) => (shape ? one[2 + shape] : 1);
    const line = shape * tall + middle;
    pen.fillStyle = ink(colour);
    pen.beginPath();
    pen.moveTo(some[0][0], line);
    for (const one of some) pen.lineTo(one[0], line - Math.max(dot * 0.4, one[1] * much(one) * half));
    pen.lineTo(some[CHUNK][0], line);
    for (let i = CHUNK; i >= 0; i--) pen.lineTo(some[i][0], line - Math.min(-dot * 0.4, some[i][2] * much(some[i]) * half));
    pen.closePath();
    pen.fill();
  }
}

function drawSpectrum(pen, [x, y, w, h], one, time, colours, memory, past, dot) {
  const large = h > 120 * dot;
  const floor = large ? h - 15 * dot : h;
  for (const [pitch, name] of [[100, "100"], [1000, "1k"], [10000, "10k"]]) {
    const at = x + (Math.log(pitch / FROM) / Math.log(TO / FROM)) * w;
    hair(pen, at, y, dot / 2, floor);
    if (large) word(pen, name, at, y + h - 2 * dot, dot, "center");
  }
  spectrumAt(one, time, now);
  const curve = (memory.spectrum ??= new Float32Array(POINTS).fill(-120));
  const most = (memory.most ??= new Float32Array(POINTS).fill(-120));
  const since = (memory.since ??= new Float32Array(POINTS));
  const heights = [];
  for (let i = 0; i < POINTS; i++) {
    const level = (now[Math.max(0, i - 1)] + now[i] * 2 + now[Math.min(POINTS - 1, i + 1)]) / 4;
    curve[i] = past === null ? level : level > curve[i] ? curve[i] + (level - curve[i]) * Math.min(1, past * 38) : Math.max(level, curve[i] - past * 46);
    if (past === null || curve[i] >= most[i]) { most[i] = curve[i]; since[i] = 0; } else if ((since[i] += past) > 0.7) most[i] = Math.max(curve[i], most[i] - past * 20);
    heights.push([curve[i] + LIFT[i], most[i] + LIFT[i]]);
  }
  const place = (level, i) => [x + (i / (POINTS - 1)) * w, y + floor - Math.max(0, Math.min(1, (level + 66) / 62)) * (floor - dot)];
  const trace = (which) => {
    const at = heights.map((pair, i) => place(pair[which], i));
    pen.beginPath();
    pen.moveTo(...at[0]);
    for (let i = 1; i < POINTS - 1; i++) pen.quadraticCurveTo(...at[i], (at[i][0] + at[i + 1][0]) / 2, (at[i][1] + at[i + 1][1]) / 2);
    pen.lineTo(...at[POINTS - 1]);
  };
  pen.lineJoin = pen.lineCap = "round";
  trace(1);
  pen.strokeStyle = "rgba(255,255,255,.34)";
  pen.lineWidth = dot;
  pen.stroke();
  trace(0);
  pen.strokeStyle = ink(mix3(colours.mid, 0.55));
  pen.lineWidth = 1.6 * dot;
  pen.stroke();
  pen.lineTo(x + w, y + floor);
  pen.lineTo(x, y + floor);
  pen.closePath();
  const deep = pen.createLinearGradient(0, y, 0, y + floor);
  deep.addColorStop(0, ink(colours.mid, 0.85));
  deep.addColorStop(0.45, ink(colours.low, 0.6));
  deep.addColorStop(1, ink(colours.low, 0.06));
  pen.fillStyle = deep;
  pen.fill();
}
const mix3 = (rgb, much) => rgb.map((one) => Math.round(one * (1 - much) + 255 * much));

function drawStereo(pen, [x, y, w, h], one, time, colours, memory, past, dot) {
  const large = h > 120 * dot;
  const side = Math.min(w, h - 11 * dot);
  const [cx, cy, reach] = [x + w / 2, y + side / 2, side / 2 - dot];
  pen.lineWidth = dot;
  pen.lineJoin = "round";
  pen.strokeStyle = "rgba(255,255,255,.2)";
  pen.fillStyle = "rgba(255,255,255,.035)";
  pen.beginPath();
  pen.moveTo(cx, cy - reach); pen.lineTo(cx + reach, cy); pen.lineTo(cx, cy + reach); pen.lineTo(cx - reach, cy); pen.closePath();
  pen.fill();
  pen.stroke();
  pen.strokeStyle = "rgba(255,255,255,.09)";
  pen.beginPath();
  pen.moveTo(cx - reach, cy); pen.lineTo(cx + reach, cy); pen.moveTo(cx, cy - reach); pen.lineTo(cx, cy + reach);
  pen.stroke();
  if (large) { word(pen, "L", cx - reach * 0.62, cy - reach * 0.56, dot, "center"); word(pen, "R", cx + reach * 0.62, cy - reach * 0.56, dot, "center"); }
  const to = Math.min(one.long, Math.round(time * RATE));
  pen.globalCompositeOperation = "lighter";
  pen.lineWidth = (large ? 1.1 : 0.8) * dot;
  pen.lineJoin = "bevel"; // at this width nobody sees a corner, and round ones take most of the time
  const half = (reach * one.unit) / 2;
  for (const [from, until, colour, much] of [[2880, 1920, colours.low, 0.2], [1920, 960, colours.low, 0.36], [960, 0, colours.mid, 0.5]]) {
    pen.strokeStyle = ink(colour, much);
    pen.beginPath();
    let [px, py] = [NaN, NaN];
    for (let i = Math.max(0, to - from); i < to - until; i += 2) {
      const x2 = cx + (one.right[i] - one.left[i]) * half;
      const y2 = cy - (one.left[i] + one.right[i]) * half;
      if (Math.abs(x2 - px) + Math.abs(y2 - py) < 0.5 * dot) continue; // too near to see
      if (px === px) pen.lineTo(x2, y2); else pen.moveTo(x2, y2);
      px = x2; py = y2;
    }
    pen.stroke();
  }
  pen.globalCompositeOperation = "source-over";
  const line = y + h - 2.5 * dot;
  pen.fillStyle = "rgba(255,255,255,.16)";
  pill(pen, cx - reach, line - dot, reach * 2, 2 * dot, dot);
  const same = togetherAt(one, time);
  memory.same = past === null ? same : memory.same + (same - memory.same) * Math.min(1, past * 14);
  pen.fillStyle = ink(memory.same < 0 ? colours.hot : colours.high);
  pill(pen, cx + memory.same * (reach - 3.5 * dot) - 3.5 * dot, line - 2.5 * dot, 7 * dot, 5 * dot, 2.5 * dot);
}

function drawPeaks(pen, [x, y, , h], one, time, colours, memory, past, dot) {
  const bar = (barsWide(h, dot) - 3 * dot) / 2;
  const most = (memory.peaks ??= [-120, -120]);
  const since = (memory.held ??= [0, 0]);
  const share = (level) => Math.max(0, Math.min(1, (level + 48) / 48));
  for (const side of [0, 1]) {
    const level = peakAt(one, side, time);
    if (past === null || level >= most[side]) { most[side] = level; since[side] = 0; } else if ((since[side] += past) > 1) most[side] = Math.max(level, most[side] - past * 18);
    const left = x + side * (bar + 3 * dot);
    pen.fillStyle = "rgba(255,255,255,.1)";
    pill(pen, left, y, bar, h, 3 * dot);
    const full = pen.createLinearGradient(0, y + h, 0, y);
    full.addColorStop(0, ink(colours.low, 0.75));
    full.addColorStop(0.7, ink(colours.mid));
    full.addColorStop(47 / 48, ink(colours.high));
    full.addColorStop(47 / 48 + 0.001, ink(colours.hot));
    full.addColorStop(1, ink(colours.hot));
    pen.fillStyle = full;
    pill(pen, left, y + h * (1 - share(level)), bar, h * share(level), 3 * dot);
    pen.fillStyle = ink(most[side] > -1 ? colours.hot : colours.high, 0.9);
    pill(pen, left, Math.min(y + h - 2 * dot, y + h * (1 - share(most[side]))), bar, 1.6 * dot, dot);
  }
}

function drawMeters(pen, wide, tall, one, time, colours, memory, fresh = false, dot = 1) {
  pen.clearRect(0, 0, wide, tall);
  const gap = 14 * dot;
  const places = placesOf(wide, tall, gap);
  if (tall > wide * 0.5) { hair(pen, wide / 2, 0, dot / 2, tall); hair(pen, 0, tall / 2, wide, dot / 2); }
  else for (const name of ["spectrum", "stereo", "loud"]) hair(pen, places[name][0] - gap / 2, tall * 0.08, dot / 2, tall * 0.84);
  if (!one) return places;
  const past = fresh || memory.time === undefined || time < memory.time ? null : Math.min(0.1, time - memory.time); // seconds
  memory.time = time;
  drawWave(pen, places.wave, one.wave, time, colours, memory, dot);
  drawSpectrum(pen, places.spectrum, one, time, colours, memory, past, dot);
  drawStereo(pen, places.stereo, one, time, colours, memory, past, dot);
  drawPeaks(pen, places.loud, one, time, colours, memory, past, dot);
  return places;
}

return { RATE, study, loudAt, peakAt, togetherAt, FROM, TO, POINTS, pitchOf, spectrumAt, coloursOf, placesOf, barsWide, drawMeters };
})();

// ---- hear.mjs
const in_hear = (() => {
const BARS = 110;
async function measure(left, right, rate, rest = async () => {}) {
  const long = left.length;
  const a = 1 - Math.exp((-2 * Math.PI * 130) / rate);
  const b = 1 - Math.exp((-2 * Math.PI * 5000) / rate);
  let [l1, l2, h1, h2] = [0, 0, 0, 0];
  const tall = [];
  for (let bar = 0; bar < BARS; bar++) {
    const [from, to] = [Math.floor((bar * long) / BARS), Math.floor(((bar + 1) * long) / BARS)];
    let [low, mid, high] = [0, 0, 0];
    for (let i = from; i < to; i++) {
      const x = (left[i] + right[i]) / 2;
      l1 += a * (x - l1);
      l2 += a * (l1 - l2);
      h1 += b * (x - h1);
      h2 += b * (h1 - h2);
      const top = x - h1;
      const middle = h2 - l1;
      low += l2 * l2;
      mid += middle * middle;
      high += top * top;
    }
    const count = Math.max(1, to - from);
    tall.push(Math.sqrt(low / count) + Math.sqrt(mid / count) + Math.sqrt(high / count) * 1.5);
    if (bar % 10 === 9) await rest();
  }
  const most = Math.max(...tall) || 1;
  return { long: long / rate, wave: tall.map((one) => Math.round((one / most) ** 1.5 * 35).toString(36)).join("") };
}
async function waveFile(flac) {
  const head = new DataView(await flac.slice(0, 22).arrayBuffer());
  if (head.getUint32(0) !== 0x664c6143) throw new Error("not a FLAC"); // "fLaC"
  const rate = head.getUint32(18) >>> 12;
  const both = await new (window.OfflineAudioContext ?? window.webkitOfflineAudioContext)(2, 1, rate).decodeAudioData(await flac.arrayBuffer());
  const sides = [both.getChannelData(0), both.getChannelData(both.numberOfChannels > 1 ? 1 : 0)];
  const bytes = both.length * 6;
  const top = new DataView(new ArrayBuffer(44));
  for (const [at, word] of [[0, "RIFF"], [8, "WAVEfmt "], [36, "data"]]) for (let i = 0; i < word.length; i++) top.setUint8(at + i, word.charCodeAt(i));
  for (const [at, value] of [[4, 36 + bytes], [16, 16], [24, rate], [28, rate * 6], [40, bytes]]) top.setUint32(at, value, true);
  for (const [at, value] of [[20, 1], [22, 2], [32, 6], [34, 24]]) top.setUint16(at, value, true);
  const body = new Uint8Array(bytes);
  for (let i = 0, at = 0; i < both.length; i++) for (const side of sides) {
    const value = Math.max(-8388608, Math.min(8388607, Math.round(side[i] * 8388608)));
    body[at++] = value;
    body[at++] = value >> 8;
    body[at++] = value >> 16;
  }
  return new Blob([top, body], { type: "audio/wav" });
}

return { measure, waveFile };
})();

// ---- tunes.mjs
const in_tunes = (() => {
const { coverName, dayName, downloadUrl, escapeHtml, sizeText, stillUrl, videoUrl } = in_clips;
const { askFiles, choices, scrubber, icon, clockText, still } = in_glass;
const { COMMENT, changeNotes, commentAt, secondsOf, tidyNotes } = in_notes;
const { everybody, marksHtml, some } = in_visitors;
const { GROUPS, LARGE, besideIn, factsOf, groupName, groupsFor, inGroup, isLossless, isSound, joinTunes, keyName, leadOf, readName, readTune, soundType, tuneName, tuneText, tuneUrl } = in_beats;
const { makeLean } = in_card;
const { FADE, makeWash, makePicture, showText, crossWave, crossInside, crossPlate, slideRows } = in_fade;
const { makeHands } = in_hand;
const { COLOURS, drawCover, inkOfKey, inksOf, movesAs } = in_sleeve;
const { RATE, barsWide, coloursOf, drawMeters, loudAt, placesOf, study } = in_meters;
const { measure, waveFile } = in_hear;

const $ = (id) => document.getElementById(id);
const MORE = {
  prev: '<path class="f" d="M20 5.2v13.6a.8.8 0 01-1.2.7L9 12.7a.8.8 0 010-1.4l9.8-6.8a.8.8 0 011.2.7z"/><path d="M5 5v14"/>',
  loop: '<path d="M17 2.5l3.5 3.5L17 9.5M20 6H8a4.5 4.5 0 00-4.5 4.5v1M7 21.5L3.5 18 7 14.5M4 18h12a4.5 4.5 0 004.5-4.5v-1"/>',
  next: '<path class="f" d="M4 5.2v13.6a.8.8 0 001.2.7L15 12.7a.8.8 0 000-1.4L5.2 4.5A.8.8 0 004 5.2z"/><path d="M19 5v14"/>',
  project: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle class="f" cx="15" cy="6" r="2.2"/><circle class="f" cx="9" cy="12" r="2.2"/><circle class="f" cx="17" cy="18" r="2.2"/>',
};
const draw = (name) => (MORE[name] ? `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${MORE[name]}</svg>` : icon(name));
const put = (button, name, label) => {
  if (button.dataset.icon !== name) button.innerHTML = draw(name);
  button.dataset.icon = name;
  if (label && button.ariaLabel !== label) button.ariaLabel = button.title = label;
};
const breathe = () => new Promise((resolve) => setTimeout(resolve));
const round = (id, label, more = "") => `<button type="button" class="round glass press" id="${id}" aria-label="${label}" title="${label}"${more}></button>`;
const BODY = `<div id="mini" class="glass" role="group" aria-label="Playing now" hidden>
<button type="button" id="tothe"><span class="mug"><img alt="" referrerpolicy="no-referrer"></span><span class="says2"><strong></strong><span class="under"></span></span></button>
<button type="button" class="round press" id="mplay" aria-label="Pause"></button><button type="button" class="round press" id="mnext" aria-label="Next beat"></button>
<i class="line" aria-hidden="true"><i></i></i></div>
<section id="tune" class="player tunes" aria-label="Beat" hidden><div class="glows" aria-hidden="true"></div>
<div class="bar rise">${round("tback", "Back to tunes")}${round("tshare", "Share")}</div>
<div class="tune"><div class="art" id="art"><div class="leans"><i class="shade" aria-hidden="true"></i><div class="sleeve" id="sleeve"><img alt="" draggable="false" referrerpolicy="no-referrer"><span class="bare" aria-hidden="true"></span><i class="shine" aria-hidden="true"></i></div><button type="button" class="round press" id="look" aria-label="Change the cover" title="Change the cover"></button></div></div>
<button type="button" class="meters" id="meters" aria-label="Meters: waveform, spectrum, stereo and loudness. Press to make them larger" aria-pressed="false"><canvas aria-hidden="true"></canvas><span class="loudness" aria-hidden="true"><b>–</b><i>LUFS</i><small></small></span><span class="offer" hidden></span></button>
<div class="foot rise"><div class="info"><div class="named"><h2 id="ttitle"></h2><button type="button" class="press" id="tedit" aria-label="Edit this beat"></button></div><p class="facts" id="tfacts"></p><div class="since"><p class="when" id="twhen"></p><button type="button" id="ttalks" hidden></button></div></div>
<div class="controls"><div class="clock"><span class="best" id="tbest" hidden>Lossless</span><span id="tnow">0:00</span><span id="tlength"></span></div><div class="wave" id="twave" role="slider" tabindex="0" aria-label="Position in the beat" aria-valuemin="0"></div>
<div class="time">${round("ttalk", "Comment")}<p id="tsaid" hidden></p>
<form id="twrite" hidden><input type="text" class="fax" name="fax" tabindex="-1" autocomplete="off" aria-hidden="true"><button type="button" class="press" id="tunsaid" aria-label="Don't comment"></button><input type="text" id="tsaying" aria-label="Comment" maxlength="${COMMENT}" autocomplete="off" enterkeyhint="send"><button type="submit" class="press" id="tland" aria-label="Put it on the bar"></button></form></div>
<div class="keys">${round("tprev", "Previous beat")}<button type="button" class="round big glass press" id="tplay" aria-label="Play"></button>${round("tnext", "Next beat")}</div>
<div class="more"><div id="takes"></div><span class="two"><a class="round glass press" id="tflp" aria-label="Download the FL Studio project" title="Download the FL Studio project" hidden></a><span class="vol" id="vol" hidden>${round("tvol", "Volume", ' aria-expanded="false" aria-controls="tslide"')}<span class="slide glass" id="tslide" hidden><input type="range" id="tloud" min="0" max="100" aria-label="Volume"></span></span>${round("tloop", "Repeat this beat", ' aria-pressed="false"')}<a class="round glass press" id="tsave" aria-label="Download" title="Download"></a></span></div>
</div></div></div></section>`;
const barsPath = (heights = Array(110).fill(0.12)) => `<svg viewBox="0 0 220 100" preserveAspectRatio="none" aria-hidden="true"><path fill="#fff" d="${heights.map((one, i) => { const tall = 10 + one * 90; return `M${(i * 2 + 0.35).toFixed(2)} ${(50 - tall / 2).toFixed(1)}h1.3v${tall.toFixed(1)}h-1.3z`; }).join("")}"/></svg>`;
const SOUNDS = "audio/*,.wav,.mp3,.flac,.m4a,.ogg,.aif,.aiff";
const typed = (file) => (file.type ? file : new File([file], file.name, { type: soundType(file), lastModified: file.lastModified }));

function makeTunes(page) {
  const { cfg, owner, visitors, sheets, openSheet, closeSheet, toast, move } = page;
  const root = document.documentElement;
  $("sheet").insertAdjacentHTML("beforebegin", BODY);
  const player = $("tune");
  const sleeve = $("sleeve");
  const PHONE = matchMedia("(pointer: coarse)").matches;
  const all = () => page.beats();
  const beatOf = (id) => all().find((beat) => beat.id === id);
  const chosen = new Map(); // id of a beat: the id of the version that was picked, when it isn't the newest
  const takeOf = (beat) => beat.takes.find(({ id }) => id === chosen.get(beat.id)) ?? beat.takes.at(-1);
  const newest = (beat) => beat.takes.at(-1);
  let current = null; // the open beat
  let playing = null; // the beat in the sound element: it plays on when its page is closed

  /* ---- covers and colours ---- */
  const fresh = new Map(); // id of a beat: a picture that was chosen here just now. Google needs a while to have it ready
  const pictureOf = (beat, size = 800) => (beat.plain ? "" : beat.picture ?? fresh.get(beat.id) ?? (beat.cover ? stillUrl(beat.cover, size) || videoUrl(cfg, beat.cover.id) : ""));
  const freshMoves = new Map(); // id of a beat: the address of one that was chosen here just now, "" when the new cover doesn't move
  const movingOf = (beat) => (beat.plain || still.matches || page.thrifty() ? "" : beat.moving ?? (beat.picture ? "" : freshMoves.get(beat.id) ?? (beat.moves ? videoUrl(cfg, beat.moves.id) : "")));
  const inkOf = (beat) => (beat.ink >= 0 ? beat.ink : inkOfKey(beat.key, beat.title));
  const drawn = new Map(); // plain covers, each drawn once
  function plainOf(beat, size) {
    const line = [beat.bpm || "", keyName(beat.key).replace("♯", " sharp").replace("♭", " flat")].filter(Boolean).join("  ");
    const name = [size, beat.title, line, inkOf(beat)].join("|");
    if (!drawn.has(name)) {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = size;
      drawCover(canvas.getContext("2d"), size, { title: beat.title, ink: inkOf(beat), line });
      if (drawn.size > 200) drawn.clear(); // every letter of a title that is being typed makes one
      drawn.set(name, canvas.toDataURL("image/png"));
    }
    return drawn.get(name);
  }
  const largeOf = (beat) => movingOf(beat) || coverOf(beat);
  const coverOf = (beat) => pictureOf(beat) || plainOf(beat, 640);
  const smallOf = (beat) => pictureOf(beat, 216) || plainOf(beat, 216);
  const averages = new Map();
  const nameOf = (beat) => (beat.picture || fresh.has(beat.id) || !beat.cover ? pictureOf(beat) : beat.cover.id);
  const plainColour = (beat) => inksOf(inkOf(beat))[0].match(/\w\w/g).map((one) => parseInt(one, 16));
  function colourOf(beat) {
    if (!pictureOf(beat)) return plainColour(beat);
    const name = nameOf(beat);
    if (!averages.has(name)) {
      const [which, colour] = (page.kept(`look ${beat.id}`) ?? "").split("|");
      if (which === name && /^\d+,\d+,\d+$/.test(colour)) averages.set(name, colour.split(",").map(Number));
    }
    return averages.get(name) ?? plainColour(beat);
  }
  async function average(beat) {
    const picture = pictureOf(beat);
    const name = nameOf(beat);
    if (!picture || (colourOf(beat), averages.has(name))) return;
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.referrerPolicy = "no-referrer";
    await new Promise((resolve) => {
      image.onload = image.onerror = resolve;
      setTimeout(resolve, 8000);
      image.src = name === beat.cover?.id ? stillUrl(beat.cover, 32) || picture : picture;
    });
    if (!image.naturalWidth) return;
    try {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 1;
      const pen = canvas.getContext("2d");
      pen.imageSmoothingQuality = "high";
      pen.drawImage(image, 0, 0, 1, 1);
      averages.set(name, [...pen.getImageData(0, 0, 1, 1).data].slice(0, 3));
      if (name === beat.cover?.id) page.keep(`look ${beat.id}`, `${name}|${averages.get(name).join(",")}`);
    } catch { /* the colour of its plain cover will do */ }
  }
  const groundOf = (rgb) => `rgb(${rgb.map((one) => Math.round(Math.max(8, 44 * (one / Math.max(...rgb, 1)) ** 1.6))).join(" ")})`;
  const strongOf = (rgb) => `#${rgb.map((one) => Math.round((one / Math.max(...rgb, 1)) * 190).toString(16).padStart(2, "0")).join("")}`; // the same, at full strength
  function tint() {
    const beat = current ?? playing ?? all()[0];
    page.ground(beat && groundOf(colourOf(beat)));
    if (beat && pictureOf(beat) && !averages.has(nameOf(beat))) average(beat).then(() => {
      if (!averages.has(nameOf(beat)) || beat !== (current ?? playing ?? all()[0]) || !page.shown()) return;
      page.ground(groundOf(colourOf(beat)));
      if (beat === current) ink();
    });
  }
  const wash = makeWash(player.querySelector(".glows"));
  function ink(atOnce = false) {
    const colour = colourOf(current);
    player.style.setProperty("--ink", strongOf(colour));
    wash(groundOf(colour), strongOf(colour), atOnce);
  }

  /* ---- the list ---- */
  const heights = (take) => (take.wave ? [...take.wave].map((sign) => parseInt(sign, 36) / 35) : undefined);
  const safe = escapeHtml;
  const saysAll = (beat) => [groupName(beat), factsOf(beat)].filter(Boolean).join(", ");
  const rowHtml = (beat, soon, named) => `<div class="file tunerow" data-beat="${beat.id}"><button type="button" class="open" data-hear="${beat.id}"><span class="kind"><img${soon ? ` src="${safe(smallOf(beat))}"` : ""} alt="" loading="lazy" referrerpolicy="no-referrer"><span class="dance" aria-hidden="true"><i></i><i></i><i></i></span></span><span class="name"><strong>${safe(beat.title)}</strong><span class="under">${named && beat.group ? `<span>${groupName(beat)}</span>` : ""}${factsOf(beat) ? `<span class="last">${factsOf(beat)}</span>` : ""}</span>${isLossless(newest(beat)) ? '<span class="best">Lossless</span>' : ""}</span></button><span class="long">${newest(beat).long ? clockText(newest(beat).long) : ""}</span><div class="rowwave">${barsPath(heights(newest(beat)))}</div><a class="round into" href="?tune=${beat.id}" data-tune="${beat.id}" aria-label="Open ${safe(beat.title)}">${icon("back")}</a></div>`;
  const SOON = 12;
  const rowsHtml = (some, named = true) => `<div class="files playlist">${some.map((beat, i) => rowHtml(beat, i < SOON, named)).join("")}</div>`;
  let painting = 0;
  async function paintRest() {
    const mine = ++painting;
    for (let one, since = performance.now(); (one = document.querySelector(".tunerow img:not([src])")); ) {
      const beat = beatOf(one.closest("[data-beat]").dataset.beat);
      if (beat) one.src = smallOf(beat);
      else one.src = "data:,";
      if (performance.now() - since < 6) continue;
      await breathe();
      if (mine !== painting) return;
      since = performance.now();
    }
  }
  let group = ""; // the one that is looked at, or "" for all beats. It stays while beats are opened and closed
  let queue = ""; // the one the playing beat was started from: previous and next stay in it, whatever is looked at meanwhile
  function list(view) {
    const some = all();
    const groups = groupsFor(some, owner.known());
    if (!groups.includes(group)) group = "";
    view.innerHTML = `<div id="going"></div>${groups.length ? '<div id="groups"></div>' : ""}<div id="beats"></div>`;
    if (groups.length) {
      const items = [["", "All"], ...groups.map((one) => [one, GROUPS[one]])].map(([value, name]) => {
        const many = inGroup(some, value).length;
        return { value, label: `${name}, ${many} ${many === 1 ? "beat" : "beats"}`, html: many ? name : `<i>${name}</i>` };
      });
      choices($("groups"), items, group, (one) => {
        if (one === group) return;
        group = one;
        listBeats();
        move($("beats").firstChild, [{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], 240, "ease-out");
      }, true);
    }
    drawGoing();
    listBeats();
    tint();
    lookAtShelves();
  }
  function listBeats() {
    const some = inGroup(all(), group);
    const [head, text] = group ? [`Nothing in ${GROUPS[group]} yet`, "Open a beat, press the pencil beside its title, and choose it there."]
      : ["No beats yet", owner.known() ? "Press + and choose a sound you exported from FL Studio." : "They show up here once they're shared."];
    $("beats").innerHTML = some.length ? rowsHtml(some, !group) : `<div class="notice"><h2>${head}</h2><p>${text}</p></div>`;
    marks(true);
    paintRest();
  }
  function found(place, some) {
    place.innerHTML = rowsHtml(some);
    marks(true);
    paintRest();
  }
  let lit = null; // the beat whose row is marked as the one that plays
  function marks(atOnce = false) {
    const rows = [...document.querySelectorAll(".tunerow")];
    if (atOnce || current || lit === playing?.id) light();
    else slideRows(rows, light); // on a phone the row that plays is taller
    lit = playing?.id;
  }
  function light() {
    for (const button of document.querySelectorAll("[data-hear]")) {
      const goes = playing?.id === button.dataset.hear && !sound.paused;
      button.ariaLabel = `${goes ? "Pause" : "Play"} ${beatOf(button.dataset.hear)?.title ?? "this beat"}`;
      const row = button.closest("[data-beat]");
      row.classList.toggle("on", playing?.id === button.dataset.hear);
      row.classList.toggle("goes", goes);
    }
    liveRow();
  }
  let rowLine = null; // { id, take, place, line, held }
  function liveRow() {
    if (current) return; // the list is out of sight
    const place = playing && document.querySelector(`.tunerow[data-beat="${playing.id}"] .rowwave`);
    const mine = rowLine;
    if (place && mine?.place === place && mine.take === takeOf(playing).id) return void mine.bar.classList.toggle("run", !sound.paused);
    const old = mine?.place.isConnected && beatOf(mine.id);
    if (old) crossInside(mine.place, barsPath(heights(newest(old))));
    rowLine = null;
    if (!place) return;
    const bar = crossInside(place, `<div class="wave" role="slider" tabindex="0" aria-label="Position in ${safe(playing.title)}" aria-valuemin="0" aria-valuemax="${Math.round(long())}"></div>`);
    const one = (rowLine = { id: playing.id, take: takeOf(playing).id, place, bar, held: false });
    one.line = scrubber(one.bar, (part, step) => {
      if (step === "start") one.line.leap();
      one.held = step !== "end";
      if (part === null) return tick();
      one.line.tell(clockText(part * long()));
      one.line.draw(part);
      if (step === "end") seek(part * long());
    });
    one.line.bars(heights(takeOf(playing)));
    one.bar.classList.toggle("run", !sound.paused);
    tick();
  }
  let tapped = false; // a beat that is opened with a tap starts. One that came with a link waits for the first press
  let first = null; // the last press on a row: { id, at, x, y }
  let twice = ""; // the id of the beat whose row is being pressed for the second time
  $("view").addEventListener("pointerdown", (event) => {
    twice = first && !event.button && event.timeStamp - first.at < 400 && Math.hypot(event.clientX - first.x, event.clientY - first.y) < 32 ? first.id : "";
    first = null;
    if (twice && event.target.closest(".rowwave")) event.stopPropagation();
  }, true);
  $("view").addEventListener("click", (event) => {
    if (twice && event.detail) {
      event.preventDefault();
      if (playing?.id === twice && sound.paused && !lost) start();
      return openTapped(twice);
    }
    const button = event.target.closest("[data-hear]");
    if (button) return hearHere(beatOf(button.dataset.hear), event);
    const card = event.target.closest("a[data-tune]");
    const row = !card && !event.target.closest(".wave") && event.target.closest(".tunerow");
    if (row) return hearHere(beatOf(row.dataset.beat), event);
    if (!card || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    queue = lineOf(card);
    openTapped(card.dataset.tune);
  });
  const lineOf = (place) => (place.closest("#beats") ? group : "");
  function hearHere(beat, { target, detail, timeStamp: at, clientX: x, clientY: y }) {
    if (detail) first = { id: beat.id, at, x, y }; // the keyboard's presses don't count
    if (playing !== beat || sound.paused) queue = lineOf(target);
    hear(beat);
  }
  let fromList = false; // then the way back is the browser's own
  function openTapped(id) {
    tapped = fromList = true;
    page.go(`?tune=${id}`);
  }

  /* ---- the sound: it belongs to the whole page, so it never stops for a new screen ----
     It comes from Drive as it plays. The meters need all of it, so for an open beat it is also fetched whole, once: what
     has come stays in this browser as clips do (player.mjs lets go of it), and from then on nothing comes from Drive. */
  const hands = makeHands({ loadedmetadata: arrived, error: missing, play: () => state(), pause: () => state(), timeupdate: () => tick(), ended: () => over(), seeked: () => landedAt() });
  let sound = hands.now; // the element that plays, or will
  const HELD = (PHONE ? 120 : 500) * 1024 * 1024; // this many bytes of sound stay at hand
  const here = new Map(); // id of a version: { blob, url }, the last few
  const coming = new Map(); // the same, while it is on its way
  const spent = new Set(); // addresses of copies that gave way to others. Their bytes stay as long as the page if nobody lets go of them
  const letGoOf = (id) => here.has(id) && spent.add(here.get(id).url);
  function hold(id, blob, type = all().flatMap((beat) => beat.takes).find((take) => take.id === id)?.mimeType || blob.type) {
    if (blob.type !== type) blob = new Blob([blob], { type });
    letGoOf(id);
    here.set(id, { blob, url: URL.createObjectURL(blob) });
    let heavy = [...here.values()].reduce((sum, one) => sum + one.blob.size, 0);
    for (const [old, { url, blob: { size } }] of here) {
      if (here.size <= 6 && heavy <= HELD) break;
      if (old === id || hands.uses(url)) continue;
      heavy -= size;
      URL.revokeObjectURL(url);
      here.delete(old);
      lookAtShelves();
    }
    return blob;
  }
  const SILENCE = 15000;
  async function pull(url, init = {}, take = (answer) => answer.blob()) {
    const stop = new AbortController();
    let late;
    const again = () => {
      clearTimeout(late);
      late = setTimeout(() => stop.abort(new Error("Drive went silent")), SILENCE);
    };
    again();
    try {
      const answer = await fetch(url, { ...init, signal: stop.signal });
      if (!answer.ok) return { status: answer.status };
      const heard = new TransformStream({ transform: (chunk, on) => (again(), on.enqueue(chunk)) });
      return { ok: true, status: answer.status, blob: await take(new Response(answer.body.pipeThrough(heard))) };
    } finally {
      clearTimeout(late);
    }
  }
  async function fetchWhole({ id, size, mimeType: type }) {
    const old = await page.whole({ id, size, mimeType: type });
    if (old) return old;
    let why;
    let answer = null;
    if (oneWay({ id, size })) {
      const { ok: came } = await pull(page.address({ id, size, mimeType: type }), { priority: "low" }, (answer) => answer.body.pipeTo(new WritableStream())).catch(() => ({}));
      for (let i = 0; came && i < 20; i++) { // the last piece is put away just after it was given
        const there = await page.whole({ id, size, mimeType: type });
        if (there) return there;
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      why = came ? undefined : said.get(id);
    }
    if (why === undefined) answer = await pull(videoUrl(cfg, id), { priority: "low" }).catch(() => null); // what plays right now goes first
    else if (why !== "network" && why !== "silent") answer = { status: 403 }; // the worker was told so, and nobody asks twice
    if (!answer?.ok) { // Google may be holding it back. As the owner there is more room
      const headers = await owner.pass(id).catch(() => ({}));
      if (headers.Authorization) answer = await pull(videoUrl(cfg, id), { headers }).catch(() => null);
    }
    if (!answer?.ok) {
      if (!answer && (await page.blocks(id))) heldAt = Date.now();
      throw new Error(`Drive answered ${answer?.status}`);
    }
    const { blob } = answer;
    const shelf = await globalThis.caches?.open(`clip-drop media ${id} ${size}`).catch(() => null);
    return (await shelf?.put("whole", new Response(blob)).then(() => shelf.match("whole")).then((one) => one.blob()).catch(() => null)) ?? blob;
  }
  const straight = new Set(); // versions that didn't come that way
  const said = new Map(); // id of a version: why the worker didn't get it. Nothing here means that the worker itself failed
  navigator.serviceWorker?.addEventListener("message", ({ data }) => {
    const id = data?.refused?.split(" ")[2];
    if (id) said.set(id, data.why);
  });
  let heldAt = 0;
  const held = (minutes) => Date.now() - heldAt < minutes * 60000;
  const HELD_BACK = "Google is holding downloads back for your network. Try again later";
  const flac = (take) => take.mimeType === "audio/flac";
  const oneWay = (take) => !straight.has(take.id) && (!page.apple || flac(take)) && page.address(take).startsWith("media/");
  const shelved = new Map(); // id of a version: all of it
  let looked = false;
  async function lookAtShelves() {
    await page.settled();
    const names = new Set((await globalThis.caches?.keys().catch(() => null)) ?? []);
    for (const take of all().flatMap((beat) => beat.takes)) {
      if (here.has(take.id) || shelved.has(take.id) || !names.has(`clip-drop media ${take.id} ${take.size}`)) continue;
      const blob = await page.whole(take);
      if (blob) shelved.set(take.id, blob);
    }
    looked = true;
    if (playing && !lost && !sound.getAttribute("src")) load(playing, nowAt()); // the link's beat, which waited for this
  }
  const readyUrl = ({ id }) => {
    if (!here.has(id) && shelved.has(id)) hold(id, shelved.get(id));
    return here.get(id)?.url;
  };
  function wholeOf(take) {
    readyUrl(take);
    if (here.has(take.id)) return Promise.resolve(here.get(take.id).blob);
    if (!coming.has(take.id)) coming.set(take.id, fetchWhole(take).then((blob) => hold(take.id, blob)).finally(() => coming.delete(take.id)));
    return coming.get(take.id);
  }
  const long = () => (playing ? takeOf(playing).long || sound.duration || 0 : 0);
  let wantAt = null; // where to go as soon as the sound can
  let wants = false; // it should be playing
  let looping = false;
  let later = null; // where to go once the jump before it has landed
  const landedAt = () => {
    if (later !== null) [sound.currentTime, later] = [later, null];
  };
  let lost = null; // { id, why }: the version that didn't come. Play asks for it anew
  let along = null; // the version that plays until this one does: it goes on from where that one is by then
  function load(beat, at = 0, softly = false, asked = false) {
    along = playing === beat && wantAt === null ? sound : null;
    if (along && later !== null) along.currentTime = later;
    later = null;
    playing = beat;
    sound = hands.next(softly, at);
    if (sound === along) along = null;
    const { id } = takeOf(beat);
    chosen.set(beat.id, id); // a newer version that comes in later doesn't take its place while it plays
    sound.dataset.take = id;
    const kept = readyUrl(takeOf(beat));
    said.delete(id);
    lost = kept || asked || !held(1) ? null : { id, why: HELD_BACK };
    if (lost || (!kept && !looked && !softly && !asked)) {
      sound.removeAttribute("src");
      sound.load();
    } else sound.src = kept ?? (oneWay(takeOf(beat)) ? page.address(takeOf(beat)) : videoUrl(cfg, id));
    for (const url of spent) if (!hands.uses(url)) spent.delete(url), URL.revokeObjectURL(url);
    wantAt = at > 0.05 ? at : null;
    sound.loop = looping;
    tellPhone(beat);
    if (page.shown()) tint();
  }
  function arrived() {
    if (wantAt !== null && along && !along.paused) wantAt = along.currentTime + 0.03;
    along = null;
    if (wantAt !== null) sound.currentTime = Math.max(0, Math.min(wantAt, long() - 0.1));
    wantAt = null;
    if (current && current === playing) $("tlength").textContent = clockText(long());
  }
  async function missing() {
    if (!playing || !sound.getAttribute("src") || lost) return;
    const [beat, take, at] = [playing, takeOf(playing), nowAt()];
    const again = () => {
      load(beat, at, false, true);
      if (wants) start();
    };
    if (sound.src.startsWith("blob:")) {
      const blob = here.get(take.id)?.blob;
      const dud = spoiled.has(take.id);
      spoiled.add(take.id);
      if (blob && flac(take) && blob.type === "audio/flac") { // the same samples as a WAV, which every browser plays
        const plain = await waveFile(blob).catch(() => null);
        if (playing !== beat || takeOf(beat) !== take) return;
        if (plain) return hold(take.id, plain, "audio/wav"), again();
      }
      if (dud) return giveUp("This browser can't play this sound");
      letGoOf(take.id);
      here.delete(take.id); // the copy may be gone from the disk
      shelved.delete(take.id);
      return again();
    }
    if (oneWay(take) && !said.has(take.id)) await new Promise((resolve) => setTimeout(resolve, 200)); // the worker's word can come after the error
    if (playing !== beat || takeOf(beat) !== take || lost) return;
    const why = said.get(take.id);
    if (oneWay(take) && (why === undefined || why === "silent")) { // not through the worker, then
      straight.add(take.id);
      if (!(page.apple && flac(take))) return again(); // that one would come from Drive with its other name
    }
    const may = (flac(take) && page.apple && why === undefined) || (await owner.pass(take.id).catch(() => ({}))).Authorization;
    if (may && (await wholeOf(take).catch(() => null))) return playing === beat && takeOf(beat) === take && again();
    const there = await page.blocks(take.id);
    if (playing !== beat || takeOf(beat) !== take || lost) return;
    if (!there) return giveUp("No connection to Google Drive. Press play to try again");
    if (!sound.canPlayType(take.mimeType ?? "audio/mpeg")) return giveUp("This browser can't play this sound");
    const one = why !== undefined && why !== "network"; // this file only, because it was loaded too often
    if (!one) heldAt = Date.now();
    giveUp(one ? "Google is holding this sound back for a while. Try again later" : HELD_BACK);
  }
  const spoiled = new Set(); // versions whose copy here didn't play
  function giveUp(why) {
    lost = { id: takeOf(playing).id, why };
    stop(); // the button says Play again
    toast(why);
    state();
  }
  const [TELL, OTHER, ENOUGH] = [3, 12, 30]; // seconds
  let stood = { since: 0 };
  let waiting = false; // the page says so
  let minding = 0;
  function mind() {
    const id = playing && takeOf(playing).id;
    const at = sound.currentTime;
    if (!wants || sound.paused || sound.readyState > 2 || stood.id !== id || (at !== stood.at && at)) stood = { id, at, since: 0, begun: at > 0 };
    else stood.since++;
    const { since, begun } = stood;
    if (since === OTHER && !begun && oneWay(takeOf(playing)) && !sound.src.startsWith("blob:")) { // the worker hangs
      straight.add(id);
      load(playing, nowAt(), false, true);
      start();
    }
    if (since === ENOUGH && !begun) giveUp("Google Drive didn't answer. Press play to try again");
    const says = wants && since >= TELL;
    if (says !== waiting) {
      waiting = says;
      offers();
    }
    if (!wants) minding = void clearInterval(minding);
  }
  function ahead() {
    const take = takeOf(playing);
    if (take.size <= LARGE || oneWay(take) || here.has(take.id) || nowAt() > 12) return true;
    for (let i = 0; i < sound.buffered.length; i++) if (sound.buffered.start(i) <= nowAt() + 0.5 && sound.buffered.end(i) >= Math.min(nowAt() + 15, long() - 1)) return true;
    return false;
  }
  const nowAt = () => wantAt ?? later ?? sound.currentTime;
  function start() {
    if (lost) return giveUp(lost.why);
    if (!sound.getAttribute("src")) load(playing, nowAt(), true);
    wants = true;
    page.hush(); // one sound at a time: the clip waits
    minding ||= setInterval(mind, 1000);
    if (!told) tellPhone(playing);
    sound.play().catch((error) => {
      if (error.name === "NotAllowedError") toast("Press play once more");
    });
  }
  function stop() {
    wants = false;
    hands.alone();
    sound.pause();
  }
  function hush() {
    if (!sound.paused) stop();
    if (!current) letGo(); // a clip needs the room
    if (told) tellPhone(null);
  }
  function hear(beat) {
    if (!beat) return;
    if (playing === beat && !sound.paused) return stop();
    if (playing !== beat) load(beat, 0, true);
    else if (lost) load(beat, nowAt(), false, true);
    start();
  }
  const beside = (by) => besideIn(all(), playing?.id, by, queue);
  function step(by, byHand = true) {
    const next = beside(by);
    if (!next) return;
    if (next === playing) return void (again(), start());
    const open = current && current === playing;
    load(next, 0, byHand);
    start();
    if (open) page.swap(`?tune=${next.id}`); // the way back still leads to the list
    else state();
  }
  function over() {
    const busy = current && current === playing && (writing !== null || $("sheet").firstChild);
    if (!busy && beside(1) !== playing) return step(1, false);
    wants = false;
    state();
  }
  function again() {
    if (current && current === playing) line.leap();
    seek(0);
  }
  const previous = () => (nowAt() > 3 ? again() : step(-1));
  const absent = new Set(); // those that didn't come: nobody asks for them again before it's their turn
  const MOST = (page.thrifty() ? 16 : PHONE ? 64 : 160) * 1024 * 1024; // more than this comes only when it's asked for
  function ready() {
    const next = !looping && beside(1);
    const take = next && next !== playing && takeOf(next);
    if (!take || absent.has(take.id) || here.has(take.id) || coming.has(take.id) || !take.size || take.size > MOST || page.thrifty() || (held(10) && !shelved.has(take.id))) return;
    if (long() - nowAt() > leadOf(long(), take.size)) return;
    wholeOf(take).catch(() => absent.add(take.id));
  }
  const has = (at) => Array.from(sound.buffered, (_, i) => i).some((i) => sound.buffered.start(i) <= at && sound.buffered.end(i) > at + 0.2);
  function seek(at) {
    at = Math.max(0, Math.min(long() - 0.05, at));
    if (!sound.readyState) wantAt = at;
    else if (sound.seeking && !has(at)) later = at; // one jump at a time, or each would be a request of its own
    else [sound.currentTime, later] = [at, null];
    tick();
  }
  function skipBars(by) {
    if (!playing.bpm) return seek(nowAt() + Math.sign(by) * 5);
    const bar = 240 / playing.bpm;
    const place = nowAt() / bar;
    seek((by > 0 ? Math.floor(place + 0.02) + by : Math.ceil(place - 0.3) + by) * bar);
  }
  const asking = (then) => (current && current === playing && $("sheet").firstChild ? page.leave(then) : then());
  let told = false;
  function tellPhone(beat) {
    if (!navigator.mediaSession || !window.MediaMetadata) return;
    told = Boolean(beat);
    navigator.mediaSession.metadata = beat && new MediaMetadata({ title: beat.title, artist: "Cupid", album: factsOf(beat), artwork: [{ src: coverOf(beat), sizes: "640x640" }] });
    for (const [name, act] of Object.entries({ play: () => sound.paused && hear(playing), pause: stop, nexttrack: () => asking(() => step(1)), previoustrack: () => (nowAt() > 3 ? again() : asking(previous)) })) {
      try {
        navigator.mediaSession.setActionHandler(name, beat ? act : null);
      } catch { /* not in this browser */ }
    }
  }

  /* ---- the meters: read from the sound itself, for the open beat only ----
     A studied sound is large (12 MB a minute), so just the last one stays, and none once a clip plays or
     nobody has looked at it for a while. A phone closes pages that hold much while its screen is locked. */
  const plate = $("meters").querySelector("canvas");
  const pen = plate.getContext("2d");
  const [loudNow, loudWhole] = $("meters").querySelectorAll("b, small");
  const offer = $("meters").querySelector(".offer");
  let studied = null; // { id, one }
  let learning = null;
  let failed = null; // the version whose sound didn't come
  const memory = {};
  let calmAt = 0; // until then colours fade or a beat opens, and heavier work waits
  const calm = () => new Promise((resolve) => setTimeout(resolve, document.hidden || still.matches ? 0 : Math.max(0, calmAt - performance.now())));
  let big = false;
  async function decode(blob) {
    const both = await new (window.OfflineAudioContext ?? window.webkitOfflineAudioContext)(2, 1, RATE).decodeAudioData(await blob.arrayBuffer());
    return [both.getChannelData(0), both.getChannelData(both.numberOfChannels > 1 ? 1 : 0)];
  }
  async function learn(take, asked = false) {
    if (studied?.id === take.id || learning === take.id || document.hidden) return;
    if (!asked && (failed === take.id || (take.size > MOST && !here.has(take.id)))) return;
    learning = take.id;
    failed = null;
    offers();
    try {
      const blob = await wholeOf(take);
      await calm();
      if (learning !== take.id) return;
      const sides = await decode(blob);
      if (learning !== take.id) return;
      const one = await study(...sides, async () => {
        await breathe();
        if (learning !== take.id) throw new Error("another beat is open by now");
      });
      studied = { id: take.id, one };
      if (reading()) crossPlate(plate);
    } catch (error) { // the strip stays empty, and the beat plays on
      if (learning !== take.id) return;
      console.error(error);
      failed = take.id;
    } finally {
      if (learning === take.id) learning = null;
      settle();
    }
  }
  const reading = () => current && current === playing && studied?.id === takeOf(playing).id;
  let resting;
  function letGo() {
    studied = null;
    memory.tape = null;
  }
  function rest() {
    clearTimeout(resting);
    if (!current) learning = null;
    if (!current || document.hidden) resting = setTimeout(letGo, 20000);
    else if (current === playing && sound.readyState > 2 && sound.currentTime) learn(takeOf(playing));
  }
  function offers() {
    const take = current && takeOf(current);
    const mine = current === playing && take;
    const text = !take || reading() ? "" : mine && lost ? lost.why : mine && waiting ? "Waiting for Google Drive" : learning === take.id ? "Reading the sound" : failed === take.id ? "The meters didn't load. Press to try again" : take.size > MOST ? `Press for the meters (${sizeText(take)})` : "";
    offer.hidden = !text;
    if (offer.textContent !== text) offer.textContent = text;
    $("meters").classList.toggle("bare", Boolean(text));
  }
  let dot = 1;
  function settle() {
    if (!current) return;
    offers();
    $("art").style.touchAction = player.scrollHeight > player.clientHeight + 1 ? "pan-y" : "none"; // a finger on the cover scrolls first, where there is something to scroll
    dot = Math.min(2, window.devicePixelRatio || 1);
    const [wide, tall] = [Math.round(plate.clientWidth * dot), Math.round(plate.clientHeight * dot)];
    if (wide && tall && (plate.width !== wide || plate.height !== tall)) {
      plate.width = wide;
      plate.height = tall;
    }
    const [x, y, w, h] = placesOf(plate.width, plate.height, 14 * dot).loud;
    const numbers = $("meters").querySelector(".loudness");
    numbers.style.left = `${plate.offsetLeft + (x + barsWide(h, dot) + 7 * dot) / dot}px`;
    numbers.style.top = `${plate.offsetTop + y / dot}px`;
    numbers.style.width = `${(w - barsWide(h, dot) - 7 * dot) / dot}px`;
    numbers.style.height = `${h / dot}px`;
    loudWhole.innerHTML = reading() ? `<span class="far">whole beat</span><span class="near">all</span> ${Number.isFinite(studied.one.whole) ? studied.one.whole.toFixed(1).replace("-", "−") : "–"}` : "";
    frame(true);
    watch();
  }
  let drawnAt = 0; // the moment in the beat that shows
  function frame(anew = false) {
    const time = current === playing ? nowAt() : 0;
    if (Math.abs(time - drawnAt) > 0.3) anew = true;
    drawnAt = time;
    const mine = reading();
    drawMeters(pen, plate.width, plate.height, mine ? studied.one : null, time, coloursOf(strongOf(colourOf(current))), memory, anew, dot);
    const loud = mine ? loudAt(studied.one, time) : null;
    const text = loud === null || loud < -70 ? "–" : loud.toFixed(1).replace("-", "−");
    if (loudNow.textContent !== text) loudNow.textContent = text;
  }
  let looks = 0;
  let lastLook = 0;
  const every = still.matches ? 250 : PHONE ? 32 : 15; // a phone gets 30 a second
  function watch() {
    cancelAnimationFrame(looks);
    if (!reading() || sound.paused || document.hidden) return;
    looks = requestAnimationFrame(watch);
    const at = performance.now();
    if (at - lastLook < every) return;
    lastLook = at;
    frame();
  }
  document.addEventListener("visibilitychange", () => (watch(), rest()));
  addEventListener("resize", settle);
  $("meters").onclick = () => {
    const take = takeOf(current);
    if (current === playing && !reading() && (failed === take.id || take.size > MOST)) return void learn(take, true);
    big = !big;
    player.classList.toggle("big", big);
    $("meters").setAttribute("aria-pressed", big);
    settle();
  };

  /* ---- the open beat, and the small player for when none is ---- */
  const line = scrubber($("twave"), (part, step) => {
    if (part === null) return;
    if (step === "start") line.leap();
    line.tell(clockText(part * long()));
    seek(part * long());
  });
  $("twave").addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse") return;
    const box = $("twave").getBoundingClientRect();
    const part = Math.max(0, Math.min(1, (event.clientX - box.left) / box.width));
    line.aim(part, clockText(part * long()));
  });
  $("twave").addEventListener("pointerleave", () => line.aim(null));
  const mug = makePicture($("mini").querySelector(".mug"));
  const front = makePicture(sleeve);
  function state() {
    const goes = Boolean(playing) && !sound.paused;
    root.classList.toggle("plays", Boolean(playing) && !current);
    const unseen = $("mini").hidden;
    $("mini").hidden = !playing || Boolean(current);
    if (playing) {
      mug(smallOf(playing), unseen);
      showText($("mini").querySelector("strong"), playing.title, unseen);
      showText($("mini").querySelector(".under"), factsOf(playing), unseen);
      put($("mplay"), goes ? "pause" : "play", goes ? "Pause" : "Play");
    }
    put($("tplay"), goes && current === playing ? "pause" : "play", goes && current === playing ? "Pause" : "Play");
    $("twave").classList.toggle("run", goes && current === playing);
    marks();
    tick();
    settle();
  }
  let comments = []; // the owner's, of the version that is open
  let theirs = null; // visitors' of the same, or null where they can't
  let everyone = []; // both, in their order
  let opened = false; // whether the owner has opened it for them
  let spoke;
  let landed = null; // the comment that has just come down on the bar
  function tick() {
    if (!playing) return;
    const at = nowAt();
    if (at > 4 && !sound.paused) ready();
    const part = Math.min(1, at / (long() || 1));
    if (current !== playing) {
      $("mini").querySelector(".line i").style.transform = `scaleX(${part})`;
      if (rowLine?.id !== playing.id || rowLine.held) return;
      rowLine.line?.draw(part);
      rowLine.bar.setAttribute("aria-valuenow", Math.round(at));
      return void rowLine.bar.setAttribute("aria-valuetext", `${clockText(at)} of ${clockText(long())}`);
    }
    if (!sound.paused && sound.readyState > 2 && ahead()) learn(takeOf(playing)); // once it sounds: its start goes first on a slow line
    line.draw(part);
    const time = clockText(at);
    if ($("tnow").textContent !== time) $("tnow").textContent = time;
    $("twave").setAttribute("aria-valuenow", Math.round(at));
    $("twave").setAttribute("aria-valuetext", `${time} of ${clockText(long())}`);
    if (sound.paused) frame();
    const one = commentAt(everyone, at);
    if (one === spoke) return;
    spoke = one;
    const said = $("tsaid");
    said.hidden = !one;
    [...$("twave").querySelectorAll(".marks i")].forEach((mark, i) => mark.classList.toggle("on", everyone[i] === one));
    if (!one) return;
    said.textContent = one.text; // only ever as text: a visitor may have written it
    const wide = $("twave").clientWidth;
    const x = (one.at / (long() || 1)) * wide;
    const first = $("ttalk").offsetWidth && $("ttalk").offsetWidth + 8; // beside the owner's button
    const left = Math.max(first, Math.min(x - 18, wide - said.offsetWidth));
    said.style.left = `${left}px`;
    said.style.setProperty("--tip", `${Math.max(14, Math.min(said.offsetWidth - 14, x - left))}px`);
    move(said, [{ transform: "scale(.7)", opacity: 0 }, { transform: "none", opacity: 1 }], 260);
  }
  function showMarks() {
    const length = takeOf(current).long || long();
    everyone = everybody(comments, theirs ?? []);
    $("ttalks").hidden = !theirs || !everyone.length;
    $("ttalks").textContent = some(everyone.length, "comment");
    $("ttalk").hidden = !owner.known() && !theirs;
    $("twave").querySelector(".marks").innerHTML = length ? marksHtml(everyone, length, landed) : "";
    spoke = undefined;
    $("tsaid").hidden = true;
    tick();
  }
  async function showNotes(anew = true) {
    const take = takeOf(current);
    if (anew) {
      comments = [];
      theirs = null;
      opened = false;
      landed = null;
      showMarks();
    }
    const notes = await page.notesFor(take).catch((error) => (console.error(error), null));
    if (!current || takeOf(current).id !== take.id || sending) return;
    if (!notes) return toast("The comments didn't load. Google is holding them back in this browser");
    opened = Boolean(notes.open);
    showTheirs(take);
    if (!anew && JSON.stringify(notes.comments) === JSON.stringify(comments)) return;
    comments = notes.comments;
    showMarks();
  }
  async function showTheirs(take) {
    const got = opened && visitors.on ? await visitors.of(take.id).catch((error) => (console.error(error), null)) : null;
    if (!current || takeOf(current).id !== take.id || (sent && theirs) || JSON.stringify(got) === JSON.stringify(theirs)) return;
    theirs = got;
    if (!got && !owner.known()) compose(false);
    showMarks();
  }
  let drawnTake = null; // the version whose wave the bar shows
  function showTake(atOnce = false) { // what differs between two versions
    const take = takeOf(current);
    $("tlength").textContent = take.long ? clockText(take.long) : "";
    showText($("twhen"), dayName(new Date(take.made)), atOnce);
    $("twave").setAttribute("aria-valuemax", Math.round(take.long));
    $("tsave").href = downloadUrl(cfg, take.id);
    $("tbest").hidden = !isLossless(take);
    const anew = !atOnce && drawnTake !== take.id;
    drawnTake = take.id;
    if (!anew) return line.bars(heights(take));
    line.leap(); // the glass glides to where the next one is
    crossWave($("twave"), () => line.bars(heights(take)));
    crossPlate(plate);
  }
  function fill(atOnce = false) { // everything about the open beat
    showText($("ttitle"), current.title, atOnce);
    showText($("tfacts"), saysAll(current), atOnce);
    document.title = `${current.title} - Cupid's tunes`;
    $("tedit").hidden = $("look").hidden = !owner.known();
    $("ttalk").hidden = !owner.known() && !theirs;
    $("tflp").hidden = !current.project;
    if (current.project) $("tflp").href = downloadUrl(cfg, current.project.id);
    sleeve.style.background = `var(--ink) url("${smallOf(current)}") center/cover`; // from the list, until the large one is here
    keepCover(coverOf(current));
    front(loadedMoves.has(movingOf(current)) ? movingOf(current) : coverOf(current), atOnce);
    startMoving(current);
    $("ttitle").style.setProperty("--signs", current.title.length);
    bare();
    ink(atOnce);
    const { takes } = current;
    if (takes.length > MANY) {
      $("takes").innerHTML = `<select class="pill glass" aria-label="Version">${[...takes].reverse().map((one) => `<option value="${one.id}">v${one.v}</option>`).join("")}</select>`;
      $("takes").firstChild.value = takeOf(current).id;
      $("takes").firstChild.onchange = (event) => change(event.target.value);
    } else if (takes.length > 1) choices($("takes"), takes.map((one) => ({ value: one.id, label: `Version ${one.v}`, html: `v${one.v}` })), takeOf(current).id, change, true);
    else $("takes").innerHTML = "";
    showTake(atOnce);
  }
  const covers = new Map();
  function keepCover(address) {
    const image = covers.get(address) ?? Object.assign(new Image(), { referrerPolicy: "no-referrer", src: address });
    covers.delete(address);
    covers.set(address, image);
    if (covers.size > 6) covers.delete(covers.keys().next().value);
  }
  const loadedMoves = new Set(); // addresses of moving covers that are here
  function startMoving(beat) {
    const address = movingOf(beat);
    if (!address || loadedMoves.has(address)) return;
    const image = new Image();
    image.referrerPolicy = "no-referrer";
    image.onload = () => {
      loadedMoves.add(address);
      if (current?.id === beat.id && movingOf(current) === address) front(address);
    };
    image.src = address; // should it not come, the still picture stays
  }
  let bared = "";
  function bare() {
    const [ground, ink] = inksOf(inkOf(current));
    const wave = heights(takeOf(current));
    const name = [ground, wave].join();
    sleeve.classList.toggle("plain", !pictureOf(current));
    if (name === bared) return;
    bared = name;
    crossInside(sleeve.querySelector(".bare"), `<span style="background:${ground}">${barsPath(wave).replace("#fff", ink)}</span>`);
  }
  const MANY = innerWidth < 800 ? 3 : 6; // versions that fit side by side
  function change(id) {
    if (id === takeOf(current).id) return;
    const [at, goes] = [nowAt(), !sound.paused];
    calmAt = performance.now() + FADE;
    compose(false);
    chosen.set(current.id, id);
    if (playing === current) {
      load(current, Math.min(at, (takeOf(current).long || Infinity) - 0.2), goes);
      if (goes) start();
    }
    showTake();
    showNotes();
    move(sleeve, [{ transform: "scale(.965)" }, { transform: "none" }], 420);
    state();
  }
  let from = null; // the card it was opened from
  function open(asked, at = 0) {
    const beat = beatOf(asked.id);
    if (!beat) return false;
    if (current === beat) return true;
    const first = !current;
    const box = document.querySelector(`[data-beat="${beat.id}"] .kind`)?.getBoundingClientRect();
    compose(false);
    current = beat;
    if (asked.take && playing !== beat) chosen.set(beat.id, beat.takes.find(({ v }) => v === asked.take)?.id);
    if (playing !== beat) {
      if (beat.group !== queue) queue = ""; // it came by a link
      load(beat, at, tapped);
      if (tapped) start();
      lookAtShelves();
    }
    tapped = false;
    calmAt = performance.now() + FADE;
    rest();
    player.hidden = false;
    root.classList.add("lock");
    $("home").inert = $("dock").inert = true;
    fill(first);
    showNotes();
    tint();
    state();
    if (!first) return true;
    from = beat.id;
    move(player, [{ backgroundColor: "transparent" }, {}], 320, "ease-out");
    move(player.querySelector(".glows"), [{ opacity: 0 }, { opacity: 1 }], 320, "ease-out");
    if (box?.width && box.bottom > 0 && box.top < innerHeight) {
      const to = sleeve.getBoundingClientRect();
      move(sleeve, [{ transform: `translate(${box.left + box.width / 2 - to.left - to.width / 2}px, ${box.top + box.height / 2 - to.top - to.height / 2}px) scale(${box.width / to.width})` }, { transform: "none" }], 520, "cubic-bezier(.22,1,.36,1)");
    }
    $("tback").focus({ preventScroll: true });
    return true;
  }
  function close(stays = false) {
    if (!current) return;
    compose(false);
    openVolume(false);
    current = null;
    rest();
    fromList = false;
    cancelAnimationFrame(looks);
    const box = sleeve.getBoundingClientRect();
    player.hidden = true; // it fades out by itself (tunes.css)
    state();
    if (stays) return;
    root.classList.remove("lock");
    $("home").inert = $("dock").inert = false;
    document.title = "Cupid's clips";
    tint();
    const to = document.querySelector(`[data-beat="${from}"] .kind`)?.getBoundingClientRect();
    if (box.width && to?.width && to.bottom > 0 && to.top < innerHeight) move(sleeve, [{ transform: "none" }, { transform: `translate(${to.left + to.width / 2 - box.left - box.width / 2}px, ${to.top + to.height / 2 - box.top - box.height / 2}px) scale(${to.width / box.width})` }], 300, "cubic-bezier(.4,0,.2,1)");
    move($("home"), [{ opacity: 0.4 }, { opacity: 1 }], 300, "ease-out");
    document.querySelector(`[data-beat="${from}"] .into`)?.focus({ preventScroll: true });
  }
  const back = () => (fromList ? history.back() : page.go("?tunes"));

  makeLean($("art"), "#look");

  /* ---- how loud: this browser remembers it. An iPhone has only its own buttons for that, so nothing shows there ---- */
  function loudness(to, keeps = true) {
    hands.volume(to / 100);
    $("tloud").value = to;
    $("tloud").style.setProperty("--to", `${to}%`);
    $("tloud").setAttribute("aria-valuetext", `${to}%`);
    put($("tvol"), to ? "on" : "off");
    if (keeps) page.keep("volume", to);
  }
  hands.settled.then((can) => {
    if (!can) return;
    $("vol").hidden = false;
    const was = Number(page.kept("volume") ?? 100);
    loudness(was >= 0 && was <= 100 ? Math.round(was) : 100, false);
  });
  function openVolume(on) {
    if ($("tslide").hidden === !on) return;
    $("tslide").hidden = !on;
    $("tvol").setAttribute("aria-expanded", on);
    if (on) $("tloud").focus({ preventScroll: true });
  }
  $("tvol").onclick = () => openVolume($("tslide").hidden);
  $("tloud").oninput = (event) => loudness(Number(event.target.value));
  $("vol").onkeydown = (event) => {
    if (event.key !== "Escape" || $("tslide").hidden) return;
    event.stopPropagation();
    openVolume(false);
    $("tvol").focus({ preventScroll: true });
  };
  document.addEventListener("pointerdown", (event) => event.target.closest?.("#vol") || openVolume(false));

  /* ---- comments ---- */
  let writing = null; // the moment that one is being written for
  let sending = 0; // on their way to Drive
  let sent = 0; // visitors' ones, on their way to their server
  const drafts = new Map(); // id of a version: a comment that was written there and not sent
  function compose(on, done = false) {
    if (!on && writing === null) return;
    const { id } = takeOf(current);
    $("twrite").hidden = !on;
    player.classList.toggle("writes", on);
    $("twave").querySelector(".ghost")?.remove();
    if (!on) {
      const text = $("tsaying").value;
      if (done || !text.trim()) drafts.delete(id);
      else drafts.set(id, text);
      writing = null;
      $("tsaying").value = "";
      return void $("tsaying").blur();
    }
    writing = Math.round(nowAt() * 10) / 10;
    $("tsaying").value = drafts.get(id) ?? "";
    $("tsaying").placeholder = `Comment at ${clockText(writing)}`;
    $("twave").insertAdjacentHTML("beforeend", `<i class="ghost" style="left:${(writing / (long() || 1)) * 100}%">C</i>`);
    $("tsaying").focus({ preventScroll: true }); // inside the tap, or an iPhone keeps its keyboard down
  }
  function sendComment() {
    const text = $("tsaying").value.replace(/\s+/g, " ").trim();
    if (!text) return compose(false);
    if (!owner.known()) return sendTheirs(text);
    sheets.signedIn(() => {
      if (writing === null) return;
      const take = takeOf(current);
      const one = { at: writing, text };
      compose(false, true);
      landed = one;
      comments = [...comments, one].sort((a, b) => a.at - b.at); // on the bar at once, in Drive a moment later
      showMarks();
      sending++;
      sheets.addComment(take, one).finally(() => sending--).then(() => current && takeOf(current).id === take.id && !sending && showNotes(false), (error) => {
        console.error(error);
        toast(sheets.inWords(error));
        if (!current || takeOf(current).id !== take.id) return void drafts.set(take.id, text); // the words aren't lost
        comments = comments.filter((other) => other !== one);
        showMarks();
        if (writing !== null) return void ($("tsaying").value = [text, $("tsaying").value].filter((some) => some.trim()).join(" "));
        seek(one.at);
        compose(true);
        $("tsaying").value = text;
      });
    });
  }

  function sendTheirs(text) {
    const take = takeOf(current);
    const mine = { at: writing, text, guest: true };
    const fax = $("twrite").elements.fax.value;
    compose(false, true);
    landed = mine;
    theirs = [...(theirs ?? []), mine]; // on the bar at once
    showMarks();
    sent++;
    const here = () => current && takeOf(current).id === take.id;
    visitors.say(take.id, { at: mine.at, text, fax }).finally(() => sent--).then((made) => {
      if (!here()) return;
      if (!theirs?.includes(mine)) return void showNotes(false); // they were elsewhere in between
      theirs = theirs.map((one) => (one === mine ? made : one)); // as everybody gets it
      if (landed === mine) landed = made;
      showMarks();
    }, (error) => {
      console.error(error);
      toast(visitors.inWords(error));
      if (!here() || !theirs?.includes(mine)) return void drafts.set(take.id, text); // the words aren't lost
      theirs = error.code === "closed" ? null : theirs.filter((one) => one !== mine);
      showMarks();
      if (!theirs) return;
      if (writing !== null) return void ($("tsaying").value ||= text);
      seek(mine.at);
      compose(true);
      $("tsaying").value = text;
    });
  }

  /* ---- sheets ---- */
  function shareSheet() {
    const take = takeOf(current);
    const url = tuneUrl(cfg, current.id, take === newest(current) ? 0 : take.v);
    openSheet("Share this beat", `<div class="url">${safe(url)}</div>${take === newest(current) ? "" : `<p>This opens v${take.v}.</p>`}<div class="act"><button type="button" class="pill w press" id="tcopy">Copy link</button></div>`);
    $("tcopy").onclick = () => Promise.resolve(navigator.clipboard.writeText(url)).then(() => {
      closeSheet();
      toast("Link copied");
    }, () => toast("Press and hold the link to copy it"));
  }

  const KEYS = Array.from({ length: 24 }, (_, i) => (i + 12) % 24); // minor ones first
  const groupField = (group) => `<label id="sorted">Category</label><div class="pick four" role="group" aria-labelledby="sorted">${Object.entries(GROUPS).map(([one, name]) => `<button type="button" data-group="${one}" aria-pressed="${one === group}">${name}</button>`).join("")}</div>`;
  const fields = ({ title, bpm, key, group }) => `<label for="tcalled">Title</label><input type="text" id="tcalled" maxlength="60" autocomplete="off" enterkeyhint="done" value="${safe(title)}">${groupField(group)}<div class="pair"><div><label for="bpm">Tempo</label><div class="count"><button type="button" data-by="0.5" aria-label="Half the tempo">½×</button><input type="number" id="bpm" min="20" max="400" step="any" inputmode="decimal" placeholder="Empty" value="${bpm || ""}"><button type="button" data-by="2" aria-label="Twice the tempo">2×</button></div></div><div><label for="key">Key</label><select id="key"><option value="-1">Empty</option>${KEYS.map((one) => `<option value="${one}"${one === key ? " selected" : ""}>${keyName(one)}</option>`).join("")}</select></div></div>`;
  const tempo = () => {
    const bpm = Number($("bpm").value);
    return bpm ? Math.round(Math.max(20, Math.min(400, bpm)) * 100) / 100 : 0;
  };
  function watchFields(told) {
    const tell = () => told({ title: $("tcalled").value.trim() || "New beat", bpm: tempo(), key: Number($("key").value), group: $("sheet").querySelector("[data-group][aria-pressed=true]")?.dataset.group });
    for (const button of $("sheet").querySelectorAll("[data-group]")) button.onclick = () => { // the chosen one again: none
      const on = button.getAttribute("aria-pressed") !== "true";
      for (const one of button.parentNode.children) one.setAttribute("aria-pressed", on && one === button);
      tell();
    };
    for (const button of $("sheet").querySelectorAll("[data-by]")) button.onclick = () => {
      const next = tempo() * Number(button.dataset.by);
      if (next < 20 || next > 400) return;
      $("bpm").value = Math.round(next * 100) / 100;
      tell();
    };
    $("bpm").onchange = () => {
      $("bpm").value = tempo() || "";
      tell();
    };
    $("tcalled").oninput = $("key").onchange = tell;
  }
  const inTime = (work, ms) => Promise.race([work, new Promise((_, reject) => setTimeout(() => reject(new Error("took too long")), ms))]);
  const noPicture = (error, file) => (error.plain ? error.message : /hei[cf]/i.test(`${file.type} ${file.name}`) ? "This browser can't open an iPhone's HEIC photos. Pick it from Photos on the iPhone, or save it as a JPG first."
    : "This browser can't read that picture. Try a JPG or PNG, or a screenshot of it.");
  const MOVES = 12 * 1024 * 1024; // a phone unpacks every frame, and whoever opens the beat loads all of it
  async function readPicture(file) {
    const kind = file.size < 200 * 1024 * 1024 ? await movesAs(file) : "";
    if (kind && file.size > MOVES) throw Object.assign(new Error(`That moving picture is over ${sizeText({ size: MOVES })}. Make it shorter or smaller.`), { plain: true });
    const image = new Image();
    const address = URL.createObjectURL(file);
    try {
      await inTime(new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = () => reject(new Error("no picture"));
        image.src = address;
      }), 25000);
      const side = Math.min(image.naturalWidth, image.naturalHeight);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = Math.min(1200, side);
      canvas.getContext("2d").drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, canvas.width, canvas.width);
      const data = canvas.toDataURL("image/jpeg", 0.9);
      if (!data.startsWith("data:image/")) throw new Error("nothing was drawn"); // what a phone gives when it is out of memory
      return { picture: data, moving: kind ? URL.createObjectURL(new Blob([file], { type: `image/${kind}` })) : "" };
    } finally {
      URL.revokeObjectURL(address);
    }
  }
  function picker(place, draft, changed) {
    const again = () => {
      if (!place.isConnected) return;
      average(draft); // for the page's colour, later
      picker(place, draft, changed);
      changed();
    };
    const own = Boolean(pictureOf(draft));
    const had = Boolean(pictureOf({ ...draft, plain: false }));
    const inks = Array.from({ length: COLOURS }, (_, i) => `<button type="button" data-ink="${i}" aria-label="Colour ${i + 1}" aria-pressed="${inkOf(draft) === i}" style="--a:${inksOf(i)[0]};--b:${inksOf(i)[1]}"></button>`).join("");
    place.innerHTML = `<div class="pick"><button type="button" data-own aria-pressed="${own}">My picture</button><button type="button" data-plain aria-pressed="${!own}">Plain</button></div>${own ? '<button type="button" class="same" data-other>Choose another picture</button>' : `<div class="inks">${inks}</div>${draft.ink >= 0 ? '<button type="button" class="same" data-key>Let the page pick the colour</button>' : ""}`}<p class="hint2" role="status"></p>`;
    const says = place.querySelector("[role=status]");
    const choose = () => askFiles({ accept: "image/*" }, async ([file]) => {
      says.textContent = "Reading the picture";
      try {
        Object.assign(draft, await readPicture(file), { plain: false });
      } catch (error) {
        console.error(error);
        return void (says.textContent = noPicture(error, file));
      }
      again();
    });
    place.querySelector("[data-own]").onclick = () => {
      if (!had) return choose();
      draft.plain = false;
      again();
    };
    place.querySelector("[data-plain]").onclick = () => {
      draft.plain = true;
      again();
    };
    for (const button of place.querySelectorAll("[data-ink]")) button.onclick = () => {
      draft.ink = Number(button.dataset.ink);
      again();
    };
    const other = place.querySelector("[data-other]");
    if (other) other.onclick = choose;
    const byKey = place.querySelector("[data-key]");
    if (byKey) byKey.onclick = () => {
      draft.ink = -1;
      again();
    };
  }
  const draftOf = (beat) => ({ id: beat.id, title: beat.title, bpm: beat.bpm, key: beat.key, ink: beat.ink, plain: beat.plain, group: beat.group, cover: beat.cover, moves: beat.moves });
  const factsIn = ({ title, bpm, key, ink, plain, group }) => ({ title, bpm, key, ink, plain, group });
  const changesIn = (draft, beat) => Object.fromEntries(Object.entries(factsIn(draft)).filter(([name, value]) => value !== beat[name]));

  /* ---- what is written to Drive ---- */
  let last = Promise.resolve();
  function changeTune(id, change) {
    const mine = last.then(async () => {
      const there = await owner.beside(tuneName(id), beatOf(id)?.files);
      const now = joinTunes(there.map((one) => readTune(one.text)));
      const text = tuneText(change(now));
      const after = there.findLastIndex((one) => !owner.can(one.id)) + 1; // only one that is newer than those has the last word
      const [keeper] = there.slice(after);
      const put = (into) => owner.saveSubtitles(tuneName(id), text, into, "application/json");
      const file = await put(keeper?.id).catch((error) => {
        if (!keeper || !error.status) throw error;
        return put(); // it can't be changed after all
      });
      page.wrote(tuneName(id), file, text);
      for (const one of there) if (one.id !== file && owner.can(one.id)) await owner.trash(one.id).then(() => page.dropped([one.id]), console.error); // what it said is in the new one
    });
    last = mine.catch(() => {});
    return mine;
  }
  async function putCover(id, { picture, moving }) {
    const { cover, moves } = beatOf(id) ?? {};
    await owner.picture(coverName(id), await (await fetch(picture)).blob());
    if (moving) {
      const blob = await (await fetch(moving)).blob();
      await owner.upload(new File([blob], `${id}.cover.${blob.type.split("/")[1]}`, { type: blob.type }));
    }
    fresh.set(id, picture);
    freshMoves.set(id, moving || "");
    for (const old of [cover, moves]) if (old && owner.can(old.id)) await owner.trash(old.id).then(() => page.dropped([old.id]), console.error);
  }

  /* ---- beats on their way up ---- */
  const going = []; // { facts, take, file, row, project, projectRow, beat, picture, state, why }
  addEventListener("beforeunload", (event) => going.some((job) => job.state === "ends") && event.preventDefault());
  const rowsOf = (job) => [job.row, job.projectRow].filter(Boolean);
  const saysOf = (job) => {
    const stuck = rowsOf(job).find((row) => row.state === "failed");
    if (stuck || job.state === "failed") return stuck?.why ?? job.why;
    if (job.state === "ends" || !job.row) return "Nearly there";
    const row = rowsOf(job).find((one) => one.state !== "done") ?? job.row;
    return row.state === "waits" ? "Waiting for its turn" : row.part < 1 ? `${Math.floor(row.part * 100)}% of ${sizeText(row.file)}` : "Nearly there";
  };
  function drawGoing() {
    const place = $("going");
    if (!place) return;
    if (place.children.length !== going.length) place.innerHTML = going.map((job, i) => `<div class="sending up1"><img src="${safe(smallOf(job.shown))}" alt=""><div><strong>${safe(job.facts.title)}</strong><div class="line"><i></i></div><div class="tail"><span role="status"></span><button type="button" data-again="${i}">Try again</button><button type="button" data-drop="${i}">Leave it</button></div></div></div>`).join("");
    [...place.children].forEach((one, i) => {
      const job = going[i];
      const stuck = job.state === "failed" || rowsOf(job).some((row) => row.state === "failed");
      one.querySelector(".line i").style.transform = `scaleX(${job.row ? job.row.part : 1})`;
      one.querySelector("span").textContent = saysOf(job);
      for (const button of one.querySelectorAll("button")) button.hidden = !stuck;
      one.querySelector("[data-again]").onclick = () => sheets.signedIn(() => {
        const rows = rowsOf(job).filter((row) => row.state === "failed");
        if (rows.length) return rows.forEach(sheets.again);
        finish(job);
      });
      one.querySelector("[data-drop]").onclick = () => {
        going.splice(going.indexOf(job), 1);
        drawGoing();
      };
    });
  }
  function send(job) {
    going.unshift(job);
    if (job.id) return finish(job); // the sound is in Drive already
    const files = [typed(job.file), job.project].filter(Boolean);
    [job.row, job.projectRow] = sheets.putFiles(files, () => moved(job));
    moved(job);
  }
  function moved(job) {
    if (!going.includes(job)) return;
    drawGoing();
    if (!job.state && job.row && rowsOf(job).every((row) => row.state === "done")) finish(job);
  }
  async function finish(job) {
    job.state = "ends";
    drawGoing();
    const sounds = job.id ?? job.row.id;
    const id = job.beat ?? sounds;
    try {
      await changeTune(id, (now) => {
        const takes = now?.takes ?? [];
        return { ...now, ...(now && job.changes ? job.changes : job.facts), takes: takes.some((one) => one.id === sounds) ? takes : [...takes, { id: sounds, v: (takes.at(-1)?.v ?? 0) + 1, ...job.take }], ...(job.projectRow && { flp: job.projectRow.id }), gone: now?.gone?.filter((one) => one !== sounds) };
      });
      if (job.file) hold(sounds, job.file); // so that nothing comes back from Drive to be heard here
      if (job.picture) await putCover(id, job);
      const older = visitors.on && beatOf(id)?.takes.filter((one) => one.id !== sounds).at(-1);
      if (older && (await page.notesFor(older).catch(() => ({}))).open) await sheets.setOpen({ id: sounds }, true).catch(console.error);
    } catch (error) {
      console.error(error);
      Object.assign(job, { state: "failed", why: sheets.inWords(error) });
      return drawGoing();
    }
    going.splice(going.indexOf(job), 1);
    if (playing?.id !== id || sound.paused) chosen.delete(id);
    await page.reload().catch(console.error);
    const beat = beatOf(id);
    if (beat && playing?.id === id && sound.paused && sound.dataset.take !== takeOf(beat).id) load(beat);
    state();
    toast(beat && beat.takes.length > 1 ? `v${newest(beat).v} of ${beat.title} is in Tunes` : beat && group && beat.group !== group ? `It's in Tunes, under ${groupName(beat) || "All"}` : "It's in Tunes");
    if (page.shown() && !current) {
      scrollTo(0, 0);
      move(document.querySelector(`[data-beat="${id}"] .kind`), [{ transform: "scale(.6) rotate(-4deg)", opacity: 0 }, { transform: "none", opacity: 1 }], 620);
    }
  }

  /* ---- adding a beat ---- */
  async function hearFile(blob) {
    const [left, right] = await decode(blob);
    await breathe();
    return measure(left, right, RATE, breathe);
  }
  let taking = null; // the open sheet: what to do with files that come in
  const flpHtml = (name, on = false) => `<div class="stays"><b>${name ? safe(name) : "FL Studio project"}</b><p>${name ? "Stays on your PC. Everything on this page is open to anyone, so it only goes up if you say so." : "Drop the .flp in with the sound if friends should be able to open the project."}</p>${name ? `<label class="tick"><input type="checkbox" id="shares"${on ? " checked" : ""}> Let friends download the project</label>` : ""}</div>`;
  function addSheet(files = [], there = null) {
    let one = null; // { wave, long }
    let file = null;
    let photo; // a picture that came in with the sound
    let project = null;
    let over = false; // closed meanwhile
    let redraw = () => {};
    const sheet = openSheet(there ? "Move to Tunes" : "Add a beat", there ? '<div id="in"></div>' : '<div id="in"><div class="drop"><p class="wide"><strong>Drop your export here</strong></p><button type="button" class="pill w press" id="tchoose">Choose a sound</button><p>WAV, MP3 or FLAC. It keeps the quality you give it.</p></div><p>Anyone with your page can play and download what you put here.</p></div>');
    const box = sheet.querySelector("#in");
    page.onLeave(() => {
      over = true;
      taking = null;
    });
    sheet.unsaved = () => Boolean(one);
    if (!there) $("tchoose").onclick = () => askFiles({ accept: `${SOUNDS},image/*,.flp`, multiple: true }, (some) => taking?.(some));
    const waits = (name, text) => (box.innerHTML = `<div class="hearing"><div class="blank"><i></i><i></i><i></i></div><div><b>${safe(name)}</b><p role="status">${text}</p></div></div>`);
    async function hearIt(name, get) {
      one = null;
      waits(name, there ? `Getting the sound from Drive${sizeText(there) ? `, ${sizeText(there)}` : ""}` : "Reading the sound");
      let blob;
      try {
        blob = await get();
      } catch (error) {
        console.error(error);
        if (over) return;
        closeSheet();
        return toast("The sound didn't come. Google may be holding it back for a while");
      }
      if (over) return;
      if (there) waits(name, "Reading the sound");
      let heard;
      try {
        heard = await hearFile(blob);
      } catch (error) {
        console.error(error);
        if (over) return;
        closeSheet();
        return toast("This browser can't read that sound");
      }
      if (over) return;
      one = heard;
      ready(readName(name));
    }
    function ready(said) {
      const older = all().find((beat) => beat.title.toLowerCase() === said.title.toLowerCase());
      let to = older ?? null;
      const inside = () => {
        const draft = to ? { ...draftOf(to), ...(said.bpm && { bpm: said.bpm }), ...(said.key >= 0 && { key: said.key }) } : { title: said.title, bpm: said.bpm, key: said.key, ink: -1, plain: false, group: (page.shown() && group) || undefined };
        if (photo) Object.assign(draft, photo, { plain: false });
        const bars = () => `${clockText(one.long)}${draft.bpm ? `, about ${Math.round((one.long * draft.bpm) / 240)} bars` : ""}`;
        box.innerHTML = `<div class="hearing"><img alt="Its cover"><div><b></b><p></p></div></div><details class="recover"><summary>Change the cover</summary><div id="picker"></div></details>${older ? `<div class="pick where"><button type="button" data-to="old">v${newest(older).v + 1} of ${safe(older.title)}</button><button type="button" data-to="new">A new beat</button></div>` : ""}${fields(draft)}<p class="hint2">Tempo and key can stay empty. The page only knows them when they're in the file's name.</p><div id="projects"></div><div class="act"><button type="button" class="pill w press" id="puts">Put it in Tunes</button></div>`;
        const cover = () => {
          box.querySelector(".hearing img").src = largeOf(draft);
          box.querySelector(".hearing b").textContent = pictureOf(draft) ? "Your picture" : "A plain cover, until you pick a picture";
          box.querySelector(".hearing p").textContent = bars();
        };
        const projects = () => {
          if (!there) $("projects").innerHTML = flpHtml(project?.name, $("shares")?.checked);
        };
        cover();
        projects();
        picker($("picker"), draft, cover);
        redraw = () => {
          projects();
          if (photo && draft.picture !== photo.picture) {
            Object.assign(draft, photo, { plain: false });
            average(draft).then(() => $("picker") && picker($("picker"), draft, cover));
            cover();
          }
        };
        for (const button of box.querySelectorAll("[data-to]")) {
          button.setAttribute("aria-pressed", (button.dataset.to === "old") === Boolean(to));
          button.onclick = () => {
            to = button.dataset.to === "old" ? older : null;
            inside();
          };
        }
        watchFields((now) => {
          const other = now.key !== draft.key;
          Object.assign(draft, now);
          if (other) picker($("picker"), draft, cover);
          cover();
        });
        $("puts").onclick = () => {
          const twin = file && all().find((beat) => beat.takes.some((take) => take.name === file.name && take.size === file.size));
          if (twin) return toast(`That sound is in ${twin.title} already`);
          const job = { beat: to?.id, facts: factsIn(draft), changes: to && changesIn(draft, to), take: { long: one.long, wave: one.wave }, file, id: there?.id, project: $("shares")?.checked ? project : null, picture: draft.picture, moving: draft.moving, shown: { ...draft } };
          one = null;
          sheets.signedIn(() => {
            closeSheet();
            if (!page.shown() || current) page.go("?tunes");
            send(job);
          });
        };
      };
      inside();
    }
    taking = async (some) => {
      const flp = some.find((each) => /\.flp$/i.test(each.name));
      const image = some.find((each) => each.type.startsWith("image/"));
      const sounds = some.filter(isSound);
      if (sounds.length > 1) toast("One at a time. This is the first one");
      if (flp) project = flp;
      if (image) await readPicture(image).then((data) => (photo = data), (error) => (console.error(error), toast(noPicture(error, image))));
      if (over) return;
      if (sounds.length && !there) {
        file = sounds[0];
        return hearIt(file.name, async () => file);
      }
      redraw();
      if (!file && !there && (flp || image)) toast("Now the sound that goes with it");
      else if (!flp && !image) toast("That isn't a sound this page knows");
    };
    if (there) hearIt(there.name, () => wholeOf({ id: there.id, size: Number(there.size) }));
    else if (files.length) taking(files);
  }
  function takes(files) {
    if (!owner.known() || files.some((file) => file.type.startsWith("video/"))) return false;
    if (taking && $("in")) {
      taking(files);
      return true;
    }
    if (!page.shown() || !files.some((file) => isSound(file) || /\.flp$/i.test(file.name))) return false;
    page.leave(() => sheets.signedIn(() => addSheet(files))); // what was typed in another sheet is asked about first
    return true;
  }

  /* ---- changing one ---- */
  function coverSheet() {
    const beat = current;
    const draft = draftOf(beat);
    const sheet = openSheet("Cover", '<div class="shown"><img alt="The cover"></div><div id="picker"></div><p class="note bad" role="alert"></p><div class="act"><button type="button" class="pill w press" id="tdone">Save</button></div>');
    const same = () => !draft.picture && draft.ink === beat.ink && draft.plain === beat.plain;
    sheet.unsaved = () => !same();
    const show = () => (sheet.querySelector(".shown img").src = largeOf(draft));
    picker($("picker"), draft, show);
    show();
    $("tdone").onclick = () => (same() ? closeSheet() : save(sheet, $("tdone"), beat, draft));
  }
  async function save(sheet, button, beat, draft, steps = [], then = () => {}) {
    const { id } = beat;
    button.disabled = sheet.saving = true;
    button.textContent = "Saving";
    sheet.querySelector("[role=alert]").textContent = "";
    try {
      const changes = changesIn(draft, beat);
      if (Object.keys(changes).length) await changeTune(id, (now) => ({ ...now, ...(now ? changes : factsIn(draft)) }));
      if (draft.picture) await putCover(id, draft);
      for (const step of steps) await step();
      sheet.saving = false;
      await page.reload();
      then();
      if (sheet.isConnected) closeSheet();
      toast("Saved");
    } catch (error) {
      console.error(error);
      sheet.saving = false;
      if (!sheet.isConnected) return toast(sheets.inWords(error));
      sheet.querySelector("[role=alert]").textContent = sheets.inWords(error);
      button.textContent = "Save";
      button.disabled = false;
    }
  }
  /* ---- another sound in the place of one ----
     The version keeps its number, its day and its comments, and the beat its link. The old sound goes last. */
  async function putSwap(beat, take, swap, says) {
    const awake = await navigator.wakeLock?.request("screen").catch(() => undefined);
    try {
      swap.id ??= await owner.upload(typed(swap.file), (part) => says(`${Math.floor(part * 100)}% of ${sizeText(swap.file)}`));
      says("Nearly there");
      const old = await sheets.saveNotes(take, (now) => now);
      if (old.open) await visitors.move(take.id, swap.id).catch(console.error); // the sound doesn't wait for that server
      if (old.note || old.comments.length || old.open) await sheets.saveNotes({ id: swap.id }, (now) => changeNotes(now, { comments: [] }, old));
      await changeTune(beat.id, (now) => {
        if (!now.takes.some(({ id }) => id === take.id)) throw Object.assign(new Error("This version was deleted on another device."), { plain: true });
        return {
          ...now,
          takes: now.takes.map((one) => (one.id === take.id ? { id: swap.id, v: one.v, long: swap.long, wave: swap.wave, made: take.made } : one)),
          ...(!owner.can(take.id) && { gone: [...(now.gone ?? []), take.id] }), // or it would turn up under Files
        };
      });
    } finally {
      awake?.release().catch(() => {});
    }
    swap.done = true;
    hold(swap.id, swap.file);
    const mine = [take.id, ...page.notesOf(take).map(({ id }) => id)].filter(owner.can);
    for (const id of mine) await owner.trash(id).then(() => page.dropped([id]), console.error); // the new one is in, so this can't spoil it
  }
  function goOn(beat, take, swap) {
    if (chosen.get(beat.id) === take.id) chosen.set(beat.id, swap.id);
    if (playing?.id === beat.id && sound.dataset.take === take.id) {
      const goes = !sound.paused;
      load(playing, Math.min(nowAt(), Math.max(0, swap.long - 0.2)));
      if (goes) start();
    }
    if (current?.id !== beat.id) return;
    fill();
    showNotes();
    state();
  }
  function editSheet() {
    const beat = current;
    const take = takeOf(beat);
    const draft = draftOf(beat);
    const before = tidyNotes({ comments });
    const wasOpen = opened;
    let project = null; // one that was chosen here
    const row = ({ at, text }) => `<div><input type="text" aria-label="Time" value="${clockText(at)}${at % 1 ? `.${Math.round((at % 1) * 10)}` : ""}"><input type="text" aria-label="Comment" value="${safe(text)}" maxlength="${COMMENT}"><button type="button" class="press" aria-label="Remove">${icon("x")}</button></div>`;
    const sheet = openSheet("Edit this beat", `<div class="hearing"><img alt="Cover"><div><b>Cover</b><p></p></div></div><details class="recover"><summary>Change the cover</summary><div id="picker"></div></details>${fields(beat)}${comments.length ? `<label>Comments${beat.takes.length > 1 ? ` on v${take.v}` : ""}</label><div class="talks">${comments.map(row).join("")}</div>` : ""}${sheets.openHtml(opened, true)}<div class="stays" id="swaps"><b></b><p role="status"></p><button type="button" class="out" id="swap">Swap the audio</button></div><div class="stays" id="flps"><b id="flpname"></b><p></p>${beat.project ? '<label class="tick"><input type="checkbox" id="shares" checked> Let friends download the project</label>' : '<button type="button" class="out" id="flpadd">Choose a project to share</button>'}</div><p class="note bad" role="alert"></p><div class="act"><button type="button" class="pill w press" id="keeps">Save</button><button type="button" class="pill press" id="tgone">Delete</button></div>`);
    const cover = () => {
      sheet.querySelector(".hearing img").src = largeOf(draft);
      sheet.querySelector(".hearing p").textContent = pictureOf(draft) ? "Your own picture." : "Plain, with the title on it.";
    };
    const says = () => {
      $("flpname").textContent = project?.name ?? beat.project?.name ?? "FL Studio project";
      sheet.querySelector("#flps p").textContent = project ? "It goes up when you save, and anyone can download it." : beat.project ? "It's on your page, and anyone can download it." : "It isn't on your page. Everything here is open to anyone, so it only goes up if you say so.";
    };
    cover();
    says();
    picker($("picker"), draft, cover);
    let swap = null;
    let hearing = 0;
    const soundSays = (text) => {
      const [name, about] = $("swaps").children;
      name.textContent = swap?.file.name ?? (take.name || "The sound");
      about.textContent = text ?? (swap ? `${clockText(swap.long)}, ${sizeText(swap.file)}${isLossless(swap.file) ? ", lossless" : ""}. It takes the place of ${beat.takes.length > 1 ? `v${take.v}` : "the sound"} when you save, and the comments stay.` : [take.long && clockText(take.long), sizeText(take), isLossless(take) && "lossless"].filter(Boolean).join(", "));
      $("swap").textContent = swap ? "Choose another sound" : "Swap the audio";
    };
    soundSays();
    page.onLeave(() => {
      hearing = -1;
      if (swap?.id && !swap.done && !sheet.saving) owner.trash(swap.id).then(() => page.dropped([swap.id]), console.error); // it went up, but wasn't saved
    });
    $("swap").onclick = () => askFiles({ accept: SOUNDS }, async ([file]) => {
      if (!isSound(file)) return soundSays("That isn't a sound this page knows. WAV, MP3 or FLAC will do.");
      if (file.name === take.name && file.size === take.size) return soundSays("That is the sound it has already.");
      const mine = ++hearing;
      $("keeps").disabled = true;
      soundSays(`Reading ${file.name}`);
      const heard = await hearFile(file).catch((error) => (console.error(error), null));
      if (mine !== hearing) return;
      $("keeps").disabled = false;
      if (!heard) return soundSays("This browser can't read that sound.");
      swap = { file, ...heard };
      soundSays();
    });
    let changed = false;
    sheet.addEventListener("input", () => (changed = true));
    sheet.unsaved = () => changed || Boolean(swap || project || draft.picture) || draft.ink !== beat.ink || draft.plain !== beat.plain || draft.bpm !== beat.bpm || draft.group !== beat.group;
    watchFields((now) => {
      const other = now.key !== draft.key;
      Object.assign(draft, now);
      if (other) picker($("picker"), draft, cover);
      cover();
    });
    const talks = sheet.querySelector(".talks");
    if (talks) talks.onclick = (event) => {
      if (!event.target.closest("button")) return;
      event.target.closest(".talks>div").remove();
      changed = true;
    };
    if ($("flpadd")) $("flpadd").onclick = () => askFiles({ accept: ".flp" }, ([file]) => {
      if (!/\.flp$/i.test(file.name)) return toast("That isn't an FL Studio project");
      project = file;
      says();
    });
    $("tgone").onclick = () => page.leave(() => deleteSheet(beat, take));
    $("keeps").onclick = () => {
      const now = [...sheet.querySelectorAll(".talks>div")].map((one) => ({ at: secondsOf(one.children[0].value), text: one.children[1].value }));
      if (now.some((one) => !(one.at >= 0))) return void (sheet.querySelector("[role=alert]").textContent = "Write the time of a comment like 0:07.");
      const next = tidyNotes({ comments: now });
      const steps = [];
      if (JSON.stringify(next) !== JSON.stringify(before)) steps.push(() => sheets.saveNotes(take, (there) => changeNotes(there, { ...before, note: there.note }, { ...next, note: there.note })));
      if (project) steps.push(async () => {
        const id = await owner.upload(project);
        await changeTune(beat.id, (there) => ({ ...there, flp: id }));
      });
      if (beat.project && !$("shares").checked) steps.push(async () => {
        await changeTune(beat.id, (there) => ({ ...there, flp: undefined }));
        if (owner.can(beat.project.id)) await owner.trash(beat.project.id);
        page.dropped([beat.project.id]);
      });
      if (swap) steps.push(() => {
        $("swap").hidden = true;
        return putSwap(beat, take, swap, soundSays).catch((error) => {
          if ($("swap")) $("swap").hidden = false;
          if (sheet.isConnected) soundSays();
          throw error;
        });
      });
      const wanted = $("public")?.checked ?? wasOpen; // for all versions of the beat
      if (wanted !== wasOpen) steps.push(async () => {
        for (const { id } of beat.takes) await sheets.setOpen({ id: swap && id === take.id ? swap.id : id }, wanted);
      });
      save(sheet, $("keeps"), beat, draft, steps, () => swap && goOn(beat, take, swap));
    };
  }
  function deleteSheet(beat, take) {
    const many = beat.takes.length > 1;
    const byHand = beat.takes.some(({ id }) => !owner.can(id));
    const sheet = openSheet(`Delete "${beat.title}"?`, `<p>${many ? `That is ${beat.takes.length} versions. ` : ""}It leaves your page now, and links to it stop working. It stays in your Google Drive trash for 30 days, so you can still get it back.</p>${byHand ? '<p class="note bad">A sound that came into your Drive another way can\'t be deleted from here. It leaves this beat, and stays in your Drive until you delete it there.</p>' : ""}<p class="note bad" role="alert"></p><div class="act"><button type="button" class="pill w press" id="tkeep">Keep it</button>${many ? `<button type="button" class="pill press" id="tone">Delete only v${take.v}</button>` : ""}<button type="button" class="pill press" id="tall">${many ? "Delete all" : "Delete"}</button></div>`);
    $("tkeep").onclick = closeSheet;
    const go = (work) => async () => {
      for (const button of sheet.querySelectorAll(".act button")) button.disabled = true;
      sheet.saving = true;
      try {
        await work();
        sheet.saving = false;
        if (sheet.isConnected) closeSheet();
        toast(byHand ? "It's out of Tunes" : "Moved to your Drive trash");
      } catch (error) {
        console.error(error);
        sheet.saving = false;
        if (!sheet.isConnected) return toast(sheets.inWords(error));
        sheet.querySelector("[role=alert]").textContent = sheets.inWords(error);
        for (const button of sheet.querySelectorAll(".act button")) button.disabled = false;
      }
      await page.reload().catch(console.error);
    };
    const closing = async (takes) => {
      if (!visitors.on) return;
      for (const one of takes) if ((await page.notesFor(one).catch(() => ({}))).open) visitors.open(one.id, false, true).catch(console.error); // what visitors wrote goes when Drive empties its trash
    };
    const trash = async (ids) => {
      const mine = ids.filter((id) => id && owner.can(id));
      for (const id of mine) await owner.trash(id);
      page.dropped(mine);
    };
    const silence = () => {
      if (playing?.id !== beat.id) return;
      stop();
      sound.removeAttribute("src");
      playing = null;
    };
    const leave = (some) => (now) => ({ ...now, takes: now.takes.filter((one) => !some.includes(one.id)), gone: [...(now.gone ?? []), ...some.filter((id) => !owner.can(id))] });
    if (many) $("tone").onclick = go(async () => {
      await changeTune(beat.id, leave([take.id]));
      await closing([take]);
      await trash([take.id, ...page.notesOf(take).map(({ id }) => id)]);
      const played = playing?.id === beat.id && takeOf(playing).id === take.id;
      if (played) silence();
      chosen.delete(beat.id);
      if (current) page.go("?tunes");
    });
    $("tall").onclick = go(async () => {
      await closing(beat.takes);
      await trash([...beat.takes.flatMap((one) => [one.id, ...page.notesOf(one).map(({ id }) => id)]), beat.cover?.id, beat.moves?.id, beat.project?.id]);
      if (beat.files.every(owner.can)) await trash(beat.files);
      else await changeTune(beat.id, leave(beat.takes.map(({ id }) => id))); // its own file stays too, so a newer one says that it's over
      silence();
      chosen.delete(beat.id);
      if (current) page.go("?tunes");
    });
  }

  /* ---- buttons and keys ---- */
  for (const [id, name] of Object.entries({ tback: "back", tshare: "share", tedit: "edit", ttalk: "talk", tunsaid: "x", tland: "send", tloop: "loop", tsave: "down", tflp: "project", tprev: "prev", tnext: "next", mnext: "next", look: "picture", tplay: "play", tvol: "on" })) put($(id), name);
  $("tback").onclick = back;
  $("tshare").onclick = shareSheet;
  $("tedit").onclick = () => sheets.signedIn(editSheet);
  $("look").onclick = () => sheets.signedIn(coverSheet);
  $("tplay").onclick = () => hear(current);
  $("tprev").onclick = previous;
  $("tnext").onclick = () => step(1);
  const repeat = () => {
    looping = sound.loop = !looping;
    $("tloop").setAttribute("aria-pressed", looping);
  };
  $("tloop").onclick = repeat;
  $("ttalk").onclick = () => compose(true);
  $("ttalks").onclick = () => visitors.talkSheet({
    own: comments, theirs: theirs ?? [], jump: seek,
    gone(ids) {
      theirs = theirs?.filter(({ id }) => !ids.includes(id)) ?? null;
      showMarks();
    },
  });
  $("tunsaid").onclick = () => compose(false, true);
  $("twrite").onsubmit = (event) => {
    event.preventDefault();
    sendComment();
  };
  $("twrite").onkeydown = (event) => {
    event.stopPropagation(); // letters are words here, not the player's keys
    if (event.key === "Escape") compose(false);
  };
  $("mplay").onclick = () => hear(playing);
  $("mnext").onclick = () => step(1);
  $("tothe").onclick = () => {
    fromList = true;
    page.go(`?tune=${playing.id}`);
  };
  function key(event) {
    const name = event.key.toLowerCase();
    if (event.target.matches?.("input, textarea, select")) return false;
    if ((name === " " || name === "enter") && event.target.closest?.("button, a, summary")) return Boolean(current);
    if (!current && event.target.closest?.(".rowwave .wave") && /^arrow(left|right)$/.test(name)) {
      event.preventDefault();
      skipBars(name === "arrowright" ? 4 : -4);
      return true;
    }
    const act = (current ? { " ": () => hear(current), k: () => hear(current), arrowleft: () => skipBars(-4), arrowright: () => skipBars(4), arrowdown: () => step(1), arrowup: () => step(-1), l: repeat, c: () => !$("ttalk").hidden && compose(true), escape: back }
      : { " ": playing && page.shown() && (() => hear(playing)) })[name];
    if (!act) return Boolean(current);
    event.preventDefault();
    if (event.repeat && !/^arrow(left|right)$/.test(name)) return true; // held down it's still one press
    act();
    return true;
  }
  function renewed() {
    if (playing) playing = beatOf(playing.id) ?? playing;
    if (current) {
      const beat = beatOf(current.id);
      if (!beat) return page.go("?tunes");
      current = beat;
      fill();
      if (writing === null) showNotes(false);
    }
    state();
  }
  return { list, found, open, close, tint, key, renewed, add: () => sheets.signedIn(() => addSheet()), move: (file) => sheets.signedIn(() => addSheet([], file)), takes, holds: (id) => going.some((job) => rowsOf(job).some((row) => row.id === id)), hush, changed: () => current && fill() };
}

return { makeTunes };
})();

return in_tunes;
};
