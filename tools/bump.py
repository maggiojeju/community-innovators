# 배포 전에 실행: HTML의 import map 버전을 바꿔 새로고침만으로 새 js를 받게 해요.
import re, time, glob
v = str(int(time.time()))
for h in glob.glob("*.html"):
    s = open(h, encoding="utf-8").read()
    open(h, "w", encoding="utf-8").write(re.sub(r"\?v=\d+", "?v=" + v, s))
print(v)
