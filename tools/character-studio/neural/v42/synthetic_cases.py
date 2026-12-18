"""Original synthetic illustrations; no personal photos or remote sources."""
from pathlib import Path
import sys
from PIL import Image, ImageDraw

W, H = 640, 832
INK = "#202940"

def picture(kind):
    img = Image.new("RGBA", (W, H))
    d = ImageDraw.Draw(img)
    def poly(p, c):
        d.polygon(p, fill=c)
        d.line([*p, p[0]], fill=INK, width=5, joint="curve")
    def ellipse(b, c, line=5):
        d.ellipse(b, fill=c, outline=INK if line else None, width=line)
    teal, navy, clay, skin = (
        ("#15aeb1", "#246a9f", "#e2a036", "#f3c497"),
        ("#883fa9", "#433578", "#61c5c3", "#a77858"),
        ("#d75644", "#415f55", "#e6bb57", "#deaa8a"),
    )[kind]
    x = (155, 205, 177)[kind]
    # Visible lower garment, shoes, arms and deliberately distinct headwear.
    for a, b in ((x + 48, 306), (336, W - x - 48)):
        poly([(a,542),(b,542),(b+18,743),(a-13,743)],navy)
        ellipse((a-25,710,b+25,767),clay)
    for a, b, flip in ((x-63,x+84,1),(W-x+63,W-x-84,-1)):
        elbow = (a-14*flip,517-38*kind)
        d.line([(b,360),elbow,(a+4*flip,571-56*kind)],fill=INK,width=53,joint="curve")
        d.line([(b,360),elbow,(a+4*flip,571-56*kind)],fill=skin,width=42,joint="curve")
        ellipse((a-15,548-56*kind,a+26,587-56*kind),skin)
    if kind == 1:
        poly([(x+39,337),(W-x-39,337),(W-x+29,566),(x-29,566)],teal)
        d.line([(x-10,525),(W-x+10,525)],fill=clay,width=20)
    else:
        poly([(x+5,362),(x+88,315),(W-x-88,315),(W-x-5,362),(W-x-33,432),
              (W-x-72,413),(W-x-43,560),(x+43,560),(x+72,413),(x+33,432)],teal)
        d.line([(320,354),(320,555)], fill=clay, width=11)
    ellipse((x+28,89,W-x-28,326),skin)
    if kind == 0:
        poly([(x+22,181),(x+44,79),(x+143,54),(W-x-50,62),(W-x-13,150),
              (W-x+10,168),(x+58,166)],navy)
        d.line([(x+35,145),(W-x-17,154)],fill=clay,width=14)
    elif kind == 1:
        for k in range(7):
            a=x+25+31*k
            ellipse((a,70+(k%2)*13,a+58,170+(k%3)*8),"#4d343a")
    else:
        ellipse((x+32,54,W-x-32,171),clay)
        d.rounded_rectangle((x+10,132,W-x-10,174),radius=17,fill=navy,outline=INK,width=5)
    for center in (282,358):
        ellipse((center-21,191,center+21,226),"#f8e8bf")
        ellipse((center-8,196,center+9,222),INK,0)
        if kind == 1:
            ellipse((center-32,178,center+32,241),None)
    if kind == 1: d.line([(312,202),(328,202)],fill=INK,width=5)
    d.arc((290,223,353,283),start=16,end=168,fill=INK,width=7)
    if kind == 2:
        poly([(241,328),(402,321),(389,358),(243,359)],clay)
        poly([(382,350),(417,351),(411,466),(376,453)],clay)
        d.line([(227,372),(412,525)],fill=clay,width=14)
        d.rounded_rectangle((368,493,458,566),radius=14,fill="#b46639",outline=INK,width=5)
    return img

if __name__ == "__main__":
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    for i, name in enumerate(("jacket-cap", "dress-glasses", "scarf-bag")):
        picture(i).save(out / (name + ".png"))
