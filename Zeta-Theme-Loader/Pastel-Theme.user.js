// ==UserScript==
// @name         [테마] 아이메시지 파스텔 (GitHub 로더)
// @namespace    zeta-theme-loader
// @version      1.1.1
// @description  GitHub(zetdal.github.io)에 올린 run.js를 불러와 실행하는 로더. 테마 수정은 run.js만 고치면 자동 반영됨.
// @match        https://zeta-ai.io/*
// @match        https://*.zeta-ai.io/*
// @match        https://frame.pingpong.ai/*
// @run-at       document-idle
// @grant        GM.xmlHttpRequest
// @connect      zetdal.github.io
// @updateURL    https://raw.githubusercontent.com/ztcgh01/Userscript/main/Zeta-Theme-Loader/Pastel-Theme.user.js
// @downloadURL  https://raw.githubusercontent.com/ztcgh01/Userscript/main/Zeta-Theme-Loader/Pastel-Theme.user.js
// ==/UserScript==

(function () {
  'use strict';

  // ▼ 불러올 코드 주소 (다른 스크립트용 로더를 만들 땐 이 주소만 바꾸면 됨)
  var SRC = 'https://zetdal.github.io/pastel-theme/run.js';
  var NAME = '파스텔 테마';

  // Quick Mode's cross-userscript DOM gate. Works with any theme source.
  var ROOT = document.documentElement;
  ROOT.setAttribute('data-zqm-theme-loader', '1.1.1');
  function themeOff() { return ROOT.hasAttribute('data-zqm-theme-off'); }
  if (themeOff()) return;

  // 같은 페이지(프레임)에서 두 번 실행 방지
  var FLAG = '__ZETDAL_LOADER__' + SRC;
  if (window[FLAG]) return;
  window[FLAG] = true;

  // 매번 최신본을 받도록 캐시 무시용 꼬리표 추가
  var url = SRC + (SRC.indexOf('?') < 0 ? '?' : '&') + 't=' + Date.now();

  function toast(msg) {
    try {
      var t = document.createElement('div');
      t.textContent = msg;
      t.style.cssText = 'position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:2147483647;' +
        'background:#FF3B30;color:#fff;font:bold 12px/1.4 sans-serif;padding:8px 12px;border-radius:10px;' +
        'box-shadow:0 2px 10px rgba(0,0,0,.3);max-width:90vw;white-space:pre-line;';
      (document.body || document.documentElement).appendChild(t);
      setTimeout(function () { t.remove(); }, 6000);
    } catch (e) {}
  }

  // 방법 2: <script src> 태그로 불러오기 (사이트 보안설정(CSP)이 막으면 실패할 수 있음)
  function loadByScriptTag(reason) {
    if (themeOff()) return;
    var s = document.createElement('script');
    s.src = url;
    s.onerror = function () {
      toast('[' + NAME + '] 불러오기 실패\n' + (reason ? reason + ' / ' : '') + '스크립트 태그도 차단됨');
    };
    (document.head || document.documentElement).appendChild(s);
  }

  // 방법 1: 확장 프로그램이 직접 받아와서 실행 (사이트 보안설정의 영향을 덜 받음)
  var gmReq = (typeof GM !== 'undefined' && GM && GM.xmlHttpRequest) ? GM.xmlHttpRequest : null;
  if (!gmReq) {
    loadByScriptTag('GM 없음');
    return;
  }

  try {
    gmReq({
      method: 'GET',
      url: url,
      onload: function (res) {
        if (themeOff()) return;
        if (!res || res.status < 200 || res.status >= 300 || !res.responseText) {
          loadByScriptTag('HTTP ' + (res && res.status));
          return;
        }
        try {
          // 받아온 코드를 그대로 실행
          (new Function(res.responseText))();
        } catch (err) {
          toast('[' + NAME + '] 코드 실행 오류\n' + (err && err.message));
        }
      },
      onerror: function () { loadByScriptTag('다운로드 오류'); },
      ontimeout: function () { loadByScriptTag('시간 초과'); },
    });
  } catch (e) {
    loadByScriptTag('GM 요청 오류');
  }
})();
