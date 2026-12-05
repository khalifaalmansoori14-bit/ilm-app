/* Ilm platform adapter (standalone app + website).
   Inside Claude, window.claude already exists and nothing here runs.
   Everywhere else, lessons come from the Ilm server (/v1/sample), which holds the AI key. */
(function(){
  if (window.claude && window.claude.use) { window.__ilmInClaude = true; return; }
  var API = (window.ILM_API || '').replace(/\/$/, '');
  var dev = localStorage.getItem('ilm-device');
  if (!dev) { dev = 'd' + Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('ilm-device', dev); }
  var native = window.ReactNativeWebView;
  function err(code, msg){ var e = new Error(msg || code); e.code = code; return e; }
  var sample = async function(prompt, opts){
    opts = opts || {};
    var res;
    try {
      var auth = window.__ilmAuthHeader ? await window.__ilmAuthHeader() : {};
      res = await fetch(API + '/v1/sample', { method: 'POST', headers: Object.assign({ 'content-type': 'application/json', 'x-ilm-device': dev }, auth), body: JSON.stringify({ prompt: String(prompt), tier: opts.modelTier || 'default' }) });
    } catch (e) { throw err('offline'); }
    if (res.status === 402) { var j = await res.json().catch(function(){ return {}; }); if (window.__ilmPaywall) window.__ilmPaywall(j.code || 'limit'); throw err('limit'); }
    if (res.status === 429) throw err('rate_limited');
    if (!res.ok || !res.body) throw err('failed', 'HTTP ' + res.status);
    var reader = res.body.getReader(), dec = new TextDecoder(), text = '';
    for (;;) {
      var r = await reader.read(); if (r.done) break;
      text += dec.decode(r.value, { stream: true });
      if (opts.onText) { try { opts.onText({ text: text }); } catch (e) {} }
    }
    if (text.indexOf('\u0000ERR') !== -1) throw err('failed');
    return { text: text };
  };
  var tts = {
    speak: function(t, o){
      var lang = o && o.language === 'ar' ? 'ar' : 'en';
      if (native) { native.postMessage(JSON.stringify({ type: 'speak', text: t, lang: lang })); return Promise.resolve(); }
      if (!('speechSynthesis' in window)) return Promise.resolve();
      speechSynthesis.cancel(); var u = new SpeechSynthesisUtterance(t); u.lang = lang === 'ar' ? 'ar-SA' : 'en-US'; speechSynthesis.speak(u); return Promise.resolve();
    },
    stop: function(){ if (native) native.postMessage(JSON.stringify({ type: 'stop' })); else if ('speechSynthesis' in window) speechSynthesis.cancel(); }
  };
  var ready = fetch(API + '/v1/health').then(function(r){ return r.ok; }).catch(function(){ return false; });
  window.claude = { use: async function(cap){
    if (cap === 'sample') { if (await ready) return sample; throw err('not_granted'); }
    if (cap === 'tts') return tts;
    throw err('unavailable');
  } };
})();

/* Real photos from Wikipedia / Wikimedia Commons (free licences only). */
(function(){
  var cache = {};
  function lookup(title){
    if (!title) return Promise.resolve(null);
    if (cache[title]) return cache[title];
    var u = 'https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&redirects=1&prop=pageimages|pageprops&piprop=thumbnail|name&pithumbsize=640&pilicense=free&titles=' + encodeURIComponent(title);
    return cache[title] = fetch(u).then(function(r){ return r.json(); }).then(function(j){
      var pages = j && j.query && j.query.pages; if (!pages) return null;
      var p = pages[Object.keys(pages)[0]];
      if (!p || p.missing !== undefined || (p.pageprops && p.pageprops.disambiguation !== undefined) || !p.thumbnail) return null;
      return { src: p.thumbnail.source, file: p.pageimage, page: p.title };
    }).catch(function(){ return null; });
  }
  function fill(el){
    if (el.dataset.done) return; el.dataset.done = '1';
    lookup(el.dataset.wiki).then(function(ph){
      if (!ph) return;
      var img = new Image(); img.alt = ph.page; img.referrerPolicy = 'no-referrer';
      img.onload = function(){
        if (el.classList.contains('realpic')) {
          el.textContent = ''; el.appendChild(img);
          var c = document.createElement('figcaption');
          var a = document.createElement('a'); a.href = 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(ph.file || ''); a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'Photo: Wikimedia Commons';
          c.appendChild(a); el.appendChild(c); el.hidden = false;
        } else { el.textContent = ''; el.appendChild(img); el.classList.add('has'); }
      };
      img.src = ph.src;
    });
  }
  function scan(root){ (root.querySelectorAll ? root : document).querySelectorAll('[data-wiki]').forEach(fill); }
  new MutationObserver(function(ms){ ms.forEach(function(m){ m.addedNodes.forEach(function(n){ if (n.nodeType === 1) { if (n.dataset && n.dataset.wiki) fill(n); scan(n); } }); }); })
    .observe(document.documentElement, { childList: true, subtree: true });
})();
