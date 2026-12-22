/* Ilm accounts + plans (standalone app only). Works without any setup:
   with no Supabase configured, everyone is a guest; with no Stripe, Upgrade says "coming soon". */
(function(){
  if (window.__ilmInClaude) return;
  var API = (window.ILM_API || '').replace(/\/$/, '');
  var sb = null, cfg = null, me = { plan: 'guest', used: 0, limit: 0 }, period = 'year';
  var T = {
    en: { signin:'Sign in', account:'Account', plans:'Plans', choose:'Choose your plan', mo:'/month', yr:'/year', monthly:'Monthly', yearly:'Yearly · save 33%',
      free:'Free', plus:'Plus', founder:'Founder', current:'Your plan', upgrade:'Upgrade', soon:'Payments open soon. We will tell you first.', manage:'Manage subscription', restore:'Restore purchases', buying:'Opening the store…', bought:'Welcome to {p}! 🎉',
      left:function(u,l){ return Math.max(0, l-u) + ' of ' + l + ' AI uses left today'; },
      feats:{ free:['A few lessons a day','Daily review so you remember','Explore any topic','1 streak shield a month'],
              plus:['About 50 lessons a day','Unlimited learning paths for your role','2 streak shields every week'],
              founder:['Everything in Plus','Unlimited business plans','Cost dashboards & roadmaps','Skills courses & tests'] },
      limitT:'You used today’s free lessons', limitS:'Come back tomorrow, or upgrade for more.', bizT:'Business plans are a Founder feature', bizS:'Free plans include 1 business plan a day.',
      emailT:'Sign in to Ilm', emailS:'We email you a 6-digit code. No password.', email:'you@example.com', send:'Send code', code:'6-digit code', verify:'Sign in', sent:'Code sent. Check your email.', bad:'That did not work. Try again.', out:'Sign out', guest:'Guest', close:'Close',
      needSign:'Sign in first, then upgrade.', trial:'Try 7 days free', heroT:'Get smarter every day', heroS:'Plus is free for 7 days. Then {p}. Cancel anytime.', perMo:'AED {m} a month, billed yearly', soonT:'You are on the list. Plus opens soon and you get the 7 days free first.', upT:'You are on a roll', upS:'Keep the habit going with more lessons, learning paths for your goal and streak shields.', later:'Not now', terms:'Terms', privacy:'Privacy', agree:'Subscriptions renew automatically. Cancel anytime in Account. By subscribing you agree to the', and:'and', del:'Delete my account', delQ:'Delete your account and cancel any subscription? This cannot be undone.', delYes:'Yes, delete it', deleted:'Your account was deleted.' },
    ar: { signin:'تسجيل الدخول', account:'الحساب', plans:'الباقات', choose:'اختر باقتك', mo:'/شهريًا', yr:'/سنويًا', monthly:'شهري', yearly:'سنوي · وفّر 33%',
      free:'مجانية', plus:'بلس', founder:'المؤسس', current:'باقتك', upgrade:'ترقية', soon:'الدفع يفتح قريبًا. سنخبرك أولًا.', manage:'إدارة الاشتراك', restore:'استعادة المشتريات', buying:'جارٍ فتح المتجر…', bought:'مرحبًا بك في {p}! 🎉',
      left:function(u,l){ return 'تبقّى ' + Math.max(0, l-u) + ' من ' + l + ' طلبات اليوم'; },
      feats:{ free:['بضعة دروس يوميًا','مراجعة يومية لتتذكر','استكشف أي موضوع','درع واحد للسلسلة شهريًا'],
              plus:['نحو 50 درسًا يوميًا','مسارات تعلم بلا حدود لدورك','درعان للسلسلة كل أسبوع'],
              founder:['كل مزايا بلس','خطط مشاريع بلا حدود','لوحات التكاليف وخرائط الطريق','دورات واختبارات المهارات'] },
      limitT:'استخدمت دروس اليوم المجانية', limitS:'عد غدًا، أو رقِّ باقتك للمزيد.', bizT:'خطط المشاريع ميزة باقة المؤسس', bizS:'الباقة المجانية تشمل خطة مشروع واحدة يوميًا.',
      emailT:'سجّل الدخول إلى علم', emailS:'نرسل لك رمزًا من 6 أرقام. بلا كلمة مرور.', email:'you@example.com', send:'أرسل الرمز', code:'الرمز من 6 أرقام', verify:'دخول', sent:'تم الإرسال. تفقد بريدك.', bad:'لم ينجح ذلك. حاول مجددًا.', out:'تسجيل الخروج', guest:'زائر', close:'إغلاق',
      needSign:'سجّل الدخول أولًا ثم رقِّ باقتك.', trial:'جرّب 7 أيام مجانًا', heroT:'كن أذكى كل يوم', heroS:'بلس مجاني لمدة 7 أيام. ثم {p}. ألغِ متى شئت.', perMo:'{m} درهم شهريًا، تُدفع سنويًا', soonT:'أنت في القائمة. بلس يفتح قريبًا وستحصل على 7 أيام مجانية أولًا.', upT:'أنت في أفضل حالاتك', upS:'حافظ على العادة بدروس أكثر ومسارات لهدفك ودروع للسلسلة.', later:'ليس الآن', terms:'الشروط', privacy:'الخصوصية', agree:'الاشتراكات تتجدد تلقائيًا. ألغِ متى شئت من الحساب. بالاشتراك أنت توافق على', and:'و', del:'احذف حسابي', delQ:'هل تريد حذف حسابك وإلغاء أي اشتراك؟ لا يمكن التراجع.', delYes:'نعم، احذفه', deleted:'تم حذف حسابك.' }
  };
  var PRICES = { plus:{ month:25, year:199 }, founder:{ month:79, year:699 } };
  function t(k){ var l = document.documentElement.lang === 'ar' ? 'ar' : 'en'; return T[l][k]; }
  function h(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }

  var css = document.createElement('style');
  css.textContent = '.acct{background:#fff;color:#0f5257;border:0;border-radius:999px;padding:8px 14px;min-height:44px;font-weight:600;display:inline-flex;align-items:center;gap:6px}'
   + '.acct .pl{font-size:11px;background:#ff6b4a;color:#fff;border-radius:999px;padding:2px 8px;text-transform:uppercase;letter-spacing:.04em}'
   + '.isheet{position:fixed;inset:0;background:rgba(10,20,20,.55);display:flex;align-items:flex-end;justify-content:center;z-index:50;padding:0}'
   + '.isheet>div{background:var(--bg);color:var(--ink);width:min(980px,100%);max-height:92vh;overflow:auto;border-radius:24px 24px 0 0;padding:22px max(4vw,16px) calc(24px + env(safe-area-inset-bottom))}'
   + '@media(min-width:700px){.isheet{align-items:center}.isheet>div{border-radius:24px}}'
   + '.isheet h2{margin:0 0 4px}.isheet .x{float:inline-end;background:var(--soft);border:0;border-radius:999px;min-height:40px;padding:0 14px}'
   + '.pgrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-top:14px}@media(max-width:700px){.pgrid{grid-template-columns:1fr}.pcard.hot{order:-1}}'
   + '.pcard{border:1.5px solid var(--line);border-radius:20px;padding:18px;background:var(--card);display:flex;flex-direction:column;gap:8px}'
   + '.pcard.hot{border-color:#ff6b4a;box-shadow:0 6px 20px rgba(255,107,74,.18)}.pcard h3{margin:0;font-size:20px}.pcard .pr{font-size:30px;font-weight:700;line-height:1}.pcard .pr small{font-size:14px;font-weight:400;color:var(--muted)}'
   + '.pcard ul{margin:4px 0 8px;padding:0;list-style:none;display:grid;gap:6px;font-size:14.5px}.pcard li::before{content:"✓ ";color:#1d7a4a;font-weight:700}'
   + '.pcard button{margin-top:auto;border:0;border-radius:999px;min-height:46px;font-weight:600;background:#0f5257;color:#fff}.pcard button[disabled]{background:var(--soft);color:var(--muted)}'
   + '.pseg{display:inline-flex;background:var(--soft);border-radius:999px;padding:4px;gap:4px;margin-top:10px}.pseg button{border:0;background:transparent;border-radius:999px;padding:8px 14px;min-height:40px}.pseg button[aria-pressed=true]{background:var(--card);font-weight:600}'
   + '.meter{height:8px;background:var(--soft);border-radius:99px;overflow:hidden;margin:8px 0 2px}.meter i{display:block;height:100%;background:#ff6b4a}'
   + '.ifield{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}.ifield input{flex:1 1 220px;min-height:48px;border:1.5px solid var(--line);border-radius:14px;padding:0 14px;font:inherit;background:var(--card);color:var(--ink)}.ifield button{min-height:48px;border:0;border-radius:999px;padding:0 20px;background:#ff6b4a;color:#fff;font-weight:600}'
   + '.inote{font-size:14px;color:var(--muted);margin-top:10px}'
   + '.trialnote{display:inline-block;background:#fff1ec;color:#8a2f17;border-radius:12px;padding:8px 12px;font-weight:600;margin:6px 0 0}'
   + '.permo{font-size:13px;font-weight:400;color:var(--muted);margin-top:6px}.pcard button.hotb{background:#ff6b4a;color:#1b0f0b}';
  document.head.appendChild(css);

  function sheet(html){ close(); var d = document.createElement('div'); d.className = 'isheet'; d.id = 'isheet'; d.innerHTML = '<div role="dialog" aria-modal="true">' + html + '</div>';
    d.addEventListener('click', function(e){ if (e.target === d || e.target.closest('.x')) close(); }); document.body.appendChild(d); return d; }
  function close(){ var o = document.getElementById('isheet'); if (o) o.remove(); }

  function alertNote(msg){ var s = sheet('<button class="x">' + h(t('close')) + '</button><h2>' + h(msg) + '</h2>'); return s; }
  function planName(p){ return p === 'guest' ? t('guest') : t(p) || p; }
  function renderBtn(){
    var b = document.getElementById('acctBtn');
    if (!b) { var st = document.querySelector('.stats'); if (!st) return; b = document.createElement('button'); b.className = 'acct'; b.id = 'acctBtn'; st.appendChild(b); b.onclick = openPlans; }
    var signed = me.plan !== 'guest';
    b.innerHTML = signed ? (h(t('account')) + (me.plan !== 'free' ? ' <span class="pl">' + h(planName(me.plan)) + '</span>' : '')) : h(t('signin'));
  }

  async function token(){ if (!sb) return null; var s = (await sb.auth.getSession()).data.session; return s ? s.access_token : null; }
  window.__ilmAuthHeader = async function(){ var tk = await token(); return tk ? { authorization: 'Bearer ' + tk } : {}; };

  async function refresh(){
    try { var r = await fetch(API + '/v1/me', { headers: Object.assign({ 'x-ilm-device': localStorage.getItem('ilm-device') || '' }, await window.__ilmAuthHeader()) });
      if (r.ok) me = await r.json(); } catch (e) {}
    window.__ilmPlan = me.plan === 'guest' ? 'free' : me.plan;
    window.dispatchEvent(new Event('ilm-plan'));
    renderBtn();
  }

  function openPlans(reason){
    var signed = me.plan !== 'guest';
    var head = '<button class="x">' + h(t('close')) + '</button>';
    if (reason === 'limit') head += '<h2>' + h(t('limitT')) + '</h2><p class="muted">' + h(t('limitS')) + '</p>';
    else if (reason === 'founder') head += '<h2>' + h(t('bizT')) + '</h2><p class="muted">' + h(t('bizS')) + '</p>';
    else if (reason === 'trial') head += '<h2>' + h(t('upT')) + '</h2><p class="muted">' + h(t('upS')) + '</p>';
    else head += '<h2>' + h(t('heroT')) + '</h2>';
    if (me.plan === 'guest' || me.plan === 'free') head += '<p class="trialnote">' + h(t('heroS').replace('{p}', 'AED ' + PRICES.plus[period] + t(period === 'month' ? 'mo' : 'yr'))) + '</p>';
    if (me.limit) head += '<div class="meter"><i style="width:' + Math.min(100, me.used / me.limit * 100) + '%"></i></div><div class="inote" style="margin:0">' + h(t('left')(me.used, me.limit)) + '</div>';
    head += '<div class="pseg"><button data-per="month" aria-pressed="' + (period === 'month') + '">' + h(t('monthly')) + '</button><button data-per="year" aria-pressed="' + (period === 'year') + '">' + h(t('yearly')) + '</button></div>';
    var cards = ['free', 'plus', 'founder'].map(function(p){
      var cur = me.plan === p || (p === 'free' && me.plan === 'guest');
      var price = p === 'free' ? 'AED 0' : 'AED ' + PRICES[p][period] + '<small>' + h(t(period === 'month' ? 'mo' : 'yr')) + '</small>';
      if (p !== 'free' && period === 'year') price += '<div class="permo">' + h(t('perMo').replace('{m}', (PRICES[p].year / 12).toFixed(1))) + '</div>';
      var btn = cur ? '<button disabled>' + h(t('current')) + '</button>' : (p === 'free' ? '' : '<button data-up="' + p + '"' + (p === 'plus' ? ' class="hotb"' : '') + '>' + h(p === 'plus' ? t('trial') : t('upgrade')) + '</button>');
      return '<div class="pcard' + (p === 'plus' ? ' hot' : '') + '"><h3>' + h(t(p)) + '</h3><div class="pr">' + price + '</div><ul>' + t('feats')[p].map(function(f){ return '<li>' + h(f) + '</li>'; }).join('') + '</ul>' + btn + '</div>';
    }).join('');
    var foot = '<p class="inote" id="pnote"></p><p class="inote">' + h(t('agree')) + ' <a href="/terms" target="_blank">' + h(t('terms')) + '</a> ' + h(t('and')) + ' <a href="/privacy" target="_blank">' + h(t('privacy')) + '</a>.</p>';
    if (cfg && cfg.auth) foot += signed ? '<p class="inote">' + h(me.email || '') + ' · <a href="#" id="signOut">' + h(t('out')) + '</a>' + (me.plan === 'plus' || me.plan === 'founder' ? ' · <a href="#" id="manage">' + h(t('manage')) + '</a>' : '') + (NATIVE && NATIVE.iap ? ' · <a href="#" id="restore">' + h(t('restore')) + '</a>' : '') + ' · <a href="#" id="delAcct">' + h(t('del')) + '</a></p><div id="delBox"></div>' : '<div class="ifield"><button id="goSign" style="background:#0f5257">' + h(t('signin')) + '</button></div>';
    var d = sheet(head + '<div class="pgrid">' + cards + '</div>' + foot);
    d.querySelectorAll('[data-per]').forEach(function(b){ b.onclick = function(){ period = b.dataset.per; openPlans(reason); }; });
    d.querySelectorAll('[data-up]').forEach(function(b){ b.onclick = function(){ upgrade(b.dataset.up); }; });
    var gs = d.querySelector('#goSign'); if (gs) gs.onclick = openSignIn;
    var so = d.querySelector('#signOut'); if (so) so.onclick = async function(e){ e.preventDefault(); if (NATIVE && NATIVE.iap) window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'signout' })); await sb.auth.signOut(); close(); refresh(); };
    var da = d.querySelector('#delAcct'); if (da) da.onclick = function(e){ e.preventDefault();
      var box = d.querySelector('#delBox'); box.innerHTML = '<p class="inote">' + h(t('delQ')) + '</p><div class="ifield"><button id="delYes" style="background:#b4372a">' + h(t('delYes')) + '</button></div>';
      box.querySelector('#delYes').onclick = async function(){ var r = await fetch(API + '/v1/delete-account', { method: 'POST', headers: await window.__ilmAuthHeader() });
        if (r.ok) { await sb.auth.signOut(); close(); await refresh(); alertNote(t('deleted')); } else box.innerHTML = '<p class="inote">' + h(t('bad')) + '</p>'; }; };
    var rs = d.querySelector('#restore'); if (rs) rs.onclick = async function(e){ e.preventDefault(); var n = d.querySelector('#pnote'); if (n) n.textContent = t('buying'); var m = await nativeCall({ type: 'restore', userId: me.id }); await afterStore(me.plan === 'free' ? 'plus' : me.plan, m && m.ok); };
    var mg = d.querySelector('#manage'); if (mg) mg.onclick = async function(e){ e.preventDefault(); if (NATIVE && NATIVE.iap) { window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'manage' })); return; } var r = await fetch(API + '/v1/portal', { method: 'POST', headers: await window.__ilmAuthHeader() }); var j = await r.json().catch(function(){ return {}; }); if (j.url) location.href = j.url; };
  }

  var NATIVE = window.ILM_NATIVE || null; // set by the store app
  var nativeWait = null;
  window.__ilmNative = function(m){ if (m && m.type === 'buy-result' && nativeWait) { var f = nativeWait; nativeWait = null; f(m); } };
  function nativeCall(msg){ return new Promise(function(res){ nativeWait = res; window.ReactNativeWebView.postMessage(JSON.stringify(msg)); }); }
  async function afterStore(plan, ok){
    var note = document.getElementById('pnote');
    if (!ok) { if (note) note.textContent = ''; return; }
    var got = false;
    for (var i = 0; i < 12; i++) { await refresh(); if (me.plan === plan || (plan === 'plus' && me.plan === 'founder')) { got = true; break; } await new Promise(function(r){ setTimeout(r, 1500); }); }
    close(); alertNote(got ? t('bought').replace('{p}', t(me.plan)) : t('bad'));
  }

  async function upgrade(plan){
    var note = document.getElementById('pnote');
    if (NATIVE) {
      // Inside the store app, Apple/Google rules: pay only with the store's own system.
      if (!NATIVE.iap) { note.textContent = t('soon'); return; }
      if (me.plan === 'guest') { if (cfg && cfg.auth) { openSignIn(); return; } note.textContent = t('needSign'); return; }
      note.textContent = t('buying');
      var r0 = await nativeCall({ type: 'buy', plan: plan, period: period, userId: me.id });
      return afterStore(plan, r0.ok);
    }
    if (!cfg || !cfg.payments) {
      // Payments are not live yet: count the interest (no personal data) so we can see who would pay.
      fetch(API + '/v1/interest', { method: 'POST', headers: { 'content-type': 'application/json', 'x-ilm-device': localStorage.getItem('ilm-device') || '' }, body: JSON.stringify({ plan: plan, period: period }) }).catch(function(){});
      note.textContent = t('soonT'); return; }
    if (me.plan === 'guest') { if (cfg.auth) { openSignIn(); return; } note.textContent = t('needSign'); return; }
    var r = await fetch(API + '/v1/checkout', { method: 'POST', headers: Object.assign({ 'content-type': 'application/json' }, await window.__ilmAuthHeader()), body: JSON.stringify({ plan: plan, period: period }) });
    var j = await r.json().catch(function(){ return {}; });
    if (j.url) location.href = j.url; else note.textContent = t('bad');
  }

  function openSignIn(){
    var d = sheet('<button class="x">' + h(t('close')) + '</button><h2>' + h(t('emailT')) + '</h2><p class="muted">' + h(t('emailS')) + '</p>'
      + '<form class="ifield" id="f1"><input type="email" id="em" required autocomplete="email" placeholder="' + h(t('email')) + '"><button>' + h(t('send')) + '</button></form>'
      + '<form class="ifield" id="f2" hidden><input id="cd" inputmode="numeric" autocomplete="one-time-code" maxlength="8" placeholder="' + h(t('code')) + '"><button>' + h(t('verify')) + '</button></form><p class="inote" id="snote"></p>');
    var em = d.querySelector('#em'), note = d.querySelector('#snote');
    d.querySelector('#f1').onsubmit = async function(e){ e.preventDefault();
      var r = await sb.auth.signInWithOtp({ email: em.value.trim(), options: { emailRedirectTo: location.origin } });
      if (r.error) { note.textContent = t('bad'); return; } note.textContent = t('sent'); d.querySelector('#f2').hidden = false; d.querySelector('#cd').focus(); };
    d.querySelector('#f2').onsubmit = async function(e){ e.preventDefault();
      var r = await sb.auth.verifyOtp({ email: em.value.trim(), token: d.querySelector('#cd').value.trim(), type: 'email' });
      if (r.error) { note.textContent = t('bad'); return; } close(); await refresh(); openPlans(); };
    em.focus();
  }

  // Soft offer at the moment of value: once, after the 2nd finished lesson.
  window.addEventListener('ilm-lesson-done', function(e){
    if (e.detail < 2 || me.plan === 'plus' || me.plan === 'founder' || localStorage.getItem('ilm-offer')) return;
    localStorage.setItem('ilm-offer', '1'); setTimeout(function(){ openPlans('trial'); }, 2500);
  });
  window.__ilmPaywall = function(code){ refresh().then(function(){ openPlans(code); }); };

  async function init(){
    try { cfg = await (await fetch(API + '/v1/config')).json(); } catch (e) { cfg = null; }
    if (cfg && cfg.auth && window.supabase) {
      sb = window.supabase.createClient(cfg.auth.url, cfg.auth.anonKey, { auth: { persistSession: true, detectSessionInUrl: true } });
      sb.auth.onAuthStateChange(function(){ refresh(); });
    }
    await refresh();
    var p = new URLSearchParams(location.search);
    if (p.get('upgraded')) { history.replaceState(null, '', location.pathname); openPlans(); }
    new MutationObserver(function(){ if (!document.getElementById('acctBtn')) renderBtn(); }).observe(document.body, { childList: true, subtree: true });
    document.getElementById('langBtn') && document.getElementById('langBtn').addEventListener('click', function(){ setTimeout(renderBtn, 0); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
