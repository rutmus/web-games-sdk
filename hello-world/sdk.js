/*! Web Games SDK v0.4.0 | MIT */
"use strict";
var WebGamesSDK = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // src/index.ts
  var index_exports = {};
  __export(index_exports, {
    RoomError: () => RoomError,
    createAudio: () => createAudio,
    createGame: () => createGame,
    createMetrics: () => createMetrics,
    createStorage: () => createStorage,
    gameLink: () => gameLink,
    guestId: () => guestId,
    mountFeedback: () => mountFeedback,
    mountInstaller: () => mountInstaller,
    mountViewport: () => mountViewport,
    roomClient: () => roomClient,
    submitTo: () => submitTo,
    supportLink: () => supportLink,
    watchErrors: () => watchErrors
  });

  // src/viewport.ts
  function mountViewport(root = document.documentElement) {
    const viewport = window.visualViewport;
    const prevHeight = root.style.getPropertyValue?.("--game-height") ?? "";
    const prevTop = root.style.getPropertyValue?.("--game-top") ?? "";
    let frame = 0;
    function measure() {
      frame = 0;
      if (viewport && Math.abs(viewport.scale - 1) > 0.01) return;
      const height = viewport?.height || window.innerHeight || root.clientHeight;
      if (!(height > 0)) return;
      root.style.setProperty("--game-height", Math.floor(height) + "px");
      root.style.setProperty("--game-top", Math.floor(Math.max(0, viewport?.offsetTop || 0)) + "px");
    }
    function update() {
      if (!frame) frame = window.requestAnimationFrame(measure);
    }
    const bindings = [
      [window, ["resize", "orientationchange", "pageshow", "focus"]],
      [document, ["visibilitychange", "fullscreenchange"]]
    ];
    if (viewport) bindings.push([viewport, ["resize", "scroll"]]);
    measure();
    for (const [target, events] of bindings)
      for (const event of events) target.addEventListener(event, update);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      for (const [target, events] of bindings)
        for (const event of events) target.removeEventListener(event, update);
      root.style.setProperty("--game-height", prevHeight);
      root.style.setProperty("--game-top", prevTop);
    };
  }

  // src/options.ts
  function localPath(path) {
    if (typeof path !== "string" || !/^\/(?!\/)[\w./-]*$/.test(path) || path.split("/").some((s) => s === ".." || s === "."))
      throw new TypeError("Expected an absolute same-origin path");
    return path;
  }
  function color(value) {
    if (typeof value !== "string" || !/^#[\da-f]{6}$/i.test(value))
      throw new TypeError("Expected a six-digit hex color");
    return value;
  }
  function gameName(value) {
    if (typeof value !== "string" || !value.trim() || value.length > 100)
      throw new TypeError("Expected a short app name");
    return value.trim();
  }
  function installOptions(options) {
    const name = gameName(options.name);
    return {
      name,
      icon: localPath(options.icon),
      accent: color(options.accent ?? "#ffd670"),
      panel: color(options.panel ?? "#192437"),
      worker: options.worker === void 0 ? void 0 : localPath(options.worker)
    };
  }

  // src/install.ts
  function mountInstaller(options) {
    const { name, icon, accent, panel, worker } = installOptions(options);
    const nav = navigator;
    let disposed = false, container;
    const standalone = matchMedia(
      "(display-mode: standalone), (display-mode: window-controls-overlay)"
    );
    const inApp = () => standalone.matches || nav.standalone === true;
    const ua = nav.userAgent;
    const apple = /iPhone|iP[ao]d/.test(ua) || nav.platform === "MacIntel" && nav.maxTouchPoints > 1;
    let deferred = null, dialog, busy = false, installed = false, canUseAPI = typeof nav.install === "function";
    function sync() {
      if (disposed) return;
      document.documentElement.classList.toggle("game-installed", installed || inApp());
      if (installed || inApp()) dialog?.close();
    }
    function done() {
      installed = true;
      deferred = null;
      sync();
    }
    window.addEventListener("appinstalled", done);
    standalone.addEventListener?.("change", sync);
    const capture = (event) => {
      event.preventDefault();
      deferred = event;
      if (dialog?.open) refresh();
    };
    window.addEventListener("beforeinstallprompt", capture);
    const ready = () => !!deferred || canUseAPI;
    async function install() {
      if (disposed || busy || installed || inApp()) return;
      if (!ready()) return show();
      busy = true;
      const prompt = deferred;
      deferred = null;
      try {
        if (prompt) {
          await prompt.prompt();
          if ((await prompt.userChoice).outcome === "accepted") done();
          else dialog?.close();
        } else {
          await nav.install();
          done();
        }
      } catch (error) {
        if (!prompt) canUseAPI = false;
        if (error instanceof Error && error.name === "AbortError") dialog?.close();
        else show();
      } finally {
        busy = false;
      }
    }
    function instructions() {
      if (apple)
        return "In Safari, tap <b>Share</b> and choose <b>Add to Home Screen</b>. Turn on <b>Open as Web App</b> if shown, then tap <b>Add</b>.";
      if (/Android/.test(ua))
        return "Open this page in Chrome. Tap the <b>⋮</b> menu, then <b>Add to Home screen</b> or <b>Install app</b>. Choose <b>Install</b> if asked.";
      if (/Macintosh/.test(ua) && /Safari/.test(ua) && !/Chrome|Chromium|Edg/.test(ua))
        return "In Safari, choose <b>File → Add to Dock</b>, then click <b>Add</b>.";
      return "In Chrome or Edge, select the install icon in the address bar or find <b>Install</b> in the browser menu. If the game is already installed, open it from your apps.";
    }
    function refresh() {
      if (!dialog) return;
      const root = dialog.getRootNode();
      root.querySelector("p").innerHTML = ready() ? "Launch the game from its own icon in a separate window." : instructions();
      const action = root.querySelector("button");
      root.querySelector("button+button").hidden = !ready();
      action.textContent = ready() ? "Install" : "Got it";
      action.onclick = () => ready() ? install() : dialog?.close();
    }
    function show() {
      if (disposed || installed || inApp()) return;
      if (!dialog) {
        const host = container = document.createElement("div");
        const root = host.attachShadow({ mode: "open" });
        root.innerHTML = `
        <style>
          dialog {box-sizing:border-box;max-width:calc(100vw - 32px);width:350px;max-height:88dvh;margin:auto;
            background:${panel};color:white;padding:26px 22px 18px;border:1px solid ${accent}88;border-radius:23px;
            font:16px/1.5 system-ui,sans-serif;text-align:center;box-shadow:0 24px 72px #0007}
          dialog::backdrop {background:#050b18b8;backdrop-filter:blur(5px)}
          img {border-radius:20px;box-shadow:0 4px 12px #0005}
          h2 {font-size:21px;line-height:1.22;margin:12px 0 9px}
          p {margin:0 0 20px;color:#ffffffdf}
          b {color:${accent}}
          button {cursor:pointer;color:#101923;background:${accent};font:inherit;font-weight:700;min-height:46px;
            width:100%;border:0;border-radius:13px}
          button+button {background:transparent;color:#fff;margin-top:4px}
          button:focus-visible {outline:2px solid white;outline-offset:2px}
          @media(max-height:420px){img{display:none}dialog{padding:12px 20px}h2{margin-top:0}}
        </style>
        <dialog aria-labelledby="heading" aria-describedby="help">
          <img width="82" height="82" alt="" src="${icon}">
          <h2 id="heading">Install</h2><p id="help" aria-live="polite"></p>
          <button type="button"></button><button type="button">Continue to game</button>
        </dialog>`;
        dialog = root.querySelector("dialog");
        root.querySelector("h2").textContent = "Install " + name;
        root.querySelector("button+button").onclick = () => dialog?.close();
        dialog.addEventListener("keydown", (e) => e.stopPropagation());
        dialog.addEventListener("click", (e) => {
          if (!dialog || e.target !== dialog) return;
          const b = dialog.getBoundingClientRect();
          if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)
            dialog?.close();
        });
        document.body.append(host);
      }
      refresh();
      if (!dialog.open) dialog.showModal();
    }
    const clicked = (event) => {
      if (event.target instanceof Element && event.target.closest("[data-install-game]"))
        void install();
    };
    function init() {
      sync();
      document.addEventListener("click", clicked);
      queueMicrotask(() => {
        if (disposed) return;
        const url = new URL(location.href);
        if (url.searchParams.get("install") !== "1") return;
        url.searchParams.delete("install");
        history.replaceState(history.state, "", url);
        show();
      });
      if (worker && "serviceWorker" in navigator && window.isSecureContext) {
        nav.serviceWorker.register(worker).catch(() => {
        });
      }
    }
    if (document.readyState === "loading")
      document.addEventListener("DOMContentLoaded", init, { once: true });
    else init();
    return {
      install,
      destroy() {
        disposed = true;
        window.removeEventListener("appinstalled", done);
        standalone.removeEventListener?.("change", sync);
        window.removeEventListener("beforeinstallprompt", capture);
        document.removeEventListener("DOMContentLoaded", init);
        document.removeEventListener("click", clicked);
        document.documentElement.classList.remove("game-installed");
        dialog?.close();
        container?.remove();
        deferred = null;
      }
    };
  }

  // src/feedback.ts
  function submitTo(path) {
    localPath(path);
    return async (input) => {
      const response = await fetch(path, {
        method: "POST",
        mode: "same-origin",
        credentials: "omit",
        referrerPolicy: "origin",
        redirect: "error",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
        signal: AbortSignal.timeout(12500)
      });
      if (!response.ok) return response.status;
      return (await response.json()).accepted === true ? 200 : 502;
    };
  }
  function mountFeedback(config) {
    const { name, submit } = config;
    const icon = localPath(config.icon), accent = color(config.accent ?? "#ffda6c"), panel = color(config.panel ?? "#352641"), ink = color(config.ink ?? "#24192d");
    let host;
    let openPanel;
    function open(context = "menu", running = false) {
      openPanel ??= makePanel();
      openPanel(context, running);
    }
    const handle = (event) => {
      if (!(event.target instanceof Element)) return;
      const opener = event.target.closest("button[data-player-feedback]");
      if (opener && !opener.disabled)
        open(opener.dataset.playerFeedback || "menu", opener.dataset.clock === "true");
    };
    document.addEventListener("click", handle);
    function makePanel() {
      host = document.createElement("div");
      host.className = "ph-no-capture ph-block";
      const root = host.attachShadow({ mode: "open" });
      root.innerHTML = `
    <style>
      :host{all:initial}
      *{box-sizing:border-box}
      [hidden]{display:none!important}
      dialog{--accent:${accent};color-scheme:dark;position:fixed;margin:auto;
        width:min(410px,calc(100vw - 28px - env(safe-area-inset-left) - env(safe-area-inset-right)));max-width:none;max-height:calc(100dvh - 28px - env(safe-area-inset-top) - env(safe-area-inset-bottom));
        overflow:auto;overscroll-behavior:contain;touch-action:pan-y;
        padding:clamp(16px,5vw,24px);color:#fff;background:${panel};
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
        color:${ink};font-weight:800;line-height:1.15;min-height:46px}
      .action:hover{filter:brightness(1.06)}
      .action:disabled{cursor:wait;opacity:.8}
      #received p{font-size:1.1rem}
      @media(max-height:490px){dialog{padding:14px 18px}header,fieldset{margin-bottom:10px}header img{width:40px;height:40px}.action{margin-top:10px}textarea{height:5rem;min-height:4rem}}
      @media(max-width:355px){label svg{display:none}header img{width:38px;height:38px}h2{font-size:1.32rem}}
    </style>
    <dialog aria-labelledby="title" aria-describedby="game">
      <header><img src="${icon}" alt=""><div><p id="game"></p><h2 id="title">Send feedback</h2></div>
        <button id="close" type="button" aria-label="Close feedback">×</button></header>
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
    </dialog>`;
      document.body.append(host);
      const $ = (selector) => root.querySelector(selector);
      $("#game").textContent = name;
      host.style.setProperty("--body-font", config.font ?? "system-ui");
      host.style.setProperty("--heading-font", config.headingFont ?? config.font ?? "system-ui");
      host.style.setProperty("--edge", (config.edge ?? 16) + "px");
      host.style.setProperty("--weight", String(config.headingWeight ?? 700));
      const dialog = $("dialog"), form = $("form"), field = $("textarea"), send = $("#send"), error = $("#error");
      let busy = false, context = "menu", running = false, draft = null;
      const type = () => form.elements.namedItem("category").value;
      function refresh() {
        const bug = type() === "Bug report";
        field.placeholder = bug ? "What were you trying to do? What happened instead?" : "What did you enjoy? What would you change?";
        $("#note").textContent = (bug ? "Includes your game mode, screen orientation and whether you’re using the app." : "Includes the game and where you opened this form.") + " Please leave out personal details.";
        send.textContent = busy ? "Sending…" : bug ? "Send report" : "Send feedback";
        $("#timer").hidden = !running;
      }
      function setBusy(value) {
        busy = value;
        $("fieldset").disabled = field.readOnly = send.disabled = busy;
        refresh();
      }
      function failed(reason) {
        error.textContent = reason;
        error.hidden = false;
      }
      form.addEventListener("input", () => {
        error.hidden = true;
        refresh();
      });
      for (const name2 of [
        "keydown",
        "keyup",
        "keypress",
        "pointerdown",
        "pointerup",
        "touchstart",
        "touchend",
        "click"
      ]) {
        dialog.addEventListener(name2, (e) => e.stopPropagation());
      }
      $("#close").onclick = $("#done").onclick = () => dialog.close();
      form.onsubmit = async (event) => {
        event.preventDefault();
        if (busy) return;
        const message = field.value.trim();
        if (!message) {
          failed("Write a message first.");
          field.focus();
          return;
        }
        setBusy(true);
        error.hidden = true;
        try {
          if (!draft || draft.type !== type() || draft.message !== message) {
            draft = {
              id: crypto.randomUUID(),
              message,
              context,
              ...type() === "Bug report" ? {
                type: "Bug report",
                screen: innerWidth > innerHeight ? "landscape" : "portrait",
                installed: matchMedia("(display-mode: standalone)").matches || navigator.standalone === true
              } : { type: "Feedback" }
            };
          }
          const result = await submit(draft);
          if (result !== 200) {
            failed(
              result === 429 ? "Please wait a moment before trying again." : "Couldn’t send. Your message is here. Please try again."
            );
            return;
          }
          draft = null;
          form.reset();
          form.hidden = true;
          $("#title").textContent = "Message sent";
          $("#received").hidden = false;
          if (dialog.open) $("#done").focus({ preventScroll: true });
        } catch {
          failed("Couldn’t send. Check your connection and try again.");
        } finally {
          setBusy(false);
        }
      };
      return (source, clock) => {
        if (dialog.open) return;
        if (!busy && !field.value.trim()) {
          context = source;
          draft = null;
          error.hidden = true;
        }
        running = clock;
        if (form.hidden) {
          form.hidden = false;
          $("#received").hidden = true;
          $("#title").textContent = "Send feedback";
        }
        refresh();
        dialog.showModal();
        if (!busy) $("input:checked").focus({ preventScroll: true });
      };
    }
    return {
      open,
      destroy() {
        document.removeEventListener("click", handle);
        host?.shadowRoot?.querySelector("dialog")?.close();
        host?.remove();
        openPanel = void 0;
      }
    };
  }

  // src/services.ts
  function createMetrics(sink) {
    let allowed = false;
    let id = "";
    function enabled() {
      const nav = globalThis.navigator;
      return !!(allowed && sink && nav && !nav.globalPrivacyControl && nav.doNotTrack !== "1");
    }
    return {
      enabled,
      consent(value) {
        allowed = value === true;
        if (!allowed) id = "";
      },
      async track(event, properties = {}) {
        if (!enabled() || !sink) return false;
        try {
          id ||= crypto.randomUUID();
          await sink({ event, id, properties });
          return true;
        } catch {
          return false;
        }
      }
    };
  }
  function createStorage(namespace, backend) {
    if (typeof namespace !== "string" || !/^[\w-]+$/.test(namespace))
      throw new TypeError("Invalid save namespace");
    const store = () => backend ?? globalThis.localStorage;
    const key = (slot) => namespace + ":" + slot;
    return {
      save(slot, data, version = 1) {
        if (!Number.isSafeInteger(version) || version < 1) return false;
        try {
          const encoded = JSON.stringify({ version, data });
          if (!Object.hasOwn(JSON.parse(encoded), "data")) return false;
          store().setItem(key(slot), encoded);
          return true;
        } catch {
          return false;
        }
      },
      /** Migrations run in memory only. Persist the result explicitly after verification. */
      load(slot, fallback, version = 1, migrate) {
        try {
          const raw = store().getItem(key(slot));
          if (!raw) return fallback;
          const entry = JSON.parse(raw);
          if (!Number.isSafeInteger(entry?.version) || entry.version < 1 || !Object.hasOwn(entry, "data"))
            return fallback;
          if (entry.version === version) return entry.data;
          if (entry.version < version && migrate) return migrate(entry.data, entry.version);
        } catch {
        }
        return fallback;
      },
      remove(slot) {
        try {
          store().removeItem(key(slot));
          return true;
        } catch {
          return false;
        }
      }
    };
  }
  function createAudio() {
    let ctx, master, volume = 1;
    function setVolume(value) {
      volume = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
      if (master) master.gain.value = volume;
    }
    return {
      setVolume,
      async unlock() {
        try {
          if (!ctx) {
            ctx = new AudioContext();
            master = ctx.createGain();
            master.connect(ctx.destination);
            setVolume(volume);
          }
          if (ctx.state === "suspended") await ctx.resume();
          return ctx?.state === "running";
        } catch {
          return false;
        }
      },
      play(buffer) {
        if (!ctx || !master || !volume || ctx.state !== "running") return;
        const sound = ctx.createBufferSource();
        sound.buffer = buffer;
        sound.connect(master);
        sound.start();
        return sound;
      },
      async destroy() {
        const old = ctx;
        ctx = void 0;
        master = void 0;
        if (old && old.state !== "closed") await old.close();
      }
    };
  }
  function guestId(store) {
    const saved = store.load("guest", "");
    if (typeof saved === "string" && /^[a-f0-9-]{36}$/i.test(saved)) return saved;
    const id = crypto.randomUUID();
    store.save("guest", id);
    return id;
  }
  function gameLink(base, params = {}) {
    const u = new URL(base);
    if (!["http:", "https:"].includes(u.protocol) || u.username || u.password)
      throw new TypeError("Expected an HTTP(S) address");
    for (const [key, value] of Object.entries(params)) u.searchParams.set(key, value);
    return u.href;
  }
  function supportLink(base, game) {
    return gameLink(base, { from: game });
  }
  function watchErrors(report) {
    const exception = () => report("exception");
    const rejection = () => report("rejection");
    window.addEventListener("error", exception);
    window.addEventListener("unhandledrejection", rejection);
    return () => {
      window.removeEventListener("error", exception);
      window.removeEventListener("unhandledrejection", rejection);
    };
  }

  // src/client.ts
  var RoomError = class extends Error {
    constructor(status) {
      super("Room request failed (" + status + ")");
      this.status = status;
    }
    status;
  };
  function roomClient(url, options = {}) {
    localPath(url);
    const interval = Math.min(3e4, Math.max(250, options.interval ?? 1200));
    let latest = -1;
    async function send(body, signal) {
      const headers = new Headers(options.headers?.());
      if (body !== void 0) headers.set("content-type", "application/json");
      const timeout = AbortSignal.timeout(1e4);
      const response = await (options.request ?? fetch)(url, {
        method: body === void 0 ? "GET" : "POST",
        headers,
        body,
        mode: "same-origin",
        credentials: "same-origin",
        referrerPolicy: "no-referrer",
        redirect: "error",
        cache: "no-store",
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout
      });
      if (!response.ok) throw new RoomError(response.status);
      const result = await response.json();
      if (!Number.isSafeInteger(result?.version) || result.version < 0 || !("state" in result))
        throw new RoomError(502);
      latest = Math.max(latest, result.version);
      return result;
    }
    const read = (signal) => send(void 0, signal);
    function subscribe(onChange, onError) {
      let last = -1, failures = 0, timer;
      const controller = new AbortController();
      const stop = () => {
        controller.abort();
        clearTimeout(timer);
      };
      async function poll() {
        let row;
        try {
          row = await read(controller.signal);
          failures = 0;
        } catch (error) {
          if (controller.signal.aborted) return;
          failures++;
          onError?.(error);
          if (error instanceof RoomError && [401, 403, 404, 410].includes(error.status)) return;
        }
        if (controller.signal.aborted) return;
        if (row && row.version >= latest && row.version > last) {
          last = row.version;
          onChange(row);
        }
        if (!controller.signal.aborted)
          timer = setTimeout(poll, Math.min(3e4, interval * 2 ** Math.min(6, failures)));
      }
      void poll();
      return stop;
    }
    return {
      read,
      subscribe,
      act: (action, version) => send(JSON.stringify({ action, version }))
    };
  }

  // src/index.ts
  function createGame(config) {
    const name = gameName(config.name);
    const storage = createStorage(config.id, config.storage);
    const support = config.supportUrl ? supportLink(config.supportUrl, config.id) : void 0;
    const catalog = config.catalogUrl ? gameLink(config.catalogUrl) : void 0;
    function link(href) {
      return {
        href,
        open() {
          if (href && typeof window !== "undefined")
            window.open(href, "_blank", "noopener,noreferrer");
        }
      };
    }
    const audio = createAudio();
    const analytics = createMetrics(config.analytics);
    const cleanups = [];
    let mounted = false;
    let install;
    let feedback;
    function destroy() {
      for (const clean of cleanups.splice(0).reverse()) clean();
      install = void 0;
      feedback = void 0;
      mounted = false;
      analytics.consent(false);
      void audio.destroy().catch(() => {
      });
    }
    function init() {
      if (mounted || typeof document === "undefined") return;
      try {
        if (config.viewport !== false) cleanups.push(mountViewport());
        if (config.install) {
          install = mountInstaller({ ...config.install, name });
          cleanups.push(install.destroy);
        }
        if (config.feedback) {
          feedback = mountFeedback({ ...config.feedback, name });
          cleanups.push(feedback.destroy);
        }
        if (config.reportErrors)
          cleanups.push(
            watchErrors((kind) => {
              void analytics.track("runtime_error", { kind });
            })
          );
        mounted = true;
      } catch (error) {
        destroy();
        throw error;
      }
    }
    return {
      init,
      destroy,
      storage,
      analytics,
      audio,
      install: { prompt: () => install?.install() },
      feedback: { open: (source, running) => feedback?.open(source, running) },
      support: link(support),
      catalog: link(catalog)
    };
  }
  return __toCommonJS(index_exports);
})();
