import sys
from PIL import Image, ImageDraw, ImageFont
def make(size, path, pad=0.0, round_=True):
    S = size*4
    im = Image.new("RGBA", (S, S), (0,0,0,0) if round_ else (15,82,87,255))
    d = ImageDraw.Draw(im)
    if round_: d.rounded_rectangle([0,0,S-1,S-1], radius=int(S*0.22), fill=(15,82,87,255))
    # coral sun (the 'spark' of learning) and wheel arcs
    cx, cy, r = S*0.5, S*0.42, S*0.24*(1-pad)
    cols = [(255,107,74),(76,196,136),(255,196,87),(120,170,255)]
    for i,c in enumerate(cols):
        d.arc([cx-r,cy-r,cx+r,cy+r], start=i*90+8, end=i*90+82, fill=c, width=int(S*0.05*(1-pad)))
    d.ellipse([cx-r*0.32,cy-r*0.32,cx+r*0.32,cy+r*0.32], fill=(255,107,74))
    f = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", int(S*0.17*(1-pad)))
    t = "Ilm"; w = d.textlength(t, font=f)
    d.text((cx-w/2, S*0.70), t, font=f, fill=(255,255,255))
    im.resize((size,size), Image.LANCZOS).save(path)
out = sys.argv[1]; m = sys.argv[2]
make(192, f"{out}/icon-192.png"); make(512, f"{out}/icon-512.png")
make(1024, f"{m}/icon.png", round_=False)            # iOS adds its own rounded corners
make(1024, f"{m}/adaptive-icon.png", pad=0.25, round_=False)
make(1284, f"{m}/splash.png", pad=0.45, round_=False)
