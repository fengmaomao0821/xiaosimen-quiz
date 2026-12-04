# -*- coding: utf-8 -*-
"""
把早期自制题库（WorkBuddy 2026-11-21 项目，AI 生成的单选题）
筛重、打乱选项、映射到现有单元后，写成 data-source 标准格式。

做法
  1. 只保留结构完好的单选（4 选项、答案 A-D、选项不重复）。
  2. 与现有 js/data.js 比对：题干完全相同或 bigram Jaccard >= 0.70 视为重复，剔除。
  3. 选项确定性打乱（种子取题干 md5，每次结果一致），同步重算答案下标。
     解析里没有引用选项字母，打乱不会让解析失效。
  4. 按"旧教材章节 -> 新教材单元"映射表挂单元；跨单元的 4 处按关键词再分，
     分不清的挂 第99单元 未分类。

用法： python tools/import_workbuddy.py
输出： data-source/扩展题库-WorkBuddy-{地理,历史,生物,道法}.json
"""
import json, os, re, io, random, hashlib, collections

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.dirname(HERE)
SRC = os.path.join(APP, "data-source")
WB = os.path.join(os.path.dirname(APP), "_work", "yiben", "wb_all.json")

CN = "七八九"
SUBJ = {"dili": ("geo", "地理"), "lishi": ("his", "历史"),
        "shengwu": ("bio", "生物"), "daode": ("pol", "道法")}

# 旧章节 -> (年级, 学期, 单元号, 单元名)
MAP = {
    "dili": {
        "七上·第二章 陆地和海洋": (7, "上", 3, "陆地和海洋"),
        "七上·第三章 天气与气候": (7, "上", 4, "天气与气候"),
        "七上·第四章 居民与聚落": (7, "上", 5, "居民与文化"),
        "七上·第五章 发展与合作": (7, "上", 6, "发展与合作"),
        "七下·第六章 亚洲": (7, "下", 7, "我们生活的大洲——亚洲"),
        "七下·第七章 邻近的地区和国家": (7, "下", 8, "我们邻近的地区和国家"),
        "七下·第八章 东半球其他地区和国家": (7, "下", 9, "东半球其他的地区和国家"),
        "七下·第九章 西半球的国家": (7, "下", 10, "西半球的国家"),
        "七下·第十章 极地地区": (7, "下", 11, "极地地区"),
        "八上·第一章 从世界看中国": (8, "上", 1, "从世界看中国"),
        "八上·第二章 中国的自然环境": (8, "上", 2, "中国的自然环境"),
        "八上·第三章 中国的自然资源": (8, "上", 3, "中国的自然资源"),
        "八上·第四章 中国的经济发展": (8, "上", 4, "中国的经济发展"),
        "八下·第五章 中国的地理差异": (8, "下", 6, "中国的地理差异"),
        "八下·第六章 北方地区": (8, "下", 7, "北方地区"),
        "八下·第七章 南方地区": (8, "下", 8, "南方地区"),
        "八下·第八章 西北地区": (8, "下", 9, "西北地区"),
        "八下·第九章 青藏地区": (8, "下", 10, "青藏地区"),
        "八下·第十章 中国在世界中": (8, "下", 11, "奋进中的中国"),
    },
    "lishi": {
        "七上·第一单元 史前时期": (7, "上", 1, "史前时期：原始社会与中华文明的起源"),
        "七上·第二单元 夏商周时期": (7, "上", 2, "夏商周时期：奴隶制王朝的更替和向封建社会的过渡"),
        "七上·第三单元 秦汉时期": (7, "上", 3, "秦汉时期：统一多民族封建国家的建立和巩固"),
        "七上·第四单元 三国两晋南北朝": (7, "上", 4, "三国两晋南北朝时期：孕育统一和民族交融"),
        "七下·第一单元 隋唐时期": (7, "下", 1, "隋唐时期：繁荣与开放的时代"),
        "七下·第二单元 辽宋夏金元时期": (7, "下", 2, "辽宋夏金元时期：民族关系发展和社会变化"),
        "七下·第三单元 明清时期": (7, "下", 3, "明清时期（至鸦片战争前）：统一多民族封建国家的巩固与发展"),
        "八上·第一单元 中国开始沦为半殖民地半封建社会": (8, "上", 1, "中国开始沦为半殖民地半封建社会"),
        "八上·第二单元 近代化早期探索与民族危机加剧": (8, "上", 2, "早期现代化的初步探索和民族危机加剧"),
        "八上·第三单元 资产阶级民主革命与中华民国建立": (8, "上", 3, "资产阶级民主革命与中华民国的建立"),
        "八上·第四单元 新民主主义革命的开始": (8, "上", 4, "新民主主义革命的兴起"),
        "八上·第五单元 从国共合作到国共对峙": (8, "上", 5, "从国共合作到农村革命根据地的建立"),
        "八上·第六单元 中华民族的抗日战争": (8, "上", 6, "中华民族的抗日战争"),
        "八上·第七单元 解放战争": (8, "上", 7, "人民解放战争"),
        "八下·第一单元 中华人民共和国的成立和巩固": (8, "下", 1, "中华人民共和国成立和社会主义制度建立"),
        "八下·第二单元 社会主义制度建立与建设探索": (8, "下", 2, "社会主义建设道路的探索"),
        "八下·第三单元 中国特色社会主义道路": (8, "下", 3, "改革开放与中国特色社会主义的开创"),
        "八下·第四单元 民族团结与祖国统一": (8, "下", 4, "中国特色社会主义迈向21世纪"),
        "八下·第五、六单元 国防科技与社会生活": (8, "下", 99, "未分类"),
    },
    "shengwu": {
        "七上·第二单元 生物体的结构层次": (7, "上", 1, "生物和细胞"),
        "七上·第三单元 生物圈中的绿色植物": (7, "下", 3, "植物的生活"),
        "八上·第五单元 生物圈中的其他生物": (7, "上", 2, "多种多样的生物"),
        "八上·第六单元 生物多样性及其保护": (8, "上", 5, "生物与环境"),
        "八下·第七单元 生物的生殖和发育": (8, "下", 6, "生命的延续和发展"),
        "八下·第八单元 生物的遗传与变异": (8, "下", 6, "生命的延续和发展"),
        "八下·第九单元 生物的进化": (8, "下", 6, "生命的延续和发展"),
        "八下·第十单元 生物多样性及其保护": (8, "上", 5, "生物与环境"),
    },
    "daode": {
        "七上·第一单元 成长的节拍": (7, "上", 1, "少年有梦"),
        "七上·第二单元 友谊的天空": (7, "上", 2, "成长的时空"),
        "七上·第三单元 师长情谊": (7, "上", 2, "成长的时空"),
        "七上·第四单元 生命的思考": (7, "上", 3, "珍爱我们的生命"),
        "七下·第一单元 青春时光": (7, "下", 1, "珍惜青春时光"),
        "七下·第二单元 做情绪情感的主人": (7, "下", 2, "焕发青春活力"),
        "七下·第三单元 在集体中成长": (7, "下", 99, "未分类"),
        "七下·第四单元 走进法治天地": (7, "下", 4, "生活在法治社会"),
        "八上·第一单元 走进社会生活": (8, "上", 1, "走进社会生活"),
        "八上·第二单元 遵守社会规则": (8, "上", 2, "维护社会秩序"),
        "八上·第三单元 勇担社会责任": (8, "上", 3, "勇担社会责任"),
        "八上·第四单元 维护国家利益": (8, "上", 4, "维护国家利益"),
        "八下·第一单元 坚持宪法至上": (8, "下", 1, "坚持宪法至上"),
        "八下·第二单元 理解权利义务": (8, "下", 2, "理解权利义务"),
        "八下·第三单元 人民当家作主": (8, "下", 3, "认识国家制度"),
    },
}

# 跨单元章节：关键词命中则改挂，否则用上面 MAP 的默认
SPLIT = {
    ("dili", "七上·第一章 地球和地图"): (
        ["地图", "比例尺", "等高线", "图例", "经纬网", "指向标", "海拔", "分层设色", "地形图"],
        (7, "上", 2, "地图"), (7, "上", 1, "地球")),
    ("shengwu", "七上·第一单元 生物和生物圈"): (
        ["生态", "食物链", "食物网", "生物圈", "生产者", "消费者", "分解者", "非生物", "环境"],
        (8, "上", 5, "生物与环境"), (7, "上", 1, "生物和细胞")),
    ("shengwu", "七下·第四单元 生物圈中的人"): (
        ["神经", "激素", "内分泌", "反射", "免疫", "传染病", "眼", "耳", "大脑", "青春期", "血糖", "调节"],
        (8, "上", 4, "人体生理与健康（二）"), (7, "下", 4, "人体生理与健康（一）")),
    ("daode", "八下·第四、五单元 国家机构与法治中国"): (
        ["法治", "法律", "依法", "宪法", "违宪", "监督", "诉讼"],
        (8, "下", 5, "建设法治中国"), (8, "下", 4, "走近国家机构")),
}


def norm(s):
    return re.sub(r"[^\u4e00-\u9fffA-Za-z0-9]", "", s or "")


def bigrams(s):
    s = norm(s)
    return set(s[i:i + 2] for i in range(len(s) - 1)) or {s}


def load_current():
    raw = io.open(os.path.join(APP, "js", "data.js"), encoding="utf-8").read()
    return json.loads(raw[raw.index("{"):].rstrip().rstrip(";"))


def main():
    cur = load_current()
    curN = set(norm(q["t"]) for q in cur["qs"])
    curB = [bigrams(q["t"]) for q in cur["qs"]]
    wb = json.load(io.open(WB, encoding="utf-8"))
    stat = collections.Counter()

    keep = []
    for q in wb:
        o = q.get("o") or []
        if q.get("a") not in "ABCD" or len(o) != 4 or len(set(o)) != 4:
            stat["跳过·结构异常"] += 1
            continue
        t = q["q"].strip()
        if norm(t) in curN:
            stat["跳过·同题重复"] += 1
            continue
        b = bigrams(t)
        hi = max((len(b & c) / len(b | c) for c in curB), default=0.0)
        if hi >= 0.70:
            stat["跳过·高相似重复"] += 1
            continue
        keep.append(q)
    print("结构+查重后保留 %d 题" % len(keep), dict(stat))

    out = collections.defaultdict(list)
    mapped = collections.Counter()
    for q in keep:
        s, ch = q["s"], q.get("ch", "")
        if (s, ch) in SPLIT:
            kws, hit_box, miss_box = SPLIT[(s, ch)]
            box = hit_box if any(k in q["q"] for k in kws) else miss_box
        elif ch in MAP.get(s, {}):
            box = MAP[s][ch]
        else:
            print("  ! 未映射章节", s, ch)
            stat["跳过·章节未知"] += 1
            continue
        g, sem, no, name = box
        opts = list(q["o"])
        ai = "ABCD".index(q["a"])
        seed = int(hashlib.md5(norm(q["q"]).encode("utf-8")).hexdigest()[:8], 16)
        perm = [0, 1, 2, 3]
        random.Random(seed).shuffle(perm)          # perm[旧下标] = 新下标
        newopts = [None] * 4
        for old in range(4):
            newopts[perm[old]] = opts[old]
        newans = "ABCD"[perm[ai]]
        sub_key, cn = SUBJ[s]
        item = {
            "id": "xwb_%s_%s" % (sub_key, hashlib.md5(norm(q["q"]).encode("utf-8")).hexdigest()[:8]),
            "stage": "junior_high", "subjectKey": sub_key,
            "grade": g, "semester": sem,
            "questionType": "single_choice", "difficultyStars": 1,
            "text": q["q"].strip(),
            "options": {k: v for k, v in zip("ABCD", newopts)},
            "answer": newans,
            "analysis": (q.get("exp") or "").strip(),
            "knowledgePoints": [],
            "source": "%s年级%s册 第%d单元 %s" % (CN[g - 7], sem, no, name),
            "figureSvg": None,
            "_origin": "早期自制题库（%s）" % ch,
        }
        out[sub_key].append(item)
        mapped[(sub_key, g, sem, no, name)] += 1

    print("\n各科入库：")
    total = 0
    for k in ("geo", "his", "bio", "pol"):
        arr = out[k]
        total += len(arr)
        if not arr:
            continue
        doc = {"format": "wrong-notebook-question-bank", "version": 1,
               "subject": arr[0]["subjectKey"],
               "credit": "早期自制练习题库（WorkBuddy 2026-11-21，AI 生成单选，已筛重并按规则打乱选项）。仅供个人学习使用。",
               "count": len(arr), "questions": arr}
        name = "扩展题库-WorkBuddy-%s.json" % SUBJ_NAME[k]
        json.dump(doc, open(os.path.join(SRC, name), "w", encoding="utf-8"),
                  ensure_ascii=False, indent=1)
        print("  %s %d 题 -> %s" % (SUBJ_NAME[k], len(arr), name))
    print("合计 %d 题" % total)

    print("\n落到单元（前 20）：")
    for (k, g, sem, no, name), n in sorted(mapped.items(), key=lambda t: (t[0][0], t[0][1], t[0][2], t[0][3]))[:20]:
        print("  %s %d%s 第%d单元 %s  +%d" % (k, g, sem, no, name, n))

    # 打乱后答案分布自检
    dist = collections.Counter()
    for arr in out.values():
        for it in arr:
            dist[it["answer"]] += 1
    print("\n打乱后答案分布：", dict(sorted(dist.items())))


SUBJ_NAME = {"geo": "地理", "his": "历史", "bio": "生物", "pol": "道法"}

if __name__ == "__main__":
    main()