"""Explore: the 3 modes as 3 big blocks (user request 2026-12-05). Used by build-web.py and build-claude.py."""
def add_mode_blocks(rep):
    rep("$('modeLearn').textContent=L('learnLabel');$('modeBiz').textContent=L('bizLabel');$('modeGoal').textContent=L('goalLabel');",
        "const mb=(id,i,l,d)=>{$(id).innerHTML=`<span class=\"mi\">${ic(i)}</span><b>${esc(L(l))}</b><small>${esc(S.lang==='ar'?d[1]:d[0])}</small>`};"
        "mb('modeLearn','book','learnLabel',['See the whole picture of any topic','افهم الصورة الكاملة لأي موضوع']);"
        "mb('modeBiz','building','bizLabel',['Costs, roadmap and skills to open it','التكاليف وخريطة الطريق والمهارات']);"
        "mb('modeGoal','target','goalLabel',['A learning path for your job or goal','مسار تعلّم لوظيفتك أو هدفك']);")
    rep('<div class="seg" role="group">', '<div class="seg modes" role="group">')
    rep('</style>', """
.seg.modes{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;background:none;padding:0;margin:10px 0 18px;width:100%}
.seg.modes button{display:flex;flex-direction:column;align-items:flex-start;gap:4px;text-align:start;background:var(--card);border:1.5px solid var(--line);border-radius:18px;padding:14px;min-height:120px;box-shadow:none}
.seg.modes button .mi{display:grid;place-items:center;width:40px;height:40px;border-radius:12px;background:var(--soft);color:var(--teal);font-size:22px;margin-bottom:4px}
.seg.modes button b{font-size:16px;line-height:1.2}.seg.modes button small{font-size:12.5px;line-height:1.35;color:var(--muted);font-weight:400}
.seg.modes button[aria-pressed=true]{border-color:var(--coral);background:var(--card);box-shadow:0 4px 14px rgba(255,107,74,.18)}
.seg.modes button[aria-pressed=true] .mi{background:var(--coral);color:#fff}
@media(max-width:520px){.seg.modes{grid-template-columns:1fr;gap:8px}.seg.modes button{display:grid;grid-template-columns:40px minmax(0,1fr);column-gap:12px;row-gap:0;align-items:center;min-height:0;padding:12px 14px}.seg.modes button .mi{grid-row:span 2;margin:0}}
</style>""")
