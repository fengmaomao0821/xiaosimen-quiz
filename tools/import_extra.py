# -*- coding: utf-8 -*-
"""
把新找到的外部真题题库整理成本项目 data-source 的标准格式。

来源
  地理：jimmyhk0918-design/geography-question-bank（海南/海口 会考真题与模拟，仅取有官方答案的 4 套）
  历史：zwbyln/zhongkao-bank（中考真题，去重后取初中部分）

做法
  1. 用现有 236/536 道带“册次+单元+知识点”标注的题做参照，按字符 bigram + IDF 余弦找最近邻，
     把新题挂到最像的那道题的单元与知识点上（万唯七上阶段卷先限定在七上范围内找）。
  2. 相似度低于阈值的，书名仍按最近邻定，单元统一挂“未分类”，满足“映射不上就归未分类”。
  3. 地理配图下载后压成 WebP，落到 app/img/geo/。

用法： python tools/import_extra.py
输出： data-source/扩展题库-地理-会考真题.json
       data-source/扩展题库-历史-真题.json
       img/geo/*.webp
"""
import json, os, re, math, urllib.request, urllib.parse, collections

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.dirname(HERE)
SCAN = os.path.join(os.path.dirname(APP), "_work", "scan")
SRC = os.path.join(APP, "data-source")
CDN = "https://cdn.jsdelivr.net/gh/jimmyhk0918-design/geography-question-bank@main/geography_bank"

BASE = {"geo": "地理题库-初中-236题.json", "his": "历史题库-初中-536题.json"}
SUBJ_KEY = {"geo": "geography", "his": "history"}


def bigrams(s):
    s = re.sub(r"[\s，。、；：？！“”‘’（）()《》【】,.;:?!\"'\-—…·]", "", s or "")
    return {s[i:i + 2] for i in range(len(s) - 1)} if len(s) > 1 else {s}


class Index(object):
    def __init__(self, docs):
        """docs: [(text, meta)]"""
        df = collections.Counter()
        grams = []
        for text, meta in docs:
            g = bigrams(text)
            grams.append((g, meta))
            for x in g:
                df[x] += 1
        n = len(grams)
        self.idf = {k: math.log((n + 1.0) / (v + 0.5)) for k, v in df.items()}
        self.docs = [(self.vec(g), meta) for g, meta in grams]

    def vec(self, g):
        v = {x: self.idf.get(x, 1.0) for x in g}
        norm = math.sqrt(sum(w * w for w in v.values())) or 1.0
        return {x: w / norm for x, w in v.items()}

    def top(self, text, k=5, keep=None):
        qv = self.vec(bigrams(text))
        out = []
        for dg, meta in self.docs:
            if keep and not keep(meta):
                continue
            s = sum(w * qv.get(x, 0.0) for x, w in dg.items())
            out.append((s, meta))
        out.sort(key=lambda t: -t[0])
        return out[:k]


def load_base(subj):
    d = json.load(open(os.path.join(SRC, BASE[subj]), encoding="utf-8"))
    docs = []
    for q in d["questions"]:
        m = re.match(r"([七八九])年级(上|下)册\s*第(\d+)单元\s*(.+)$", q.get("source") or "")
        if not m:
            continue
        docs.append((q["text"], {
            "g": int("七八九".index(m.group(1))) + 7, "h": m.group(2),
            "no": int(m.group(3)), "un": m.group(4).strip(),
            "kp": (q.get("knowledgePoints") or [""])[0],
        }))
    return d, Index(docs)


def kp_book(docs):
    """知识点 -> 它所在的册次单元"""
    out = {}
    for _, m in docs:
        if m["kp"]:
            out[m["kp"]] = (m["g"], m["h"], m["no"], m["un"])
    return out


def assign(idx, text, prior_book=None, strong=0.16, book_of_kp=None, unit=None):
    """先规则、再相似度。unit 给定时只在该单元内挑节。"""
    import map_rules as R
    meta = None
    conf = 0.0
    if book_of_kp is not None:
        kp = R.match_geo(text)
        if kp and kp in book_of_kp:
            g, h, no, un = book_of_kp[kp]
            meta = {"g": g, "h": h, "no": no, "un": un, "kp": kp}
            conf = 1.0
    if meta is None and unit is not None:
        k = idx.top(text, 5, keep=lambda m: (m["g"], m["h"], m["no"]) == unit)
        if k and k[0][0] > 0:
            meta = dict(k[0][1])
            conf = k[0][0]
    if meta is None:
        best = idx.top(text, 5, keep=(lambda m: (m["g"], m["h"]) == prior_book) if prior_book else None)
        if not best:
            return None, 0.0
        s, m = best[0]
        meta = dict(m)
        conf = s
        if s < strong:
            meta["no"] = 99
            meta["un"] = "未分类"
            meta["kp"] = ""
    return meta, conf


def clean(s):
    s = (s or "").strip()
    s = re.sub(r"^【解析】\s*", "", s)
    s = re.sub(r"\n{2,}", "\n", s)
    return s.strip()


def build_geo():
    sets = [
        ("hainan_2025_exam", "2025 年海南地理会考真题", None),
        ("wanwei_grade7_stage_2026", "2026 万唯七年级上册阶段卷", (7, "上")),
        ("wanwei_comprehensive_2026", "2026 万唯地理综合卷", None),
        ("yiben_geography_prediction_2026", "2026 一本地理预测卷", None),
    ]
    base, idx = load_base("geo")
    book_of_kp = kp_book(idx.docs)
    out, stat = [], collections.Counter()
    for key, title, prior in sets:
        d = json.load(open(os.path.join(SCAN, "geo_%s.json" % key), encoding="utf-8"))
        for q in d["questions"]:
            ans = (q.get("answer") or "").strip().upper()
            opts = q.get("options") or {}
            if ans not in ("A", "B", "C", "D") or len(opts) < 4:
                stat["跳过·无答案或选项不全"] += 1
                continue
            stem = (q.get("stem") or "").strip()
            gp = (q.get("group_prompt") or "").strip()
            text = (gp + "\n" + stem) if gp else stem
            query = stem + " " + " ".join(str(v) for v in opts.values())
            meta, sc = assign(idx, query, prior, book_of_kp=book_of_kp)
            if not meta:
                stat["跳过·无法定位"] += 1
                continue
            item = {
                "id": "xgeo_%s_%s" % (key.split("_")[0], str(q.get("number")).zfill(2)),
                "stage": "junior_high", "subjectKey": "geography",
                "grade": meta["g"], "semester": meta["h"],
                "questionType": "single_choice", "difficultyStars": 2,
                "text": text,
                "options": {k: opts[k] for k in "ABCD"},
                "answer": ans,
                "analysis": clean(q.get("explanation") or ""),
                "knowledgePoints": [meta["kp"]] if (meta["kp"] and meta["no"] != 99) else [],
                "source": "%s年级%s册 第%d单元 %s" % ("七八九"[meta["g"] - 7], meta["h"], meta["no"], meta["un"]),
                "figureSvg": None,
                "_origin": title,
                "_score": round(sc, 2),
                "_set": key,
                "_imgs": q.get("images") or [],
            }
            stat["导入"] += 1
            if meta["no"] == 99:
                stat["归入未分类"] += 1
            out.append(item)
    return out, stat


HIS_FILES = ["tb-lishi-7.json", "zk-lishi-8.json", "zk_zk-lishi-9.json",
             "zk_zhongkao-yuwen-lishi.json", "zk_tongbu-yuwen-lishi.json"]


def build_his():
    base, idx = load_base("his")
    seen, out = set(), []
    stat = collections.Counter()
    for f in HIS_FILES:
        p = os.path.join(SCAN, f)
        if not os.path.exists(p):
            continue
        d = json.load(open(p, encoding="utf-8"))
        arr = d if isinstance(d, list) else (d.get("items") or [])
        for q in arr:
            if q.get("subject") != "history":
                continue
            opts = q.get("options") or []
            ok = [o for o in opts if o.get("is_correct")]
            if len(opts) != 4 or not ok:
                stat["跳过·答案异常"] += 1
                continue
            stem = re.sub(r"\s+", " ", (q.get("stem") or "")).strip()
            key = re.sub(r"[\s（）()]", "", stem)[:40]
            if key in seen:
                stat["跳过·重复"] += 1
                continue
            seen.add(key)
            passage = (q.get("passage") or "").strip()
            text = stem
            if passage and not passage.startswith("【原题出处】"):
                text = passage + "\n" + stem
            letters = [o["key"] for o in opts]
            correct = ok[0]
            import map_rules as R
            unit = R.match_his_unit(text)
            prior = R.SCOPE_BOOK.get((q.get("content_scope") or "").strip())
            meta, sc = assign(idx, stem + " " + " ".join(str(o.get("text") or "") for o in opts),
                              prior_book=prior, unit=unit)
            if not meta:
                stat["跳过·无法定位"] += 1
                continue
            ana = clean(correct.get("option_analysis") or "")
            item = {
                "id": "xhis_%s" % re.sub(r"\W", "", str(q.get("id") or key))[:12],
                "stage": "junior_high", "subjectKey": "history",
                "grade": meta["g"], "semester": meta["h"],
                "questionType": "single_choice", "difficultyStars": 2,
                "text": text,
                "options": {o["key"]: o["text"] for o in opts},
                "answer": correct["key"],
                "analysis": ana,
                "knowledgePoints": [meta["kp"]] if (meta["kp"] and meta["no"] != 99) else [],
                "source": "%s年级%s册 第%d单元 %s" % ("七八九"[meta["g"] - 7], meta["h"], meta["no"], meta["un"]),
                "figureSvg": None,
                "_origin": "中考真题·" + (q.get("source") or "")[:40],
                "_score": round(sc, 2),
            }
            stat["导入"] += 1
            if meta["no"] == 99:
                stat["归入未分类"] += 1
            out.append(item)
    return out, stat


def fetch_images(items):
    """把已下载到 _work/scan/imgs 的原图压成 WebP，回填 figureSvg。"""
    from PIL import Image
    dst = os.path.join(APP, "img", "geo")
    os.makedirs(dst, exist_ok=True)
    done, fail = 0, 0
    for it in items:
        imgs = it.pop("_imgs", [])
        if not imgs:
            continue
        html, names = [], []
        for i, rel in enumerate(imgs[:3]):
            name = re.sub(r"[^a-z0-9]+", "_", it["id"].lower()) + "_%d.webp" % (i + 1)
            path = os.path.join(dst, name)
            src = os.path.join(SCAN, "imgs", it["_set"], os.path.basename(rel))
            if not os.path.exists(path):
                if not os.path.exists(src):
                    fail += 1
                    print("   缺图", it["id"], rel)
                    continue
                im = Image.open(src).convert("RGB")
                w, h = im.size
                if w > 720:
                    im = im.resize((720, int(h * 720.0 / w)), Image.LANCZOS)
                im.save(path, "WEBP", quality=72, method=5)
                done += 1
            names.append("img/geo/" + name)
        if names:
            it["figureSvg"] = "".join('<img src="%s" alt="题图" loading="lazy">' % n for n in names)
    print("图片：新增 %d，失败 %d" % (done, fail))


def main():
    geo, gstat = build_geo()
    his, hstat = build_his()
    for it in geo:
        it.pop("_origin", None)
    fetch_images(geo)
    for it in geo:
        it.pop("_set", None)

    print("地理：", dict(gstat))
    print("历史：", dict(hstat))

    def dump(items, name, credit):
        doc = {"format": "wrong-notebook-question-bank", "version": 1,
               "subject": items[0]["subjectKey"], "credit": credit,
               "count": len(items), "questions": items}
        path = os.path.join(SRC, name)
        json.dump(doc, open(path, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        print("写出", name, len(items), "题")

    dump(geo, "扩展题库-地理-会考真题.json",
         "来源 jimmyhk0918-design/geography-question-bank（海南/海口 会考真题与模拟卷整理），仅供个人学习使用。")
    dump(his, "扩展题库-历史-真题.json",
         "来源 zwbyln/zhongkao-bank（中考真题汇编），仅供个人学习使用。")

    # 抽样看映射质量
    print("\n地理映射抽样：")
    for it in geo[:5]:
        print("  %.2f %s | %s" % (it["_score"], it["source"], it["text"][:34].replace("\n", " ")))
    print("\n历史映射抽样：")
    for it in his[:5]:
        print("  %.2f %s | %s" % (it["_score"], it["source"], it["text"][:34].replace("\n", " ")))
    low = [x for x in geo + his if x["_score"] < 0.3]
    print("\n低相似度（归未分类）%d 条" % len(low))


if __name__ == "__main__":
    main()