# 배포 전에 실행: HTML의 import map을 js/ 파일 목록으로 다시 쓰고 버전을 바꿔, 새로고침만으로 새 js를 받게 해요.
import re, time, glob, os, json
v = str(int(time.time()))
mods = sorted(f for f in os.listdir("js") if f.endswith(".js"))
im = '<script type="importmap">' + json.dumps({"imports": {f"./js/{m}": f"./js/{m}?v={v}" for m in mods}}, separators=(",", ":")) + "</script>"
for h in glob.glob("*.html"):
    s = open(h, encoding="utf-8").read()
    if '<script type="importmap">' not in s: continue
    s = re.sub(r'<script type="importmap">.*?</script>', lambda _: im, s, flags=re.S)
    open(h, "w", encoding="utf-8").write(s)
print(v, len(mods))
