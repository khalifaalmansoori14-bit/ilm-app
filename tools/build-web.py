"""Turn the Claude prototype (ilm-app/index.html) into the standalone web app used by the website and the phone app."""
import sys, re, pathlib
src, out, adapter = map(pathlib.Path, sys.argv[1:4])
s = src.read_text()
def rep(old, new, count=1):
    global s
    n = s.count(old)
    if n < count: sys.exit(f'pattern not found ({n}): {old[:70]}')
    s = s.replace(old, new)
# phone-friendly head: safe areas, install as an app, theme colour
rep('<meta name="viewport" content="width=device-width,initial-scale=1">',
    '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n'
    '<meta name="theme-color" content="#060a12">\n<link rel="manifest" href="/manifest.webmanifest">\n'
    '<link rel="icon" href="/icon-192.png">\n<link rel="apple-touch-icon" href="/icon-192.png">\n'
    '<meta name="apple-mobile-web-app-capable" content="yes">\n<meta name="mobile-web-app-capable" content="yes">')
rep('</style>', '''
/* standalone app additions */
.top{padding-top:max(clamp(22px,3.5vw,40px),calc(env(safe-area-inset-top) + 12px))}
main{padding-bottom:calc(60px + env(safe-area-inset-bottom))}
.realpic{margin:0 0 12px;border-radius:18px;overflow:hidden;background:#eef3f2}
.realpic img{display:block;width:100%;max-height:340px;object-fit:cover}
.realpic figcaption{font-size:12px;padding:6px 12px;color:#566664}.realpic figcaption a{color:inherit}
.who .dot.has{padding:0;overflow:hidden}.who .dot.has img{width:100%;height:100%;object-fit:cover;border-radius:50%}
</style>''')
# real photo above the drawing on the "What is it?" card
rep('<div class="pic" id="pic"></div>', '<figure class="realpic" data-wiki="${esc(sj.wiki||sj.name)}" hidden></figure><div class="pic" id="pic"></div>')
# real portraits in "Who's who"
rep('<span class="dot">${ic(w&&w.icon)}</span>', '<span class="dot" data-wiki="${esc(w&&w.name)}">${ic(w&&w.icon)}</span>')
# Explore: the 3 modes become 3 big blocks (shared with build-claude.py)
from modes import add_mode_blocks
add_mode_blocks(rep)
# outside Claude, the 'no AI' note means the Ilm server is unreachable
rep("noAI:'AI lessons need Claude’s permission. Here is a sample lesson so you can try the app.'", "noAI:'Can’t reach Ilm right now. Here is a sample lesson so you can try the app.'")
rep("noAI:'الدروس بالذكاء الاصطناعي تحتاج إذن Claude. هذا درس تجريبي لتجربة التطبيق.'", "noAI:'تعذّر الاتصال بـ Ilm الآن. هذا درس تجريبي لتجربة التطبيق.'")
# platform adapter runs before the app
account = adapter.with_name('account.js').read_text()
rep('<script>\n{', '<script src="/supabase.js"></script>\n<script>\n' + adapter.read_text() + '\n' + account + '\n</script>\n<script>\nif("serviceWorker" in navigator&&location.protocol==="https:")navigator.serviceWorker.register("/sw.js").catch(()=>{});\n{')
out.write_text(s)
print('ok', len(s))
