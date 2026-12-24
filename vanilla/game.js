function E(t){if(typeof t!="string"||!/^\/(?!\/)[\w./-]*$/.test(t)||t.split("/").some(u=>u===".."||u==="."))throw new TypeError("Expected an absolute same-origin path");return t}function f(t){if(typeof t!="string"||!/^#[\da-f]{6}$/i.test(t))throw new TypeError("Expected a six-digit hex color");return t}function M(t){let{name:u,submit:B}=t,T=E(t.icon),W=f(t.accent??"#ffda6c"),z=f(t.panel??"#352641"),F=f(t.ink??"#24192d"),r,h;function y(o="menu",e=!1){h??=$(),h(o,e)}let v=o=>{if(!(o.target instanceof Element))return;let e=o.target.closest("button[data-player-feedback]");e&&!e.disabled&&y(e.dataset.playerFeedback||"menu",e.dataset.clock==="true")};document.addEventListener("click",v);function $(){r=document.createElement("div"),r.className="ph-no-capture ph-block";let o=r.attachShadow({mode:"open"});o.innerHTML=`
    <style>
      :host{all:initial}
      *{box-sizing:border-box}
      [hidden]{display:none!important}
      dialog{--accent:${W};color-scheme:dark;position:fixed;margin:auto;
        width:min(410px,calc(100vw - 28px - env(safe-area-inset-left) - env(safe-area-inset-right)));max-width:none;max-height:calc(100dvh - 28px - env(safe-area-inset-top) - env(safe-area-inset-bottom));
        overflow:auto;overscroll-behavior:contain;touch-action:pan-y;
        padding:clamp(16px,5vw,24px);color:#fff;background:${z};
        border:1px solid color-mix(in srgb,var(--accent) 62%,transparent);border-radius:var(--edge);
        box-shadow:0 9px 0 #070d2073,0 24px 70px #04071880,inset 0 1px #fff2;
        font:600 1rem/1.35 var(--body-font),system-ui;text-align:left}
      dialog::backdrop{background:rgb(4 9 21/.68);backdrop-filter:blur(4px)}
      header{display:flex;align-items:center;gap:12px;margin-bottom:18px}
      header img{width:48px;height:48px;border-radius:11px;box-shadow:0 2px 5px #0004}
      h2,p{margin:0}
      h2{font:var(--weight) 1.55rem/1.14 var(--heading-font),system-ui;letter-spacing:.01em}
      header p{color:var(--accent);font-size:.94rem;margin-bottom:3px}
      button,textarea{font:inherit;touch-action:manipulation}
      button,label{cursor:pointer}
      button{min-height:44px;appearance:none;color:inherit;border:none;padding:0;background:none}
      #close{align-self:flex-start; width:44px;flex:none;margin:-9px -9px 0 auto;font:400 1.8rem/1 system-ui;border-radius:50%}
      #close:hover{background:#ffffff16}
      fieldset{margin:0 0 16px;padding:4px;border:1px solid #ffffff38;background:#06102057;border-radius:12px;display:flex;min-width:0}
      fieldset label{flex:1;position:relative;text-align:center}
      input,legend{position:absolute;width:1px;height:1px;clip-path:inset(50%);overflow:hidden}
      label span{display:flex;justify-content:center;align-items:center;min-height:41px;gap:7px;border-radius:8px;color:#ffffffd9}
      label svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}
      input:checked+span{color:var(--accent);background:color-mix(in srgb,var(--accent) 15%,#ffffff06);box-shadow:inset 0 0 0 1px var(--accent)}
      input:focus-visible+span,textarea:focus-visible,button:focus-visible{outline:3px solid #fff;outline-offset:2px}
      textarea{display:block;resize:vertical;width:100%;min-height:6rem;height:clamp(6rem,18dvh,9rem);margin-top:7px;border:1px solid #ffffff58;
        padding:12px;border-radius:9px;color:#fff;background:#0308154d;font:500 1rem/1.4 system-ui,sans-serif;touch-action:pan-y;
        user-select:text;-webkit-user-select:text}
      textarea::placeholder{color:#ffffffa6}
      #note,#timer{font-size:.89rem;color:#ffffffce;margin-top:9px}
      #timer{color:var(--accent)}
      #error{font-size:.94rem;color:#ffccc5;margin-top:10px}
      .action{margin-top:17px;width:100%;background:var(--accent);border-radius:min(var(--edge),12px);box-shadow:0 3px #0004;
        color:${F};font-weight:800;line-height:1.15;min-height:46px}
      .action:hover{filter:brightness(1.06)}
      .action:disabled{cursor:wait;opacity:.8}
      #received p{font-size:1.1rem}
      @media(max-height:490px){dialog{padding:14px 18px}header,fieldset{margin-bottom:10px}header img{width:40px;height:40px}.action{margin-top:10px}textarea{height:5rem;min-height:4rem}}
      @media(max-width:355px){label svg{display:none}header img{width:38px;height:38px}h2{font-size:1.32rem}}
    </style>
    <dialog aria-labelledby="title" aria-describedby="game">
      <header><img src="${T}" alt=""><div><p id="game"></p><h2 id="title">Send feedback</h2></div>
        <button id="close" type="button" aria-label="Close feedback">\xD7</button></header>
      <form>
        <fieldset><legend>What would you like to share?</legend>
          <label><input type="radio" name="category" value="Feedback" checked autofocus><span>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 18H4l-1 3V6q0-3 3-3h12q3 0 3 3v9q0 3-3 3H8Z M7 8h10 M7 13h6"/></svg>Feedback</span></label>
          <label><input type="radio" name="category" value="Bug report"><span>
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="15" rx="6"/><path d="M8 3l2 3m6-3-2 3M6 11 3 9m3 6H2m5 3-3 3m14-10 3-2m-3 6h4m-5 3 3 3m-14-9h12m-6 0v9"/></svg>Bug report</span></label>
        </fieldset>
        <label for="message">Your message</label>
        <textarea id="message" class="ph-no-capture" required maxlength="2000" dir="auto" autocomplete="off" aria-describedby="note error"></textarea>
        <p id="note"></p><p id="timer" hidden>Game timers keep running.</p>
        <p id="error" role="alert" hidden></p>
        <button type="submit" id="send" class="action">Send feedback</button>
      </form>
      <section id="received" hidden><p role="status">Thanks for helping us improve the game.</p><button type="button" id="done" class="action">Done</button></section>
    </dialog>`,document.body.append(r);let e=n=>o.querySelector(n);e("#game").textContent=u,r.style.setProperty("--body-font",t.font??"system-ui"),r.style.setProperty("--heading-font",t.headingFont??t.font??"system-ui"),r.style.setProperty("--edge",(t.edge??16)+"px"),r.style.setProperty("--weight",String(t.headingWeight??700));let l=e("dialog"),a=e("form"),c=e("textarea"),w=e("#send"),p=e("#error"),s=!1,k="menu",S=!1,i=null,m=()=>a.elements.namedItem("category").value;function g(){let n=m()==="Bug report";c.placeholder=n?"What were you trying to do? What happened instead?":"What did you enjoy? What would you change?",e("#note").textContent=(n?"Includes your game mode, screen orientation and whether you\u2019re using the app.":"Includes the game and where you opened this form.")+" Please leave out personal details.",w.textContent=s?"Sending\u2026":n?"Send report":"Send feedback",e("#timer").hidden=!S}function P(n){s=n,e("fieldset").disabled=c.readOnly=w.disabled=s,g()}function x(n){p.textContent=n,p.hidden=!1}a.addEventListener("input",()=>{p.hidden=!0,g()});for(let n of["keydown","keyup","keypress","pointerdown","pointerup","touchstart","touchend","click"])l.addEventListener(n,d=>d.stopPropagation());return e("#close").onclick=e("#done").onclick=()=>l.close(),a.onsubmit=async n=>{if(n.preventDefault(),s)return;let d=c.value.trim();if(!d){x("Write a message first."),c.focus();return}P(!0),p.hidden=!0;try{(!i||i.type!==m()||i.message!==d)&&(i={id:crypto.randomUUID(),message:d,context:k,...m()==="Bug report"?{type:"Bug report",screen:innerWidth>innerHeight?"landscape":"portrait",installed:matchMedia("(display-mode: standalone)").matches||navigator.standalone===!0}:{type:"Feedback"}});let C=await B(i);if(C!==200){x(C===429?"Please wait a moment before trying again.":"Couldn\u2019t send. Your message is here. Please try again.");return}i=null,a.reset(),a.hidden=!0,e("#title").textContent="Message sent",e("#received").hidden=!1,l.open&&e("#done").focus({preventScroll:!0})}catch{x("Couldn\u2019t send. Check your connection and try again.")}finally{P(!1)}},(n,d)=>{l.open||(!s&&!c.value.trim()&&(k=n,i=null,p.hidden=!0),S=d,a.hidden&&(a.hidden=!1,e("#received").hidden=!0,e("#title").textContent="Send feedback"),g(),l.showModal(),s||e("input:checked").focus({preventScroll:!0}))}}return{open:y,destroy(){document.removeEventListener("click",v),r?.shadowRoot?.querySelector("dialog")?.close(),r?.remove(),h=void 0}}}M({name:"Starlight",icon:new URL("star-192.png",document.baseURI).pathname,panel:"#142844",accent:"#f5d971",submit:()=>200});var b=0,L=document.querySelector("#score");function q(){L.textContent=b+(b===1?" star collected":" stars collected")}q();document.querySelector("#collect").onclick=()=>{b++,q()};
