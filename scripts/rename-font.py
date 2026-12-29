"""把得意黑改名为 Yitang Display。

得意黑使用 SIL OFL 1.1，保留字体名为 Smiley 与 得意黑。网站会裁剪字形，属于修改版，
按许可证第 3 条不能继续使用保留名。版权、作者、许可证记录原样保留。
只在更换上游字体版本时运行一次：
    python3 scripts/rename-font.py SmileySans-Oblique.ttf YitangDisplay.ttf
再压成 assets/fonts/YitangDisplay.woff2。
"""
import sys
from fontTools.ttLib import TTFont

src, dst = sys.argv[1:3]
font = TTFont(src)
new = {1: "Yitang Display", 3: "Yitang Display;based on 2.0.1", 4: "Yitang Display", 6: "YitangDisplay-Regular", 16: "Yitang Display"}
table = font["name"]
table.names = [n for n in table.names if not (n.langID == 2052 and n.nameID in (1, 4, 16, 17))]
for n in table.names:
    if n.nameID in new:
        n.string = new[n.nameID]
font.save(dst)
left = [str(n) for n in TTFont(dst)["name"].names if n.nameID in (1, 3, 4, 6, 16) and ("Smiley" in str(n) or "得意黑" in str(n))]
assert not left, left
print("ok", dst)
