(function(){
/*! Web Games SDK v0.4.0 | MIT */
"use strict";
var GameModule = (() => {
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

  // src/install.ts
  var install_exports = {};
  __export(install_exports, {
    mountInstaller: () => mountInstaller
  });

  // src/i18n.ts
  var en = /* @__PURE__ */ Object.freeze({
    play: "Play",
    start: "Start",
    pause: "Pause",
    resume: "Resume",
    restart: "Restart",
    playAgain: "Play again",
    quit: "Quit",
    home: "Home",
    menu: "Menu",
    back: "Back",
    next: "Next",
    continue: "Continue",
    help: "Help",
    settings: "Settings",
    language: "Language",
    sound: "Sound",
    music: "Music",
    on: "On",
    off: "Off",
    save: "Save",
    cancel: "Cancel",
    close: "Close",
    done: "Done",
    yes: "Yes",
    no: "No",
    loading: "Loading…",
    score: "Score",
    bestScore: "Best score",
    level: "Level",
    time: "Time",
    lives: "Lives",
    gameOver: "Game over",
    youWin: "You win!",
    youLose: "You lose",
    draw: "Draw",
    player: "Player",
    players: "Players",
    yourTurn: "Your turn",
    waiting: "Waiting for players…",
    joinRoom: "Join room",
    createRoom: "Create room",
    share: "Share",
    copyLink: "Copy link",
    leaderboard: "Leaderboard",
    install: "Install",
    installGame: "Install game",
    feedback: "Feedback",
    bugReport: "Bug report",
    installTitle: "Install {name}",
    installReady: "Launch the game from its own icon in a separate window.",
    installIos: "In Safari, tap Share and choose Add to Home Screen. Turn on Open as Web App if shown, then tap Add.",
    installAndroid: "In Chrome, tap ⋮, then Add to Home screen or Install app. Choose Install if asked.",
    installMac: "In Safari, choose File → Add to Dock, then click Add.",
    installDesktop: "In Chrome or Edge, use the install icon in the address bar or Install in the browser menu. If already installed, open the game from your apps.",
    gotIt: "Got it",
    continueToGame: "Continue to game",
    sendFeedback: "Send feedback",
    closeFeedback: "Close feedback",
    feedbackQuestion: "What would you like to share?",
    yourMessage: "Your message",
    gameTimers: "Game timers keep running.",
    thanks: "Thanks for helping us improve the game.",
    bugHint: "What were you trying to do? What happened instead?",
    feedbackHint: "What did you enjoy? What would you change?",
    bugPrivacy: "Includes your game mode, screen orientation and whether you’re using the app. Please leave out personal details.",
    feedbackPrivacy: "Includes the game and where you opened this form. Please leave out personal details.",
    sending: "Sending…",
    sendReport: "Send report",
    emptyMessage: "Write a message first.",
    tryLater: "Please wait a moment before trying again.",
    sendFailed: "Couldn’t send. Your message is here. Please try again.",
    offlineError: "Couldn’t send. Check your connection and try again.",
    messageSent: "Message sent"
  });
  function canonical(value) {
    if (typeof value !== "string") return;
    try {
      return Intl.getCanonicalLocales(value)[0];
    } catch {
      return;
    }
  }
  function parents(tag) {
    if (!tag.includes("-")) return [tag];
    const parts = new Intl.Locale(tag).baseName.split("-");
    const result = [tag];
    while (parts.length) {
      result.push(parts.join("-"));
      parts.pop();
    }
    return [...new Set(result)];
  }
  function direction(locale) {
    const script = new Intl.Locale(locale).maximize().script;
    return /^(Arab|Hebr|Thaa|Nkoo|Adlm|Syrc|Rohg|Mand|Samr|Yezi)$/.test(script ?? "") ? "rtl" : "ltr";
  }
  function createI18n(options = {}, storage) {
    const packs = /* @__PURE__ */ new Map([["en", en]]);
    for (const [tag, messages] of Object.entries(options.messages ?? {})) {
      const id = canonical(tag);
      if (!id) throw new TypeError("Invalid language tag: " + tag);
      packs.set(id, { ...packs.get(id), ...messages });
    }
    function match(value) {
      const tag = canonical(value);
      return tag && parents(tag).find((candidate) => packs.has(candidate));
    }
    const fallback = match(options.fallback) ?? "en";
    let locale = match(options.locale) ?? fallback;
    const listeners = /* @__PURE__ */ new Set();
    let chosen = false;
    let chain = lookup(locale);
    let numbers;
    let dir;
    function lookup(tag) {
      return [.../* @__PURE__ */ new Set([...parents(tag), ...parents(fallback), "en"])].filter((lang) => packs.has(lang)).map((lang) => {
        const messages = packs.get(lang);
        let rules;
        return (key, count) => {
          if (!Object.hasOwn(messages, key)) return;
          const entry = messages[key];
          if (typeof entry === "string") return entry;
          const form = typeof count === "number" ? (rules ??= new Intl.PluralRules(lang)).select(count) : "other";
          return entry?.[form] ?? entry?.other;
        };
      });
    }
    function change(next) {
      if (next === locale) return;
      locale = next;
      chain = lookup(next);
      numbers = void 0;
      dir = void 0;
      for (const notify of [...listeners]) notify();
    }
    function restore() {
      if (chosen) return;
      const saved = options.persist && storage ? match(storage.load("sdk.locale", null)) : void 0;
      if (saved) return change(saved);
      if (options.locale === "auto" && typeof navigator !== "undefined") {
        for (const preference of navigator.languages ?? [navigator.language]) {
          const next = match(preference);
          if (next) return change(next);
        }
      }
    }
    function setLocale(tag) {
      const next = match(tag);
      if (!next) return false;
      chosen = true;
      if (options.persist) storage?.save("sdk.locale", next);
      change(next);
      return true;
    }
    function t(key, values = {}) {
      for (const resolve of chain) {
        const template = resolve(key, values.count);
        if (typeof template !== "string") continue;
        return template.replace(/\{([A-Za-z_]\w*)\}/g, (token, name) => {
          if (!Object.hasOwn(values, name)) return token;
          const value = values[name];
          return typeof value === "number" ? (numbers ??= new Intl.NumberFormat(locale)).format(value) : value ?? token;
        });
      }
      return key;
    }
    const i18n = {
      get locale() {
        return locale;
      },
      get dir() {
        return dir ??= direction(locale);
      },
      locales: Object.freeze([...packs.keys()]),
      t,
      setLocale,
      subscribe(notify) {
        listeners.add(notify);
        return () => {
          listeners.delete(notify);
        };
      }
    };
    return { i18n, restore };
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
  function mountInstaller(options, i18n = createI18n().i18n) {
    const { t } = i18n;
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
      if (apple) return t("installIos");
      if (/Android/.test(ua)) return t("installAndroid");
      if (/Macintosh/.test(ua) && /Safari/.test(ua) && !/Chrome|Chromium|Edg/.test(ua))
        return t("installMac");
      return t("installDesktop");
    }
    function refresh() {
      if (!dialog) return;
      dialog.lang = i18n.locale;
      dialog.dir = i18n.dir;
      const root = dialog.getRootNode();
      root.querySelector("h2").textContent = t("installTitle", { name });
      root.querySelector("p").textContent = ready() ? t("installReady") : instructions();
      const action = root.querySelector("button");
      const dismiss = root.querySelector("button+button");
      dismiss.hidden = !ready();
      dismiss.textContent = t("continueToGame");
      action.textContent = ready() ? t("install") : t("gotIt");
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
          button {cursor:pointer;color:#101923;background:${accent};font:inherit;font-weight:700;min-height:46px;
            width:100%;border:0;border-radius:13px}
          button+button {background:transparent;color:#fff;margin-top:4px}
          button:focus-visible {outline:2px solid white;outline-offset:2px}
          @media(max-height:420px){img{display:none}dialog{padding:12px 20px}h2{margin-top:0}}
        </style>
        <dialog aria-labelledby="heading" aria-describedby="help">
          <img width="82" height="82" alt="" src="${icon}">
          <h2 id="heading"></h2><p id="help" aria-live="polite"></p>
          <button type="button"></button><button type="button"></button>
        </dialog>`;
        dialog = root.querySelector("dialog");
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
    const unsubscribe = i18n.subscribe(refresh);
    return {
      install,
      destroy() {
        unsubscribe();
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
  return __toCommonJS(install_exports);
})();

GameModule.mountInstaller({"name":"Starlight · Vanilla JS","icon":"/web-games-sdk/vanilla/star-192.png","accent":"#f5d971","panel":"#142844","worker":"/web-games-sdk/vanilla/game-sw.js"});
})();
