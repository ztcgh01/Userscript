// ==UserScript==
// @name         Zeta Quick Mode
// @namespace    zeta-quick-mode
// @version      1.1.1
// @description  GitHub 최신 퀵모드 본체를 매 페이지에서 로드
// @match        https://zeta-ai.io/*
// @match        https://*.zeta-ai.io/*
// @match        https://frame.pingpong.ai/*
// @run-at       document-start
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_addValueChangeListener
// @grant        GM_registerMenuCommand
// @grant        GM_xmlhttpRequest
// @connect      raw.githubusercontent.com
// @updateURL    https://raw.githubusercontent.com/ztcgh01/Userscript/main/Zeta-Quick-Mode/Zeta-Quick-Mode-Loader.user.js
// @downloadURL  https://raw.githubusercontent.com/ztcgh01/Userscript/main/Zeta-Quick-Mode/Zeta-Quick-Mode-Loader.user.js
// ==/UserScript==
(() => {
  'use strict';
  const frame = location.hostname === 'frame.pingpong.ai';
  if (!frame && self !== top) return;
  const SRC = 'https://raw.githubusercontent.com/ztcgh01/Userscript/main/Zeta-Quick-Mode/Zeta-Quick-Mode.user.js';
  const KEY = 'zeta-quick-mode-v1';
  const CACHE = 'zqm-loader-last-working-core';
  // Publish the theme gate immediately, before a document-idle theme loader can run.
  function gate() {
    const root = document.documentElement;
    if (!root) return false;
    const state = GM_getValue(KEY, {}) || {};
    root.toggleAttribute('data-zqm-theme-off', !!state.on && state.theme !== false);
    return true;
  }
  if (!gate()) {
    const observer = new MutationObserver(() => {
      if (gate()) observer.disconnect();
    });
    observer.observe(document, {childList:true});
  }
  let finished = false;
  function valid(code) {
    return typeof code === 'string' && code.includes('// ==UserScript==') &&
      /@namespace\s+zeta-quick-mode\s/.test(code) &&
      code.includes('zeta-quick-mode-v1') && !code.includes('zqm-loader-last-working-core');
  }
  function launch(code, cache) {
    if (finished || !valid(code)) return false;
    let exec;
    try {
      exec = new Function('GM_getValue','GM_setValue','GM_addValueChangeListener','GM_registerMenuCommand',code);
    } catch (e) { console.warn('[Quick Mode] Invalid core', e); return false; }
    finished = true;
    try {
      exec(GM_getValue,GM_setValue,GM_addValueChangeListener,GM_registerMenuCommand);
      if (cache && GM_getValue(CACHE, '') !== code) GM_setValue(CACHE,code);
    } catch (e) { console.warn('[Quick Mode] Core execution failed',e); }
    return true;
  }
  function fallback() {
    if (finished) return;
    if (!launch(GM_getValue(CACHE,''),false)) {
      console.warn('[Quick Mode] Download failed; no cached core available.');
      // Keep the saved theme preference on this page; retry on next navigation.
    }
  }
  try {
    GM_xmlhttpRequest({
      method:'GET',url:SRC+'?t='+Date.now(),timeout:12000,
      headers:{'Cache-Control':'no-cache'},
      onload:r=>{if (r.status<200||r.status>=300||!launch(r.responseText,true)) fallback();},
      onerror:fallback,ontimeout:fallback,onabort:fallback
    });
  } catch (e) { fallback(); }
})();
