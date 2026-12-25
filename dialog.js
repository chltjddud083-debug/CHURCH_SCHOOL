/* 앱 디자인 확인·알림·입력 팝업
   브라우저 기본 confirm/alert/prompt(주소·도메인이 찍혀 나오는 창)를 대신한다.
   CHDialog.confirm(문구) → Promise<true|false>
   CHDialog.alert(문구)   → Promise<void> (확인 누른 뒤)
   CHDialog.prompt(문구, 기본값) → Promise<문자열|null> (취소·뒤로가기·배경 클릭이면 null)
   CHDialog.choice(문구, [{label, value, danger}]) → Promise<value|null> (취소·뒤로가기·배경 클릭이면 null)
   여러 개가 한꺼번에 불리면 순서대로 하나씩 띄운다. */
(function () {
  var queue = [], showing = false;

  function el(tag, css, text, cls) {
    var e = document.createElement(tag);
    if (css) e.style.cssText = css;
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function show(job) {
    showing = true;
    var prevFocus = document.activeElement;
    var ov = el('div', '', undefined, 'ch-modal-ov ch-dialog-ov');
    ov.setAttribute('role', job.kind === 'alert' ? 'alertdialog' : 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.setAttribute('aria-label', String(job.message || ''));
    var card = el('div', 'background:#fff;border-radius:14px;max-width:360px;width:100%;max-height:calc(100dvh - 32px);overflow:auto;padding:18px 16px 14px;box-sizing:border-box;box-shadow:0 18px 40px rgba(15,23,42,.28);');
    ov.appendChild(card);
    var icon = job.kind === 'prompt' ? '✏️' : (job.kind === 'confirm' ? '⚠️' : (job.kind === 'choice' ? '🔁' : '💬'));
    card.appendChild(el('div', 'font-size:26px;line-height:1;text-align:center;margin-bottom:8px;', icon));
    card.appendChild(el('div', 'font-weight:700;font-size:15.5px;color:#1e293b;line-height:1.55;white-space:pre-line;word-break:keep-all;text-align:center;', String(job.message == null ? '' : job.message)));
    var input = null;
    if (job.kind === 'prompt') {
      input = el('input', 'margin-top:14px;margin-bottom:0;', undefined, 'ch-input');
      input.type = 'text';
      input.autocomplete = 'off';
      input.value = job.def == null ? '' : String(job.def);
      card.appendChild(input);
    }
    var acts = el('div', job.kind === 'choice' ? 'display:flex;flex-direction:column;gap:8px;margin-top:16px;' : 'display:flex;gap:8px;margin-top:16px;');
    var cn = null, ok = null;
    if (job.kind === 'choice') {
      (job.options || []).forEach(function (opt) {
        var b = el('button', 'min-height:44px;font-size:15px;width:100%;', opt.label, 'ch-btn ' + (opt.danger ? 'danger' : 'primary'));
        b.type = 'button';
        b.onclick = function () { finish(opt.value); };
        acts.appendChild(b);
      });
      cn = el('button', 'min-height:44px;font-size:15px;width:100%;', '취소', 'ch-btn');
      cn.type = 'button';
      acts.appendChild(cn);
    } else {
      if (job.kind !== 'alert') {
        cn = el('button', 'flex:1;min-height:44px;font-size:15px;', '취소', 'ch-btn');
        cn.type = 'button';
        acts.appendChild(cn);
      }
      var danger = job.kind === 'confirm' && /삭제|지울|지우|내릴|복원|덮어|해제|승급/.test(String(job.message || ''));
      ok = el('button', 'flex:1;min-height:44px;font-size:15px;', '확인', 'ch-btn ' + (danger ? 'danger' : 'primary'));
      ok.type = 'button';
      acts.appendChild(ok);
    }
    card.appendChild(acts);

    var done = false, watch = null;
    function finish(value) {
      if (done) return;
      done = true;
      if (watch) clearInterval(watch);
      document.removeEventListener('keydown', onKey, true);
      if (window.MH) { try { window.MH.close(ov); } catch (e) {} }
      if (ov.parentNode) ov.parentNode.removeChild(ov);
      showing = false;
      if (prevFocus && prevFocus.isConnected !== false && prevFocus.focus) { try { prevFocus.focus(); } catch (e) {} }
      job.resolve(value);
      var next = queue.shift();
      if (next) show(next);
    }
    function cancelValue() { return job.kind === 'confirm' ? false : ((job.kind === 'prompt' || job.kind === 'choice') ? null : undefined); }
    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(cancelValue()); }
      else if (e.key === 'Enter' && job.kind !== 'prompt' && job.kind !== 'choice') { e.preventDefault(); e.stopPropagation(); finish(job.kind === 'confirm' ? true : undefined); }
    }
    if (cn) cn.onclick = function () { finish(cancelValue()); };
    if (ok) ok.onclick = function () { finish(job.kind === 'confirm' ? true : (job.kind === 'prompt' ? input.value : undefined)); };
    ov.onclick = function (e) { if (e.target === ov) finish(cancelValue()); };
    if (input) input.onkeydown = function (e) {
      if (e.key === 'Enter') { e.preventDefault(); finish(input.value); }
    };
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(ov);
    if (window.MH) window.MH.open(ov, function () { finish(cancelValue()); }); /* 뒤로가기 → 팝업만 닫힘 */
    /* 화면 전환으로 팝업이 걷어내지면 취소로 끝내 기다리는 코드가 멈추지 않게 한다 */
    watch = setInterval(function () { if (ov.isConnected === false) finish(cancelValue()); }, 250);
    setTimeout(function () {
      try {
        if (input) { input.focus(); input.select(); }
        else if (cn) cn.focus();
        else ok.focus();
      } catch (e) {}
    }, 30);
  }

  function enqueue(kind, message, def, options) {
    return new Promise(function (resolve) {
      var job = { kind: kind, message: message, def: def, options: options, resolve: resolve };
      if (showing) queue.push(job);
      else show(job);
    });
  }

  window.CHDialog = {
    confirm: function (message) { return enqueue('confirm', message); },
    alert: function (message) { return enqueue('alert', message); },
    prompt: function (message, def) { return enqueue('prompt', message, def); },
    choice: function (message, options) { return enqueue('choice', message, null, options); }
  };
})();
