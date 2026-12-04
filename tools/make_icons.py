# -*- coding: utf-8 -*-
"""生成小四门 App 图标（180/192/512），2x2 四色方块 + 书本底纹"""
import os
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.dirname(HERE)
OUT = os.path.join(APP, "icons")
os.makedirs(OUT, exist_ok=True)

S = 1024
BG = (245, 243, 238)
INK = (32, 38, 43)
COLORS = [(46, 125, 111), (162, 75, 50), (74, 122, 43), (58, 94, 168)]  # 地 史 生 政

img = Image.new("RGB", (S, S), BG)
d = ImageDraw.Draw(img)

# 背景：细网格，像答题卡
for i in range(0, S, 64):
    d.line([(i, 0), (i, S)], fill=(232, 228, 218), width=2)
    d.line([(0, i), (S, i)], fill=(232, 228, 218), width=2)

# 四色方块（2x2），带白底描边
pad = 168
gap = 44
cell = (S - pad * 2 - gap) // 2
r = 56
for idx, c in enumerate(COLORS):
    x = pad + (idx % 2) * (cell + gap)
    y = pad + (idx // 2) * (cell + gap)
    # 白底
    d.rounded_rectangle([x - 14, y - 14, x + cell + 14, y + cell + 14], radius=r + 12, fill=(255, 255, 255))
    d.rounded_rectangle([x, y, x + cell, y + cell], radius=r, fill=c)
    # 每块里：一个白点 + 两条白杠，像题卡上的勾选
    cy = y + cell // 2
    d.ellipse([x + 46, cy - 92, x + 46 + 52, cy - 40], fill=(255, 255, 255))
    d.rounded_rectangle([x + 120, cy - 78, x + cell - 46, cy - 54], radius=12, fill=(255, 255, 255))
    d.rounded_rectangle([x + 46, cy + 12, x + cell - 46, cy + 38], radius=13, fill=(255, 255, 255))
    d.rounded_rectangle([x + 46, cy + 68, x + cell - 120, cy + 92], radius=12, fill=(255, 255, 255, 210))

img.save(os.path.join(OUT, "icon-512.png"), "PNG")
img.resize((192, 192), Image.LANCZOS).save(os.path.join(OUT, "icon-192.png"), "PNG")
img.resize((180, 180), Image.LANCZOS).save(os.path.join(OUT, "icon-180.png"), "PNG")
# 苹果 splash 不需要；再存一份 1024 供商店/备用
img.save(os.path.join(OUT, "icon-1024.png"), "PNG")
print("icons ->", OUT)
for f in sorted(os.listdir(OUT)):
    print("  ", f, os.path.getsize(os.path.join(OUT, f)), "B")