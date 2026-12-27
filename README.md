# PulseTie

[Open PulseTie](https://loaff123.github.io/pulsetie/) · [简体中文](#简体中文)

Eight links line up in the opening example. Switch patterns and all eight change. An event at 1.83 s on clock A could land near 0.775 s or 1.975 s on clock B. Averaging those answers would put it in an impossible gap.

PulseTie compares two time-ordered logs of the same trigger source when a camera or recorder missed some pulses or picked up extra edges. It finds every pairing pattern with the most matches under bounded offset, drift and jitter. It shows the pairs shared by all best patterns and the possible B times for an event on A. You can inspect a proposed tie-break before trusting a sync.

## Try a recorded example

Run from the project directory with Node 24. No packages or network required.

```sh
node cli.mjs pipe
```

Expect a score of 83, one pattern and 83 shared links. These elapsed readings came from two processes on one Linux host. The capture script hid different events in each log. The projection for a held-out event includes the measured B time of 1,754,869 µs. This checks the pipeline on real timestamps. Camera performance remains untested.

```sh
node cli.mjs demo
node cli.mjs solve examples/loop.json > result.json
node cli.mjs verify examples/loop.json result.json
node cli.mjs csv examples/loop.json > pairs.csv
```

The demo returns two patterns with score 8 and an empty `forced` array. Verification replays the same solver. See [the report](REPORT.md) for independent checks, timings and a case where even a unique optimum is wrong.

## Use the browser offline

In a clean copy run `python3 -m http.server 3000 --bind 127.0.0.1` and visit [the local tool](http://127.0.0.1:3000/). The browser needs HTTP for modules and the worker. Inputs stay in memory in the tab. Save before reloading.

1. Compare the two diagrams with the arrow buttons. Spacing shows sequence order. Check the precise time bands below the event.
2. Check an independent record for A4. B1 and B5 select different patterns. The buttons preview compatible patterns. Exports retain the entire solution.
3. Open **Edit inputs**. Paste JSON or use **Paste two timestamp columns** and **Replace both arrays in JSON**. Use one integer per line on each side. Review the bounds before **Run alignment**. A filled event field overrides the JSON query.

## Input and output

Pick one edge polarity and channel. Split at resets. Convert each device's elapsed time to whole microseconds using its nominal frequency and allow for rounding. Account for different origins in the offset. Use unique keys and plain integer literals.

```json
{"a":[10000,20000,30000,40000,50000],"b":[10000,20000,30000,39989,40011,50000],"offset":[-20,20],"ppm":500,"tol":10,"query":40000}
```

Run `node cli.mjs fork` for that input. Four of five links are shared. The two closed ranges in µs are [39990,39999] and [40001,40010].

| Field | Units and limits |
| --- | --- |
| a, b | 1–2000 strictly increasing timestamps each, 0–86,400,000,000 µs |
| offset | [lower, upper] for B at A = 0, each within ±86,400,000,000 µs |
| ppm | Maximum absolute relative rate error, 0–10,000 parts per million |
| tol | Maximum absolute residual per pair in B units, 0–1,000,000 µs |
| query | A time to map, 0–86,400,000,000 µs |

Each B gap and each A gap scaled by the slowest allowed rate must exceed twice the tolerance. The solver rejects larger than 2,000 candidate pairs, 4,096 optimal patterns or 200,000 output pairs. The JSON text limit is 128,000 characters. Shorten the window or use independently justified bounds if necessary.

JSON uses zero-based indices and exact fractions in µs or signed ppm. Each pattern includes its query range and clock settings attaining each end. `ranges` merges overlapping projections. `ask.answers` lists [B index, number of compatible patterns] with -1 for unmatched. The CSV and interface use one-based indices. Import fraction columns as text in spreadsheets.

A shared match depends on a constant rate and a maximum-count objective. Missing endpoints can favour a false alignment. A range describes possible clock readings before additional measurement noise. Treat times outside the log as extrapolations. Validate against independent markers before using any alignment.

## Reproduce

See [runtime.lock](runtime.lock) for tested versions. The Python reference uses the standard library. Only browser tests need the pinned Python packages and a system `chromium` executable. Use new output paths for each build.

```sh
node --test test.mjs
python3 -B reference.py
node --max-old-space-size=256 benchmark.mjs > benchmark-run.json
python3 -B release.py PulseTie.zip
python3 -B release.py --site PulseTie-site.zip
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -B browser.py shots
```

[MIT license](LICENSE). The site ships original code and examples without third-party runtime libraries.

## 简体中文

默认案例有两套方案，都能对齐 8 对脉冲，却没有一对相同。A 端 1.83 秒的事件，在 B 端可能接近 0.775 秒或 1.975 秒。取平均值会落在不可行的空档里。

PulseTie 用于核查相机和记录仪收到的同源触发信号。它允许漏记和额外边沿，枚举偏移、匀速漂移和误差范围内配对数最多的全部方案，给出共有配对、查询时间区间和能达到端点的时钟参数。

- 在项目目录用 Node 24 运行 `node cli.mjs pipe`，可离线复跑 Linux 双进程实测记录。两边分别隐藏部分事件后，找回全部 83 对共有事件。该实验没有使用实体相机。
- 用 `node cli.mjs demo` 查看重复序列。按上面的本地服务命令启动网页，切换简中，核查 A4 对应 B1 还是 B5。按钮只预览，导出保留所有最优解。刷新前请保存。
- 在“编辑输入”粘贴上方 JSON，或粘贴两列整数微秒并替换数组。先筛选相同通道和边沿方向，遇到时钟重置要分段。offset 表示 A 为零时 B 的范围，ppm 限制相对速率偏差，tol 限制每对的绝对残差，query 是 A 端待换算时刻。单独填写查询值可覆盖 JSON 中的值。
- 每端限一天内 1–2000 个严格递增的时间戳。B 端间隔和按最低速率折算的 A 端间隔都须大于两倍容差。上限为 2000 对候选、4096 套方案、累计 20 万对输出。JSON 从 0 编号，界面和 CSV 从 1 编号。分数列按文本导入。
- 共有配对只在模型内成立。周期信号错过首尾时，唯一最优解也可能错位。区间未计入新测量的噪声，外推需谨慎。请用独立标记复核。复现命令见上节，[技术报告](REPORT.md)保留了反例、对照结果和适用边界。采用 [MIT 许可](LICENSE)。
