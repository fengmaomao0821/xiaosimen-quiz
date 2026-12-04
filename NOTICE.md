# 数据来源与许可

## 1. 题库数据（1376 题）

- 来源仓库：[margrop/wrong-notebook](https://github.com/margrop/wrong-notebook)（小马 AI 错题本共享题库）
- 来源集：`taxonomy`，上游 [xiaoyang111222/cn-math-taxonomy](https://github.com/xiaoyang111222/cn-math-taxonomy)
- 许可：**CC-BY-NC-4.0**（署名 · 非商业性使用）
- 获取日期：2026-11-11（随本仓库 `data-source/` 一同再分发，保留原 `collection.json` 与来源链接）
- 转换说明：按题目 `source` 字段拆出年级、册次、单元；`knowledgePoints` 去重后建索引；四选一选项还原为 A–D 数组；未改动题干、答案与解析内容。
- 上游声明：知识图谱与题库仍需一线教师审核；答案与解析不保证完全准确，教学使用前请核对。商业使用需向原作者单独授权。

## 1.1 真题补充（384 题，2026-12-04 加入）

- 地理 130 题：来自 [jimmyhk0918-design/geography-question-bank](https://github.com/jimmyhk0918-design/geography-question-bank)，为海南／海口 初中地理会考真题与模拟卷的结构化整理。**仅收录原本带官方答案的 4 套**；另 3 套原卷缺答案页，未收录。
- 历史 254 题：来自 [zwbyln/zhongkao-bank](https://github.com/zwbyln/zhongkao-bank)，中考真题与各地月考卷，按题干去重后取初中历史部分。
- 章节归属：由 `tools/import_extra.py` 按关键词规则 + 相似度自动挂载到对应单元；无法判定的一律放进「未分类」单元，不猜答案、不猜章节。
- 配图：地理真题截图统一压缩为 WebP（宽 720）存于 `img/geo/`，随题目懒加载。
- 版权：真题版权归原出题单位；此处仅为个人学习使用，页面 `noindex`，权利人如认为不宜公开请开 Issue，核实后立即移除。

## 2. 答题模板（60 条）

- 内容：历史 30 条、道德与法治 30 条，均属七年级上册。
- 来源：纸质教辅《答题模板·速记活用》的 OCR 整理，版权归原出版者所有。
- 用途：仅作个人学习与背诵使用，不用于任何商业用途，不随本项目提供任何扫描件或原始图片。
- 处理说明：只保留题干、考频、答案要点、答题公式与速记；不收录「典例精析」板块；页面加 `noindex`，不主动推广。
- 下架：权利人如认为内容不宜公开，请在本仓库开 Issue，核实后立即移除相关条目。

## 3. 代码

`index.html`、`app.js`、`sw.js`、`tools/` 下的脚本为本项目自写，可自由参考使用。

## 4. 免责

本项目为个人学习工具，与上述任何出版社、机构无关，不代表其观点，也未获其背书。题库内容请以教材与教师讲解为准。