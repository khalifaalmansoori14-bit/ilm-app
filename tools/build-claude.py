"""Turn the prototype (prototype/index.html) into the version that runs as a Claude artifact.
Usage: python3 tools/build-claude.py prototype/index.html out.html
Inside Claude there is no network, no download link and no Web Share, so: photos become drawn tiles, and the share card is saved with Claude's downloads capability."""
import sys, pathlib
from modes import add_mode_blocks
src, out = map(pathlib.Path, sys.argv[1:3])
s = src.read_text()
def rep(old, new, count=1):
    global s
    n = s.count(old)
    if n < count: sys.exit(f'pattern not found ({n}): {old[:70]}')
    s = s.replace(old, new)
rep('<title>Ilm daily tutor</title>', '<title>Ilm daily tutor</title>\n<meta name="claude:search" content="Ilm is an AI tutor with one short, visual lesson a day. Spin a 3D knowledge globe to pick a field, swipe through picture cards and take a quiz, or explore any topic, plan a business and build a learning path for a goal. Dark, neon, futuristic look, in English and Arabic.">')
add_mode_blocks(rep)
# always dark, whatever theme the viewer picks
rep('</style>', ':root,:root[data-theme]{color-scheme:dark}\n.mi,.shl i.on{color:var(--neo)!important}.seg.modes button[aria-pressed=true] .mi{color:#fff!important}\n#wheel{overflow:visible}\n</style>')
rep("const dark=th==='dark'||(th!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches);", 'const dark=true;')
# plans do not exist inside Claude
rep("${plan()==='plus'||plan()==='founder'?'':esc(g('shieldPlus'))}", '')
# share card: save the picture through Claude
rep('<script>\n{', '<script>window.__ilmInClaude=true</script>\n<script>\n{')
a = s.index(" try{if(navigator.canShare"); b = s.index("n.textContent=g('shared')}", a) + len("n.textContent=g('shared')}")
s = s[:a] + """ const n=$('shareNote');try{const dl=await window.claude.use('downloads');if(!dl)throw 0;await dl.save({filename:'ilm-lesson.png',data:blob});if(n)n.textContent=g('shared')}
 catch(e){try{await navigator.clipboard.writeText(text);if(n)n.textContent=S.lang==='ar'?'نُسخ النص. الصقه أينما شئت.':'Text copied. Paste it anywhere.'}catch(x){}}}""" + s[b:]
# photos are blocked inside Claude: don't ask for them
rep("q=String(q||'').trim().slice(0,90);if(!q)return Promise.resolve(null);", "return Promise.resolve(null);")
# the moving wall on Explore gets drawn, glowing tiles instead of photos
rep('const ic=(k,cls=', 'window.__ilmIC=IC;\nconst ic=(k,cls=')
ICONS = 'globe column road atom building coin target palette rocket castle sword water globe column brain castle leaf bulb crown fire chart fire bolt brain'.split()
rep("function makeWall(){", "const WART=" + repr(ICONS) + ",WCOL=['#ff5a3c','#ffb03d','#ff2bd6','#a35bff','#00d5ff','#ffd23d','#3ddc84','#ff7ac0','#6fa8ff','#ff8a3d','#ff3d5e','#1fb6ff'];\nfunction makeWall(){")
rep("photo(x[2]||x[0],true).then(u=>{if(!u)return;const i=img(u);i.onload=()=>i.classList.add('on');b.prepend(i)})",
    "const k=+b.dataset.w;b.style.setProperty('--wc',WCOL[(k*5)%12]);const at=document.createElement('i');at.className='wart';at.innerHTML=`<svg class=\"i\" viewBox=\"0 0 24 24\" aria-hidden=\"true\">${window.__ilmIC[WART[k]]||''}</svg>`;b.prepend(at)")
rep('</style>', """.pwall button{background:radial-gradient(90% 90% at 80% 10%,color-mix(in srgb,var(--wc) 75%,#fff 10%),transparent 70%),linear-gradient(140deg,color-mix(in srgb,var(--wc) 45%,#0a1020),#0a1020)}
.pwall .wart{position:absolute;inset:0;display:grid;place-items:center;padding-bottom:22px;font-size:46px;color:#fff;filter:drop-shadow(0 0 12px var(--wc))}
.pwall .wart svg{stroke-width:1.5}
</style>""")
out.write_text(s)
print('ok', len(s))
