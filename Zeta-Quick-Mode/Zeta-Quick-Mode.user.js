// ==UserScript==
// @name         Zeta Quick Mode
// @namespace    zeta-quick-mode
// @version      1.1.5
// @description  원버튼 순정 모드: 테마, 글자 크기 설정, 회색 워터마크, 프사 가리기, 텍스트 가리기 연동
// @match        https://zeta-ai.io/*
// @match        https://*.zeta-ai.io/*
// @match        https://frame.pingpong.ai/*
// @run-at       document-start
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_addValueChangeListener
// @grant        GM_registerMenuCommand
// @updateURL    https://raw.githubusercontent.com/ztcgh01/Userscript/main/Zeta-Quick-Mode/Zeta-Quick-Mode.user.js
// @downloadURL  https://raw.githubusercontent.com/ztcgh01/Userscript/main/Zeta-Quick-Mode/Zeta-Quick-Mode.user.js
// ==/UserScript==
(()=>{'use strict';
const D=document, frame=location.hostname==='frame.pingpong.ai', KEY='zeta-quick-mode-v1', ID='zeta-quick-mode-style';
if(!frame&&self!==top)return;
const defaults={on:false,theme:true,font:true,fontSize:15,watermark:true,avatar:true,avatarSize:0,textMask:true};
let state={...defaults,...GM_getValue(KEY,{})}, timer=0, style, button, panel, shadow;
const disabled=new Map();
const VERSION='1.1.5';
let frameStatus=null;
const THEME_OFF='data-zqm-theme-off', THEME_LOADER='data-zqm-theme-loader';
const themeOff=()=>!!(state.on&&state.theme);
let lastThemeOff=themeOff();
function syncThemeGate(){const root=D.documentElement;if(root&&root.hasAttribute(THEME_OFF)!==themeOff())root.toggleAttribute(THEME_OFF,themeOff());}
// A compatible loader reads THEME_OFF before fetching/executing its theme.

function avatarSizing(prefix, size, selector) {
  const attr='data-'+prefix+'-size', wrap=attr+'-wrap', id=prefix+'-size-style';
  let sheet=document.getElementById(id);
  const clear=()=>{document.querySelectorAll('['+attr+'],['+wrap+']').forEach(n=>{n.removeAttribute(attr);n.removeAttribute(wrap);});sheet?.remove();};
  if(!size){if(sheet)clear();return;}
  const chat='[role="log"], [data-sentry-component="ChatBubbleContainer"], .message-context-menu-trigger';
  for(const img of document.querySelectorAll('img')){
    if(!img.closest(chat)&&!img.parentElement?.parentElement?.querySelector(chat))continue;
    if(!img.matches(selector))continue;
    const r=img.getBoundingClientRect();if(!img.hasAttribute(attr)&&(r.width<14||r.width>100||r.height<14||r.height>100||Math.abs(r.width-r.height)>8))continue;
    const parent=img.parentElement, b=parent?.getBoundingClientRect();
    if(!img.hasAttribute(attr)&&b&&Math.abs(b.width-r.width)<=3&&Math.abs(b.height-r.height)<=3&&parent.children.length===1)parent.setAttribute(wrap,'');
    if(!img.hasAttribute(attr))img.setAttribute(attr,'');
  }
  if(!sheet){sheet=document.createElement('style');sheet.id=id;(document.head||document.documentElement).append(sheet);}
  const css='html:root:root:root ['+attr+'],html:root:root:root ['+wrap+']{width:'+size+'px!important;height:'+size+'px!important;min-width:'+size+'px!important;min-height:'+size+'px!important;max-width:'+size+'px!important;max-height:'+size+'px!important;flex-shrink:0!important;}';
  if(sheet.textContent!==css)sheet.textContent=css;
}

const avatarSize=()=>Math.max(0,Math.min(72,Math.round(Number(state.avatarSize)||0)));

const fontSize=()=>Math.min(40,Math.max(8,Number(state.fontSize)||15));
// Only disable recognisable user-theme styles; never disable Zeta's linked CSS.
const themeName=/(?:zeta-work-theme|(?:pastel|imessage|i-message|blue-jelly|theme-blue|current-theme|zeta-theme|chat-theme|custom-theme|theme-style|theme-css))/i;
const protect=/font.?tuner|pocket|screen.?fit|quick.mode|hide.profile|text.flip|watermark|toast|persona|next|emotion/i;
const themeNode=n=>{
  if(n.tagName!=='STYLE')return false;
  const name=[n.id,n.getAttribute('data-theme'),n.getAttribute('data-name'),n.getAttribute('data-chat-theme')].join(' ');
  if(protect.test(name))return false;
  if(n.hasAttribute('data-chat-theme')||n.hasAttribute('data-zeta-sms-style'))return true;
  if(themeName.test(name))return true;
  const css=n.textContent||'';
  return /!important/.test(css)&&/--ink-deep|--icon-blue|--zeta-theme|zeta-real-mobile|zeta-work-theme/.test(css);
};
// Match the actual Font Tuner v1.4.6 text targets. Override size only.
const fontTargets=[
  ...['ChatBubbleContainer','NarratorBubble','InfoBoxContentView','InfoBoxExpandedContent','InfoBoxContent'].flatMap(name=>[
    `[data-sentry-component="${name}"]`, `[data-sentry-component="${name}"] *`,
    `[data-sentry-source-file="${name}.tsx"]`, `[data-sentry-source-file="${name}.tsx"] *`
  ]),
  '[role="log"] .chat:not(textarea)',
  '[role="log"] .chat:not(textarea) *:not(svg):not(path):not(button)',
  '.message-context-menu-trigger .chat','.message-context-menu-trigger .chat *:not(svg):not(path):not(button)',
  '[data-testid="composer-input-box"] textarea','[data-testid="chat-bottom-dock"] textarea',
  'textarea[aria-label="내용 입력하기"]','textarea[name="message"]','textarea[testid="chat-message-input"]','textarea[data-testid="chat-message-input"]'
];
// Capture-mode Korean word wrapping. Emergency breaks only for tokens too wide to fit.
const wrapRoots=[
  '[role="log"] .chat:not(textarea)',
  '.message-context-menu-trigger .chat:not(textarea)',
  ...['ChatBubbleContainer','NarratorBubble','InfoBoxContentView','InfoBoxExpandedContent','InfoBoxContent'].flatMap(name=>[
    `[data-sentry-component="${name}"]`, `[data-sentry-source-file="${name}.tsx"]`
  ])
];
const wrapCSS=wrapRoots.flatMap(s=>[
  'html:root:root:root '+s,
  'html:root:root:root '+s+' :is(p,span,em,i,strong,b,a,li,blockquote,div):not(pre *):not(code *):not([contenteditable] *)'
]).join(',')+'{word-break:keep-all!important;overflow-wrap:anywhere!important;}'
+wrapRoots.map(s=>'html:root:root:root '+s).join(',')+'{min-width:0!important;}';
const avatar='img[class*="avatar" i],img[class*="profile" i],[class*="avatar" i] img,[class*="profile-image" i] img,[data-testid*="avatar" i] img,[data-testid*="profile" i] img,img[alt*="avatar" i],img[alt*="profile" i],img[alt*="프로필"],img[alt*="프사"],img.rounded-full,[class*="avatar" i][style*="background-image"],img[data-zqm-avatar]';
const wm='[data-testid*="watermark" i],[data-sentry-component*="watermark" i],[class*="watermark" i],img[src*="watermark" i],svg[aria-label*="watermark" i],img[alt*="watermark" i],[data-zqm-watermark]';
// Compatibility for legacy themes: observe only their known marker and recover exact
// prior DOM nodes from MutationRecords, never fabricate quotation/bracket characters.
const SMS_MARK='span.zeta-sms[data-zeta-sms="1"]';
const MESSAGE_ROOT='[class*="bg-bubble-user"],.self-end[class*="rounded-l-xl"],[class*="bg-gray-sub1"],.self-start[class*="bg-white"],.self-start[class*="bg-gray"]';
let smsUndoCount=0, smsObserver=null;
const cleanedSms=new WeakSet();
function stopLegacyTheme(){
 if(!themeOff())return;
 // Some theme loaders expose their cleanup callbacks in the shared page window.
 const worlds=[window];try{if(window.wrappedJSObject&&window.wrappedJSObject!==window)worlds.push(window.wrappedJSObject);}catch{}
 for(const w of worlds){
  try{const api=w.__zetaSms;if(api&&typeof api.destroy==='function'&&!cleanedSms.has(api)){api.destroy();cleanedSms.add(api);}}catch{}
  try{const registry=w.__ZETA_THEME_REGISTRY__;if(Array.isArray(registry)&&registry.length){for(const stop of registry.slice())if(typeof stop==='function')try{stop();}catch{};registry.length=0;}}catch{}
 }
}
function undoLegacySms(records){
 if(!themeOff())return;
 const roots=new Map();
 for(let i=0;i<records.length;i++){
  const r=records[i];if(r.type!=='childList')continue;
  for(const node of r.addedNodes){
   if(node.nodeType!==1||!node.matches(SMS_MARK)||!node.isConnected)continue;
   const root=node.closest(MESSAGE_ROOT);
   if(root&&root!==node){if(!roots.has(root))roots.set(root,[]);roots.get(root).push(node);}
  }
 }
 if(!roots.size)return;
 const used=new Set();
 for(const [root,markers] of roots){
  if(!root.isConnected)continue;
  const scope=new Set([root]);
  const inScope=n=>root.contains(n)||[...scope].some(s=>s===n||(s.nodeType===1&&s.contains(n)));
  // Include nodes detached by Range.deleteContents so their original text is restored too.
  let expanded=true;
  while(expanded){expanded=false;for(const r of records)if(r.type==='childList'&&inScope(r.target))for(const n of r.removedNodes)if(!scope.has(n)){scope.add(n);expanded=true;}}
  const relevant=records.map((r,i)=>({r,i})).filter(({r,i})=>!used.has(i)&&(r.type==='childList'||r.type==='characterData')&&inScope(r.target));
  const first=relevant.findIndex(({r})=>r.type==='characterData'?/[\[>]/.test(r.oldValue||''):Array.from(r.removedNodes).some(n=>/[\[>]/.test(n.textContent||'')));
  if(first<0)continue; // No recorded original marker: cannot recover safely.
  const changes=relevant.slice(first);
  if(!changes.some(({r})=>r.type==='childList'&&Array.from(r.addedNodes).some(n=>markers.includes(n))))continue;
  try{
   for(const {r,i} of changes.reverse()){
    if(r.type==='characterData'){r.target.data=r.oldValue;used.add(i);continue;}
    for(const n of r.addedNodes)if(n.parentNode===r.target)r.target.removeChild(n);
    const anchor=r.nextSibling?.parentNode===r.target?r.nextSibling:r.previousSibling?.parentNode===r.target?r.previousSibling.nextSibling:null;
    for(const n of r.removedNodes)if(n.parentNode!==r.target)r.target.insertBefore(n,anchor);
    used.add(i);
   }
   if(markers.every(n=>!n.isConnected))smsUndoCount+=markers.length;
  }catch(e){console.warn('[Quick Mode] Theme mutation rollback incomplete',e);}
 }
}
function updateSmsObserver(){
 if(themeOff()&&!smsObserver){smsObserver=new MutationObserver(undoLegacySms);smsObserver.observe(D.documentElement,{subtree:true,childList:true,characterData:true,characterDataOldValue:true});}
 else if(!themeOff()&&smsObserver){smsObserver.disconnect();smsObserver=null;}
}
function scan(){if(!D.documentElement)return;syncThemeGate();updateSmsObserver();stopLegacyTheme();const active=state.on;
 const legacyThemeOff=themeOff(); // Also catch independently installed/older theme scripts.
 if(!frame){const root=D.documentElement;const want=!!(active&&state.textMask);if(root.hasAttribute("data-zqm-text-mask")!==want)root.toggleAttribute("data-zqm-text-mask",want);}
 for(const [n,old] of disabled){if(!legacyThemeOff||!n.isConnected||!themeNode(n)){if(n.sheet)n.sheet.disabled=old;disabled.delete(n);}}
 if(legacyThemeOff)for(const n of D.querySelectorAll('style')){if(n.id===ID||!themeNode(n)||!n.sheet)continue;if(!disabled.has(n))disabled.set(n,n.sheet.disabled);if(!n.sheet.disabled)n.sheet.disabled=true;}
 if(active&&(state.avatar||avatarSize())&&D.body)for(const img of D.querySelectorAll('img:not([data-zqm-avatar])')){if(img.closest('#zeta-quick-mode-panel'))continue;const p=img.parentElement;const cls=String(img.className)+' '+String(p?.className);if(!/rounded-full|avatar|profile/i.test(cls))continue;const r=img.getBoundingClientRect();if(r.width>=14&&r.width<=180&&r.height>=14&&r.height<=180&&Math.max(r.width,r.height)/Math.min(r.width,r.height)<1.35)img.setAttribute('data-zqm-avatar','');}
 if(!active||(!state.avatar&&!avatarSize()))D.querySelectorAll('[data-zqm-avatar]').forEach(n=>n.removeAttribute('data-zqm-avatar'));
 if(active&&state.watermark)for(const n of D.querySelectorAll('img[alt],svg[aria-label],[data-testid],[data-sentry-component]')){const s=[n.getAttribute('alt'),n.getAttribute('aria-label'),n.getAttribute('data-testid'),n.getAttribute('data-sentry-component')].join(' ');if(/watermark|워터마크/i.test(s))n.setAttribute('data-zqm-watermark','');}
 if(!active||!state.watermark)D.querySelectorAll('[data-zqm-watermark]').forEach(n=>n.removeAttribute('data-zqm-watermark'));
 const resize=!!(active&&avatarSize());
 if(D.documentElement.hasAttribute('data-zeta-quick-avatar-size')!==resize)D.documentElement.toggleAttribute('data-zeta-quick-avatar-size',resize);
 D.documentElement.removeAttribute('data-zeta-quick-native-layout');
 D.querySelectorAll('[data-zeta-qm-size-row]').forEach(n=>n.removeAttribute('data-zeta-qm-size-row'));
 avatarSizing('zeta-qm',active?avatarSize():0,avatar);
 if(active){if(!style){style=D.createElement('style');style.id=ID;}let css=state.theme?wrapCSS:'';if(state.font)css+=fontTargets.map(s=>'html:root:root:root '+s).join(',')+'{font-size:'+fontSize()+'px!important;}';if(state.avatar)css+=avatar+'{visibility:hidden!important;}';if(state.watermark)css+=wm+'{filter:grayscale(1)!important;}';if(style.textContent!==css)style.textContent=css;if(!style.isConnected)(D.head||D.documentElement).append(style);}else style?.remove();
 reportFrame();renderStatus();
}
function ownStatus(){
 const root=D.documentElement;
 return {version:VERSION,themeLoader:root?.hasAttribute(THEME_LOADER)?(root.getAttribute(THEME_LOADER)||'1.1.0'):'미감지',gate:root?.hasAttribute(THEME_OFF)||false,converted:!!D.querySelector('[data-zeta-sms],.zeta-sms'),restored:smsUndoCount,fontTuner:!!D.getElementById('fontTunerAppliedStyle')};
}
function statusLabel(s){return !s?'미수신':'테마 '+s.themeLoader+' · 차단 '+(s.gate?'ON':'OFF')+' · 문자 변환 '+(s.converted?'감지':'없음')+(s.restored?' · 원문 복원 '+s.restored+'회':'')+' · 폰트튜너 '+(s.fontTuner?'감지':'미감지');}
function renderStatus(){if(shadow){const el=shadow.querySelector('#qzm-status');if(el)el.textContent='본체 v'+VERSION+'\n페이지: '+statusLabel(ownStatus())+'\n채팅 프레임: '+statusLabel(frameStatus);}}
function reportFrame(){
 if(!frame)return;
 try{const host=new URL(new URLSearchParams(location.hash.slice(1)).get('host')||D.referrer).origin;if(/^https:\/\/([a-z0-9-]+\.)*zeta-ai\.io$/i.test(host))window.parent.postMessage({channel:'zqm-status-v1',status:ownStatus()},host);}catch{}
}
if(!frame)addEventListener('message',e=>{
 if(e.origin!=='https://frame.pingpong.ai'||e.data?.channel!=='zqm-status-v1'||!Array.from(D.querySelectorAll('iframe')).some(n=>n.contentWindow===e.source))return;
 const s=e.data.status;if(!s||typeof s.version!=='string'||typeof s.themeLoader!=='string')return;
 frameStatus={version:s.version.slice(0,30),themeLoader:s.themeLoader.slice(0,30),gate:!!s.gate,converted:!!s.converted,restored:Math.max(0,Number(s.restored)||0),fontTuner:!!s.fontTuner};renderStatus();
});
function schedule(){if(timer)return;timer=setTimeout(()=>{timer=0;scan();},150);}
function render(){renderStatus();if(button){button.textContent='📸';button.setAttribute('aria-pressed',String(state.on));button.style.setProperty('border-color',state.on?'#27834d':'#aaa','important');}if(shadow)for(const e of shadow.querySelectorAll('input[data-key]'))e.checked=!!state[e.dataset.key];if(shadow){const n=shadow.querySelector('#font-size');n.value=fontSize();n.disabled=!state.font;shadow.querySelector('#avatar-size').value=avatarSize();shadow.querySelectorAll('[data-step]').forEach(b=>b.disabled=!state.font);}}
function save(){const changed=lastThemeOff!==themeOff();lastThemeOff=themeOff();GM_setValue(KEY,state);scan();render();if(changed&&!frame)setTimeout(()=>location.reload(),200);}
GM_addValueChangeListener(KEY,(_k,_o,v)=>{state={...defaults,...v};lastThemeOff=themeOff();scan();render();});
function toggle(){state.on=!state.on;save();}
function settings(){if(frame)return;if(!panel){panel=D.createElement('div');panel.id='zeta-quick-mode-panel';panel.setAttribute('data-zeta-screen-ignore','');panel.style.cssText='position:fixed!important;inset:0!important;z-index:2147483647!important;display:block!important;';shadow=panel.attachShadow({mode:'open'});shadow.innerHTML=`<style>:host{all:initial} .back{position:absolute;inset:0;background:#0005;display:grid;place-items:center;font:14px system-ui;color:#111}.box{width:min(290px,85vw);background:white;border:1px solid #ccc;border-radius:16px;padding:16px;box-sizing:border-box;max-height:88vh;overflow:auto}header{display:flex;justify-content:space-between;align-items:center;font-weight:700}label{display:flex;justify-content:space-between;align-items:center;padding:12px 0;border-bottom:1px solid #eee}input{accent-color:#419765;width:18px;height:18px}button{background:white;color:#111;border:1px solid #bbb;border-radius:8px;padding:6px 10px;font:inherit}p{font-size:12px;color:#666;margin:12px 0}.done{width:100%}.size-row{display:flex;align-items:center;justify-content:flex-end;gap:6px;padding:8px 0;border-bottom:1px solid #eee}.size-row input{width:48px;height:30px;box-sizing:border-box;text-align:center;border:1px solid #bbb;border-radius:6px;color:#111;background:white;font:inherit}.size-row button{width:30px;height:30px;padding:0}.size-row button:disabled,.size-row input:disabled{opacity:.45}</style><div class="back"><div class="box"><header>원버튼 설정<button class="close">✕</button></header><p id="qzm-status" style="white-space:pre-line;overflow-wrap:anywhere"></p><label>커스텀 테마 OFF<input type="checkbox" data-key="theme"></label><label>채팅 글자 크기<input type="checkbox" data-key="font"></label><div class="size-row"><button type="button" data-step="-1">−</button><input id="font-size" type="number" min="8" max="40" step="1" inputmode="numeric" aria-label="채팅 글자 크기"><button type="button" data-step="1">+</button><span>px</span></div><label>워터마크 회색 유지<input type="checkbox" data-key="watermark"></label><label>프로필 사진 가리기<input type="checkbox" data-key="avatar"></label><div class="size-row"><span>프사 크기</span><button type="button" id="avatar-minus">−</button><input id="avatar-size" type="number" min="0" max="72" step="1" inputmode="numeric" aria-label="프사 크기"><button type="button" id="avatar-plus">+</button><span>px</span></div><p>0 = 제타 기본 크기 · 14~72px 직접 설정 (가리기와 별개)</p><label>텍스트 가리기<input type="checkbox" data-key="textMask"></label><p>테마 OFF 전환 시 페이지가 새로고침됩니다.<br>선택한 기능만 원버튼 ON 시 적용됩니다.<br>텍스트 가리기는 기존 🐵 도구의 저장 규칙을 사용합니다. 연동 버전 설치 필요.</p><button class="done">저장 및 닫기</button></div></div>`;shadow.querySelectorAll('input[data-key]').forEach(e=>e.onchange=()=>{state[e.dataset.key]=e.checked;save();});const sizeInput=shadow.querySelector('#font-size');const setSize=v=>{state.fontSize=Math.min(40,Math.max(8,Math.round(Number(v)||15)));save();};sizeInput.onchange=()=>setSize(sizeInput.value);shadow.querySelectorAll('[data-step]').forEach(b=>b.onclick=()=>setSize(fontSize()+Number(b.dataset.step)));const setAvatar=v=>{const n=Math.round(Number(v)||0);state.avatarSize=n<=0?0:Math.max(14,Math.min(72,n));save();};shadow.querySelector('#avatar-size').onchange=e=>setAvatar(e.target.value);shadow.querySelector('#avatar-minus').onclick=()=>setAvatar(avatarSize()<=14?0:avatarSize()-1);shadow.querySelector('#avatar-plus').onclick=()=>setAvatar(avatarSize()?avatarSize()+1:27);const close=()=>panel.remove();shadow.querySelector('.close').onclick=close;shadow.querySelector('.done').onclick=close;shadow.querySelector('.back').onclick=e=>{if(e.target===e.currentTarget)close();};}D.documentElement.append(panel);render();}
function ui(){if(frame||button)return;button=D.createElement('button');button.id='zeta-quick-mode-launcher';button.type='button';button.setAttribute('data-inpocket','true');button.setAttribute('data-zeta-screen-ignore','');button.setAttribute('aria-label','원버튼 순정 모드');button.title='원버튼 순정 모드 · 길게 눌러 설정';button.style.cssText='position:fixed!important;z-index:2147483646!important;right:12px;top:45%;width:32px!important;height:32px!important;min-width:32px!important;padding:0!important;border:1px solid #aaa!important;border-radius:50%!important;background:#fff!important;box-shadow:0 1px 5px #0002!important;font:20px system-ui!important;touch-action:none!important;display:grid;place-items:center;';let pos=GM_getValue(KEY+'-pos',null);const place=(x,y)=>{button.style.setProperty('left',Math.max(0,Math.min(innerWidth-32,x))+'px','important');button.style.setProperty('top',Math.max(0,Math.min(innerHeight-32,y))+'px','important');button.style.setProperty('right','auto','important');};if(pos)place(pos.x,pos.y);let start=null,hold=0,suppress=false;
// Toolbox forwards pointerdown/up without synthesizing click.
let forwarded=null,lastForwarded= -Infinity;
button.addEventListener('pointerdown',e=>{
 if(e.isTrusted||e.button!==0)return;
 if(forwarded)clearTimeout(forwarded.timer);
 const f={id:e.pointerId,long:false,timer:0}; forwarded=f;
 f.timer=setTimeout(()=>{if(forwarded===f){f.long=true;settings();}},540);
});
function finishForwarded(e,cancelled){
 if(e.isTrusted||!forwarded||forwarded.id!==e.pointerId)return;
 const f=forwarded;forwarded=null;clearTimeout(f.timer);
 lastForwarded=performance.now();
 if(!cancelled&&!f.long)toggle();
}
button.addEventListener('pointerup',e=>finishForwarded(e,false));
button.addEventListener('pointercancel',e=>finishForwarded(e,true));
button.addEventListener('pointerdown',e=>{if(!e.isTrusted||e.button!==0)return;suppress=false;const r=button.getBoundingClientRect();start={x:e.clientX,y:e.clientY,l:r.left,t:r.top,moved:false};hold=setTimeout(()=>{if(start&&!start.moved){suppress=true;settings();}},550);try{button.setPointerCapture(e.pointerId)}catch{}});button.addEventListener('pointermove',e=>{if(!e.isTrusted||!start)return;const dx=e.clientX-start.x,dy=e.clientY-start.y;if(Math.hypot(dx,dy)>7){clearTimeout(hold);start.moved=true;suppress=true;place(start.l+dx,start.t+dy);}});const end=e=>{if(!e.isTrusted)return;clearTimeout(hold);if(start?.moved){const r=button.getBoundingClientRect();GM_setValue(KEY+'-pos',{x:r.left,y:r.top});}start=null;};button.addEventListener('pointerup',end);button.addEventListener('pointercancel',end);button.addEventListener('click',e=>{if(!e.isTrusted || e.detail===0){if(!e.isTrusted&&(forwarded||performance.now()-lastForwarded<350))return;clearTimeout(hold);start=null;suppress=false;toggle();return;}if(suppress){suppress=false;return;}toggle();});button.addEventListener('contextmenu',e=>{e.preventDefault();clearTimeout(hold);suppress=!!e.isTrusted;settings();});addEventListener('resize',()=>{const r=button.getBoundingClientRect();if(r.width)place(r.left,r.top);});D.documentElement.append(button);render();GM_registerMenuCommand('원버튼 설정',settings);GM_registerMenuCommand('원버튼 ON/OFF',toggle);}
function boot(){syncThemeGate();ui();scan();new MutationObserver(records=>{if(!state.on)return;if(records.some(r=>r.target!==style&&!r.target.closest?.('#zeta-quick-mode-panel,#zeta-quick-mode-launcher')))schedule();}).observe(D.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['class','style','src','media','disabled','id','data-chat-theme','data-zeta-sms-style']});setInterval(()=>{if(!D.hidden){if(state.on)scan();else{reportFrame();renderStatus();}}},1200);}
if(D.documentElement)boot();else {const ready=new MutationObserver(()=>{if(D.documentElement){ready.disconnect();boot();}});ready.observe(D,{childList:true});}
})();
