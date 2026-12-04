# -*- coding: utf-8 -*-
"""
把小四门题库（margrop 开源题库 4 份 JSON）+ 万唯答题模板（知识库/data/templates.json）
合并成一个前端可直接加载的 data.js。

用法： python tools/build_data.py
输出： js/data.js
"""
import json, os, re, sys, collections

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.dirname(HERE)
ROOT = os.path.dirname(APP)
# 优先用随仓库分发的 data-source，其次用同级目录里的原始题库
_bank = os.path.join(APP, "data-source")
BANK = _bank if os.path.isdir(_bank) else os.path.join(ROOT, "小四门题库-margrop")
_tpl = os.path.join(APP, "data-source", "答题模板-七年级上册-60条.json")
TPL = _tpl if os.path.exists(_tpl) else os.path.join(ROOT, "知识库", "data", "templates.json")
OUT = os.path.join(APP, "js", "data.js")

SUBJECTS = [
    {"k": "geo", "n": "地理", "abbr": "地", "file": "地理题库-初中-236题.json", "license": "CC-BY-NC-4.0"},
    {"k": "his", "n": "历史", "abbr": "史", "file": "历史题库-初中-536题.json", "license": "CC-BY-NC-4.0"},
    {"k": "bio", "n": "生物", "abbr": "生", "file": "生物题库-初中-264题.json", "license": "CC-BY-NC-4.0"},
    {"k": "pol", "n": "政治", "abbr": "政", "file": "政治题库-初中-340题.json", "license": "CC-BY-NC-4.0"},
]
TPL_SUBJECT = {"历史": "his", "道德与法治": "pol"}
GRADE_CN = {"七": 7, "八": 8, "九": 9}
SEM_ORDER = {"上": 0, "下": 1, "全": 2}


def parse_source(src):
    """'七年级上册 第3单元 秦汉时期：…' -> (7, '上', 3, '秦汉时期：…')"""
    m = re.match(r"([七八九])年级(上|下|全)册\s*第(\d+)单元\s*(.+)$", src or "")
    if not m:
        return None
    return GRADE_CN[m.group(1)], m.group(2), int(m.group(3)), m.group(4).strip()


def main():
    kps, kp_index = [], {}

    def kp_id(name):
        if name not in kp_index:
            kp_index[name] = len(kps)
            kps.append(name)
        return kp_index[name]

    units, unit_index = [], {}

    def unit_id(subj, g, sem, no, name):
        key = (subj, g, sem, no)
        if key not in unit_index:
            unit_index[key] = len(units)
            units.append({"k": "%s-%d%s-%d" % (subj, g, sem, no), "s": subj, "g": g,
                          "h": sem, "no": no, "n": name, "c": 0})
        return unit_index[key]

    qs, problems = [], []

    def add_file(path, subj_key, tag=""):
        data = json.load(open(path, encoding="utf-8"))
        assert data["format"] == "wrong-notebook-question-bank" and data["version"] == 1
        n = 0
        for q in data["questions"]:
            parsed = parse_source(q.get("source"))
            if not parsed:
                problems.append(("source无法解析" + tag, subj_key, q["id"], q.get("source")))
                continue
            g, sem, no, name = parsed
            ui = unit_id(subj_key, g, sem, no, name)
            units[ui]["c"] += 1
            opts = q.get("options") or {}
            letters = sorted(opts)
            if len(letters) != 4 or letters != ["A", "B", "C", "D"]:
                problems.append(("选项异常" + tag, subj_key, q["id"], letters))
                continue
            ans = (q.get("answer") or "").strip()
            if ans not in letters:
                problems.append(("答案异常" + tag, subj_key, q["id"], ans))
                continue
            item = {
                "i": q["id"],
                "u": ui,
                "t": q["text"],
                "o": [opts[k] for k in letters],
                "a": letters.index(ans),
                "e": q.get("analysis") or "",
                "p": [kp_id(k) for k in (q.get("knowledgePoints") or [])],
                "d": q.get("difficultyStars") or 2,
            }
            if q.get("figureSvg"):
                item["f"] = q["figureSvg"]
            qs.append(item)
            n += 1
        return n

    for sub in SUBJECTS:
        add_file(os.path.join(BANK, sub["file"]), sub["k"])

    # 外部真题（会考/中考），已由 tools/import_extra.py 整理成同一格式
    EXTRA = [("geo", "扩展题库-地理-会考真题.json"), ("his", "扩展题库-历史-真题.json"),
             # 早期自制题库，已由 tools/import_workbuddy.py 筛重+打乱选项
             ("geo", "扩展题库-WorkBuddy-地理.json"),
             ("his", "扩展题库-WorkBuddy-历史.json"),
             ("bio", "扩展题库-WorkBuddy-生物.json"),
             ("pol", "扩展题库-WorkBuddy-道法.json")]
    extra_n = {}
    for key, name in EXTRA:
        p = os.path.join(BANK, name)
        if os.path.exists(p):
            extra_n[key] = add_file(p, key, "（真题）")

    # 册次只有上/下；单元按 学科 -> 年级 -> 学期 -> 单元号 排序
    order = {s["k"]: i for i, s in enumerate(SUBJECTS)}

    def ukey(u):
        return (order[u["s"]], u["g"], SEM_ORDER.get(u["h"], 9), u["no"])

    pairs = sorted(enumerate(units), key=lambda t: ukey(t[1]))
    remap = {old: new for new, (old, _) in enumerate(pairs)}
    units = [u for _, u in pairs]
    for q in qs:
        q["u"] = remap[q["u"]]

    # 万唯答题模板
    tpl = []
    if os.path.exists(TPL):
        doc = json.load(open(TPL, encoding="utf-8"))
        items = doc["items"] if isinstance(doc, dict) and "items" in doc else doc
        for it in items:
            g = GRADE_CN.get((it.get("grade") or "")[0:1], 7)
            sem = "下" if "下册" in (it.get("grade") or "") else "上"
            tpl.append({
                "i": it["id"], "s": TPL_SUBJECT.get(it.get("subject"), "his"), "g": g, "h": sem,
                "tp": it.get("topic") or "", "pt": it.get("point") or "", "no": it.get("no"),
                "f": it.get("freq") or 0, "ty": it.get("type") or "背", "q": it.get("question") or "",
                "a": it.get("answer") or [], "fo": it.get("formula") or "", "ti": it.get("tip") or "",
                "mn": it.get("mnemonic") or "",
            })
        tpl.sort(key=lambda x: (order.get(x["s"], 9), x["no"] or 0))

    payload = {
        "v": 1,
        "updated": "2026-12-05",
        "subjects": [{"k": s["k"], "n": s["n"], "abbr": s["abbr"], "license": s["license"]} for s in SUBJECTS],
        "kps": kps,
        "units": units,
        "qs": qs,
        "tpl": tpl,
        "credit": "题库数据：margrop/wrong-notebook 共享题库（上游 cn-math-taxonomy，CC-BY-NC-4.0）；真题补充：jimmyhk0918-design 地理会考卷、zwbyln 中考真题汇编；自制补充：早期练习题库 626 道（已筛重、选项乱序）；答题模板：万唯《答题模板·速记活用》OCR 整理，仅供个人学习。",
    }

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    js = "window.QB=" + json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + ";\n"
    open(OUT, "w", encoding="utf-8").write(js)

    # ---- 报告 ----
    print("输出:", OUT, "%.1f KB" % (len(js.encode("utf-8")) / 1024))
    print("题目 %d / 单元 %d / 知识点 %d / 模板 %d" % (len(qs), len(units), len(kps), len(tpl)))
    svg = sum(len(q.get("f", "")) for q in qs)
    print("内嵌 SVG 图 %d 道，共 %.1f KB" % (sum(1 for q in qs if q.get("f")), svg / 1024))
    print("\n学科 x 册次：")
    for sub in SUBJECTS:
        row = collections.Counter()
        for q in qs:
            u = units[q["u"]]
            if u["s"] == sub["k"]:
                row["%d%s" % (u["g"], u["h"])] += 1
        print("  %s  %s  合计%d" % (sub["n"], "  ".join("%s:%d" % (k, row[k]) for k in sorted(row)), sum(row.values())))
    if problems:
        print("\n跳过/异常 %d 条：" % len(problems))
        for p in problems[:20]:
            print("   ", p)
    else:
        print("\n无异常条目")


if __name__ == "__main__":
    main()