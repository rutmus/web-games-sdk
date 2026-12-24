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

  // src/viewport.ts
  var viewport_exports = {};
  __export(viewport_exports, {
    mountViewport: () => mountViewport
  });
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
  return __toCommonJS(viewport_exports);
})();

GameModule.mountViewport();
})();
