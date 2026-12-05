# NVDA 价格情绪看板

公开静态站，模版来自 [TSLA 价格情绪看板](https://tsla-dashboard.netlify.app/)，计分引擎相同，**默认参数已按 NVDA 自身回测重调**，不再沿用 TSLA 的短中期纯价格方案。

**仅整理公开价格信息，非买卖建议。** 历史分位不等于未来分布。对 NVDA，默认分数更接近动量读法，不是简单的低买高卖。页面上的「买入区 / 减仓区」是原模版标签，不要按字面当作交易指令。

## 怎么打分

默认配置（2026-11 用站点自带 `compute()` / `robustness()` / `episodeStats()`，在 2011-11-14 至 2026-11-11 的 Yahoo 复权收盘上网格搜索后选定）：

- 窗口：30 / 60 / 90 / 180 / 360 个交易日涨跌幅
- 权重：`[0.50, 0.30, 0.20, 0, 0]`（偏重 30 日，保留 60/90；180/360 在滑块里保留，默认权重为 0）
- 距 52 周高点回撤权重：`0.15`（约占合成权重的 13%）
- 分档阈值：`[10, 30, 70, 90]` → 过冷 / 冷 / 中性 / 热 / 过热
- 滚动分位窗口：1260 个交易日；最少样本 500；分数再做 5 日平滑

在 250 日前瞻、以 2020-02-12 对半切分时：过冷为稳健不利，热为稳健有利；冷两段同号略弱但未过 5pp 线；过热前后段翻脸。没有任何一组合理参数能让经典的「冷买热卖」在 NVDA 上稳定成立。调参过程见 `tuning-notes.md`。

每一日的分位数只用当日及之前的数据滚动计算，不含前视偏差。页面打开后全部计算在浏览器本地完成，不上传任何内容。

## 数据

- 基线文件：`data/nvda.json`（`tk=nvda.us`，`src=yahoo-adjclose`）
- 优先 Yahoo Finance 15 年日线复权收盘价（`includeAdjustedClose=true`），应急源为 [Stooq `nvda.us`](https://stooq.com/q/d/l/?s=nvda.us&i=d)
- 站点打开后先走同源 `/api/yahoo`（Vercel Function 服务端拉 Yahoo），失败再回退到原来的公共 CORS 代理，把基线增量更新到最新交易日
- 若当日常规时段尚未收盘、或 Yahoo 返回空收盘价，解析逻辑会跳过无效 bar，不会填造价格。盘后报价不计入官方收盘。

重新打包基线（需先自行下载 Yahoo chart JSON）：

```bash
node scripts/pack-and-score.mjs --yahoo /path/to/yahoo-chart.json
```

脚本会调用页面里同一套 `packRows()` / `compute()`，写出 `data/nvda.json` 并打印当前分数。

## 如何重新部署

这是纯静态站，不需要后端。

- **Vercel**（当前托管）：在仓库根目录（本目录）部署，项目名 `nvda-dashboard`。当前生产地址：https://nvda-sentiment-board.vercel.app/ （`nvda-dashboard.vercel.app` 已被他人占用，不要用那个地址）。可用 Vercel 控制台上传，或：

  ```bash
  vercel --prod --yes
  ```

- **Netlify**：把本目录拖到 Netlify Drop，或 `netlify deploy --prod --dir .`。

部署后确认这两个地址都返回 200：

- `/`
- `/data/nvda.json`

## 目录

```
index.html              # 单页看板
data/nvda.json          # 打包后的日线基线
vercel.json             # 缓存与 CORS 头
scripts/pack-and-score.mjs
tuning-notes.md         # NVDA 计分重调备忘
README.md
```
