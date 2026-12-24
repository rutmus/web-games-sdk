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
  return __toCommonJS(install_exports);
})();

GameModule.mountInstaller({"name":"Starlight · Vanilla JS","icon":"/web-games-sdk/vanilla/star-192.png","accent":"#f5d971","panel":"#142844","worker":"/web-games-sdk/vanilla/game-sw.js"});
})();
