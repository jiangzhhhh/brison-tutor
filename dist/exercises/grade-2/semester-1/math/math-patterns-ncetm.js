// 供口答或纸笔作答的图文题。按解题方法分组，page 对应原 PDF 页码。
window.MathPatternsPaper = [
  {
    id: "near-ten",
    items: [
      {
        title: "每组少 1 个，积只减 1 吗？",
        page: 41,
        content: `
          <ul data-pinyin><li><strong>动脑筋。</strong>乔恩说，每组的 10 比 9 多 1，所以把 10 的乘法表里每个积都减去 1，就能得到 9 的乘法表。他说得对吗？</li></ul>
        `
      },
    ]
  },
  {
    id: "nine-patterns",
    items: [
      {
        title: "从相邻的积推算 3 的乘法",
        page: 13,
        content: `
          <p data-pinyin="">观察 3 的乘法表。你发现了什么规律？试着补全表中的空格。</p>
          <div aria-label="题目表格" class="table-wrap" role="region" tabindex="0">
          <table aria-label="按 3 找相邻倍数的对应表">
          <thead>
          <tr><th scope="col">组数</th><th scope="col">× 3</th><th scope="col">找相邻的倍数</th><th scope="col">算式</th>
          </tr>
          </thead>
          <tbody>
          <tr><th scope="row">0</th><td>0</td><td></td><td></td>
          </tr>
          <tr><th scope="row">1</th><td>3</td><td></td><td></td>
          </tr>
          <tr><th scope="row">2</th><td>6</td><td></td><td></td>
          </tr>
          <tr><th scope="row">3</th><td aria-label="留空" class="table-highlight"></td><td>↓ + 3</td><td>3 × 3 = 2 × 3 + 3</td>
          </tr>
          <tr><th scope="row">4</th><td>12</td><td></td><td></td>
          </tr>
          <tr><th scope="row">5</th><td>15</td><td></td><td></td>
          </tr>
          <tr><th scope="row">6</th><td>18</td><td></td><td></td>
          </tr>
          <tr><th scope="row">7</th><td aria-label="留空" class="table-highlight-back"></td><td>↑ − 3</td><td>7 × 3 = 8 × 3 − 3</td>
          </tr>
          <tr><th scope="row">8</th><td>24</td><td></td><td></td>
          </tr>
          <tr><th scope="row">9</th><td>27</td><td></td><td></td>
          </tr>
          <tr><th scope="row">10</th><td>30</td><td></td><td></td>
          </tr>
          <tr><th scope="row">11</th><td>33</td><td></td><td></td>
          </tr>
          <tr><th scope="row">12</th><td>36</td><td></td><td></td>
          </tr>
          </tbody>
          </table></div>
          <figure><img alt="金色兔子朝右，绿色兔子朝左" height="64" loading="lazy" src="math-patterns-ncetm-figures/p13-rabbits.webp" width="460"/>
          </figure>
          <div aria-label="数轴" class="figure-scroll" role="region" tabindex="0"><div aria-label="数轴刻度 0、3、6、9、12、15、18、21、24、27、30。从 6 到 9（+3）。从 24 到 21（−3）" role="img"><div aria-hidden="true" class="line-track" style="--line-width:22rem"><div class="line-tick"><span>0</span></div><div class="line-tick"><span>3</span></div><div class="line-tick"><span>6</span></div><div class="line-tick" data-marked=""><span>9</span></div><div class="line-tick"><span>12</span></div><div class="line-tick"><span>15</span></div><div class="line-tick"><span>18</span></div><div class="line-tick" data-marked=""><span>21</span></div><div class="line-tick"><span>24</span></div><div class="line-tick"><span>27</span></div><div class="line-tick"><span>30</span></div><div class="line-jump" style="--from:22.727%;--distance:9.0909%"><span>+3</span></div><div class="line-jump" data-back="" style="--from:68.182%;--distance:9.0909%"><span>−3</span></div></div></div></div>
          <p><small>原图数轴的两处标注印作“+4”和“−4”。图上实际从 6 跳到 9、从 24 跳到 21，与上方算式一致，应为 +3 和 −3。</small></p>
          <div aria-label="题目表格" class="table-wrap" role="region" tabindex="0">
          <table aria-label="6 行 3 列点阵，前五行蓝色，第六行红色">
          <thead>
          <tr><th scope="col">×</th><th scope="col">1</th><th scope="col">2</th><th scope="col">3</th>
          </tr>
          </thead>
          <tbody>
          <tr><th scope="row">1</th><td aria-label="蓝点" style="color:#27728d"><span aria-hidden="true">●</span></td><td aria-label="蓝点" style="color:#27728d"><span aria-hidden="true">●</span></td><td aria-label="蓝点" style="color:#27728d"><span aria-hidden="true">●</span></td>
          </tr>
          <tr><th scope="row">2</th><td aria-label="蓝点" style="color:#27728d"><span aria-hidden="true">●</span></td><td aria-label="蓝点" style="color:#27728d"><span aria-hidden="true">●</span></td><td aria-label="蓝点" style="color:#27728d"><span aria-hidden="true">●</span></td>
          </tr>
          <tr><th scope="row">3</th><td aria-label="蓝点" style="color:#27728d"><span aria-hidden="true">●</span></td><td aria-label="蓝点" style="color:#27728d"><span aria-hidden="true">●</span></td><td aria-label="蓝点" style="color:#27728d"><span aria-hidden="true">●</span></td>
          </tr>
          <tr><th scope="row">4</th><td aria-label="蓝点" style="color:#27728d"><span aria-hidden="true">●</span></td><td aria-label="蓝点" style="color:#27728d"><span aria-hidden="true">●</span></td><td aria-label="蓝点" style="color:#27728d"><span aria-hidden="true">●</span></td>
          </tr>
          <tr><th scope="row">5</th><td aria-label="蓝点" style="color:#27728d"><span aria-hidden="true">●</span></td><td aria-label="蓝点" style="color:#27728d"><span aria-hidden="true">●</span></td><td aria-label="蓝点" style="color:#27728d"><span aria-hidden="true">●</span></td>
          </tr>
          <tr><th scope="row">6</th><td aria-label="红点" style="color:#b04131"><span aria-hidden="true">●</span></td><td aria-label="红点" style="color:#b04131"><span aria-hidden="true">●</span></td><td aria-label="红点" style="color:#b04131"><span aria-hidden="true">●</span></td>
          </tr>
          </tbody>
          </table></div>
          <p>6 × 3 = 5 × 3 + 3</p>
        `
      },
      {
        title: "从相邻的积推算 6 的乘法",
        page: 26,
        content: `
          <p data-pinyin="">看看 6 的乘法表。你发现了什么规律？根据图表，填出空格里的积。</p>
          <div aria-label="6 的倍数对应表" class="table-wrap" role="region" tabindex="0">
          <table>
          <caption>6 的倍数对应表</caption>
          <thead>
          <tr><th scope="col">组数</th><th scope="col">× 6</th>
          </tr>
          </thead>
          <tbody>
          <tr><th scope="row">0</th><td>0</td>
          </tr>
          <tr><th scope="row">1</th><td>6</td>
          </tr>
          <tr><th scope="row">2</th><td>12</td>
          </tr>
          <tr><th scope="row">3</th><td><span style="background:#fff0bd">□</span></td>
          </tr>
          <tr><th scope="row">4</th><td>24</td>
          </tr>
          <tr><th scope="row">5</th><td>30</td>
          </tr>
          <tr><th scope="row">6</th><td>36</td>
          </tr>
          <tr><th scope="row">7</th><td><span style="background:#cae4bf">□</span></td>
          </tr>
          <tr><th scope="row">8</th><td>48</td>
          </tr>
          <tr><th scope="row">9</th><td>54</td>
          </tr>
          <tr><th scope="row">10</th><td>60</td>
          </tr>
          <tr><th scope="row">11</th><td>66</td>
          </tr>
          <tr><th scope="row">12</th><td>72</td>
          </tr>
          </tbody>
          </table></div>
          <ul class="equation-list"><li>从 2 组往下到 3 组，加 6：3 × 6 = 2 × 6 + 6</li><li>从 8 组往上回到 7 组，减 6；从 7 组再往上回到 6 组：6 × 6 = 7 × 6 − 6</li></ul>
          <figure><div aria-label="数轴" class="figure-scroll" role="region" tabindex="0"><div aria-label="数轴刻度 0、6、12、18、24、30、36、42、48、54、60。从 12 到 18（+6）。从 48 到 42（−6）" role="img"><div aria-hidden="true" class="line-track" style="--line-width:22rem"><div class="line-tick"><span>0</span></div><div class="line-tick"><span>6</span></div><div class="line-tick"><span>12</span></div><div class="line-tick" data-marked=""><span>18</span></div><div class="line-tick"><span>24</span></div><div class="line-tick"><span>30</span></div><div class="line-tick"><span>36</span></div><div class="line-tick" data-marked=""><span>42</span></div><div class="line-tick"><span>48</span></div><div class="line-tick"><span>54</span></div><div class="line-tick"><span>60</span></div><div class="line-jump" data-color="gold" style="--from:22.727%;--distance:9.0909%"><span>+6</span><img alt="" class="jump-icon" height="64" loading="lazy" src="math-patterns-ncetm-figures/p26-rabbit-gold.webp" width="73"/></div><div class="line-jump" data-back="" data-color="green" style="--from:68.182%;--distance:9.0909%"><span>−6</span><img alt="" class="jump-icon" height="61" loading="lazy" src="math-patterns-ncetm-figures/p26-rabbit-green.webp" width="75"/></div></div></div></div>
          </figure>
          <div aria-label="点阵图" class="table-wrap" role="region" tabindex="0">
          <table>
          <caption>点阵图</caption>
          <thead>
          <tr><th scope="col">×</th><th scope="col">1</th><th scope="col">2</th><th scope="col">3</th><th scope="col">4</th><th scope="col">5</th><th scope="col">6</th>
          </tr>
          </thead>
          <tbody>
          <tr><th scope="row">1</th><td><span aria-hidden="true" style="color:#21778e">●</span></td><td><span aria-hidden="true" style="color:#21778e">●</span></td><td><span aria-hidden="true" style="color:#21778e">●</span></td><td><span aria-hidden="true" style="color:#21778e">●</span></td><td><span aria-hidden="true" style="color:#21778e">●</span></td><td><span aria-hidden="true" style="color:#21778e">●</span></td>
          </tr>
          <tr><th scope="row">2</th><td><span aria-hidden="true" style="color:#21778e">●</span></td><td><span aria-hidden="true" style="color:#21778e">●</span></td><td><span aria-hidden="true" style="color:#21778e">●</span></td><td><span aria-hidden="true" style="color:#21778e">●</span></td><td><span aria-hidden="true" style="color:#21778e">●</span></td><td><span aria-hidden="true" style="color:#21778e">●</span></td>
          </tr>
          <tr><th scope="row">3</th><td><span aria-hidden="true" style="color:#21778e">●</span></td><td><span aria-hidden="true" style="color:#21778e">●</span></td><td><span aria-hidden="true" style="color:#21778e">●</span></td><td><span aria-hidden="true" style="color:#21778e">●</span></td><td><span aria-hidden="true" style="color:#21778e">●</span></td><td><span aria-hidden="true" style="color:#21778e">●</span></td>
          </tr>
          <tr><th scope="row">4</th><td><span aria-hidden="true" style="color:#21778e">●</span></td><td><span aria-hidden="true" style="color:#21778e">●</span></td><td><span aria-hidden="true" style="color:#21778e">●</span></td><td><span aria-hidden="true" style="color:#21778e">●</span></td><td><span aria-hidden="true" style="color:#21778e">●</span></td><td><span aria-hidden="true" style="color:#21778e">●</span></td>
          </tr>
          <tr><th scope="row">5</th><td><span aria-hidden="true" style="color:#a43730">●</span></td><td><span aria-hidden="true" style="color:#a43730">●</span></td><td><span aria-hidden="true" style="color:#a43730">●</span></td><td><span aria-hidden="true" style="color:#a43730">●</span></td><td><span aria-hidden="true" style="color:#a43730">●</span></td><td><span aria-hidden="true" style="color:#a43730">●</span></td>
          </tr>
          </tbody>
          </table></div>
          <p data-pinyin="">4 × 6 = 5 × 6 − 6</p>
        `
      },
      {
        title: "从相邻的积推算 9 的乘法",
        page: 45,
        content: `
          <p data-pinyin="">看看 9 的乘法表。你发现了什么规律？用图示里的方法，补全表格中的空格。</p>
          <div aria-label="题目表格" class="table-wrap" role="region" tabindex="0">
          <table class="adjacent-products">
          <thead>
          <tr><th scope="col">组数</th><th scope="col">× 9</th><th scope="col">相邻两项的关系</th>
          </tr>
          </thead>
          <tbody>
          <tr><th scope="row">0</th><td>0</td><td></td>
          </tr>
          <tr><th scope="row">1</th><td>9</td><td></td>
          </tr>
          <tr><th scope="row">2</th><td>18</td><td></td>
          </tr>
          <tr><th scope="row">3</th><td><span aria-label="留空" style="display:block;background:#fff0c3">□</span></td><td>↓ +9　3 × 9 = 2 × 9 + 9</td>
          </tr>
          <tr><th scope="row">4</th><td>36</td><td></td>
          </tr>
          <tr><th scope="row">5</th><td>45</td><td></td>
          </tr>
          <tr><th scope="row">6</th><td>54</td><td></td>
          </tr>
          <tr><th scope="row">7</th><td><span aria-label="留空" style="display:block;background:#d1e8bf">□</span></td><td>↑ −9　7 × 9 = 8 × 9 − 9</td>
          </tr>
          <tr><th scope="row">8</th><td>72</td><td></td>
          </tr>
          <tr><th scope="row">9</th><td>81</td><td></td>
          </tr>
          <tr><th scope="row">10</th><td>90</td><td></td>
          </tr>
          <tr><th scope="row">11</th><td>99</td><td></td>
          </tr>
          <tr><th scope="row">12</th><td>108</td><td></td>
          </tr>
          </tbody>
          </table></div>
          <figure>
          <div aria-label="数轴" class="figure-scroll" role="region" tabindex="0"><div aria-label="数轴刻度 0、9、18、27、36、45、54、63、72、81、90。从 18 到 27（+9）。从 72 到 63（−9）" role="img"><div aria-hidden="true" class="line-track" style="--line-width:22rem"><div class="line-tick"><span>0</span></div><div class="line-tick"><span>9</span></div><div class="line-tick"><span>18</span></div><div class="line-tick" data-marked=""><span>27</span></div><div class="line-tick"><span>36</span></div><div class="line-tick"><span>45</span></div><div class="line-tick"><span>54</span></div><div class="line-tick" data-marked=""><span>63</span></div><div class="line-tick"><span>72</span></div><div class="line-tick"><span>81</span></div><div class="line-tick"><span>90</span></div><div class="line-jump" data-color="gold" style="--from:22.727%;--distance:9.0909%"><span>+9</span><img alt="" class="jump-icon" height="53" loading="lazy" src="math-patterns-ncetm-figures/p45-rabbit-forward.webp" width="73"/></div><div class="line-jump" data-back="" data-color="green" style="--from:68.182%;--distance:9.0909%"><span>−9</span><img alt="" class="jump-icon" height="60" loading="lazy" src="math-patterns-ncetm-figures/p45-rabbit-back.webp" width="72"/></div></div></div></div>
          <figcaption>从 18 向前跳 9 到 27，从 72 向后跳 9 到 63。</figcaption>
          </figure>
          <div aria-label="5 行，每行 9 个圆点。前 4 行为蓝色，第 5 行为红色。" class="table-wrap" role="region" tabindex="0">
          <table class="array-chart">
          <caption>5 行，每行 9 个圆点。前 4 行为蓝色，第 5 行为红色。</caption>
          <thead>
          <tr><th scope="col" style="background:#c5e0ec">×</th><th scope="col">1</th><th scope="col">2</th><th scope="col">3</th><th scope="col">4</th><th scope="col">5</th><th scope="col">6</th><th scope="col">7</th><th scope="col">8</th><th scope="col">9</th>
          </tr>
          </thead>
          <tbody>
          <tr><th scope="row" style="background:#faf3ba">1</th><td><span aria-hidden="true" style="color:#54b4db">●</span></td><td><span aria-hidden="true" style="color:#54b4db">●</span></td><td><span aria-hidden="true" style="color:#54b4db">●</span></td><td><span aria-hidden="true" style="color:#54b4db">●</span></td><td><span aria-hidden="true" style="color:#54b4db">●</span></td><td><span aria-hidden="true" style="color:#54b4db">●</span></td><td><span aria-hidden="true" style="color:#54b4db">●</span></td><td><span aria-hidden="true" style="color:#54b4db">●</span></td><td><span aria-hidden="true" style="color:#54b4db">●</span></td>
          </tr>
          <tr><th scope="row" style="background:#faf3ba">2</th><td><span aria-hidden="true" style="color:#54b4db">●</span></td><td><span aria-hidden="true" style="color:#54b4db">●</span></td><td><span aria-hidden="true" style="color:#54b4db">●</span></td><td><span aria-hidden="true" style="color:#54b4db">●</span></td><td><span aria-hidden="true" style="color:#54b4db">●</span></td><td><span aria-hidden="true" style="color:#54b4db">●</span></td><td><span aria-hidden="true" style="color:#54b4db">●</span></td><td><span aria-hidden="true" style="color:#54b4db">●</span></td><td><span aria-hidden="true" style="color:#54b4db">●</span></td>
          </tr>
          <tr><th scope="row" style="background:#faf3ba">3</th><td><span aria-hidden="true" style="color:#54b4db">●</span></td><td><span aria-hidden="true" style="color:#54b4db">●</span></td><td><span aria-hidden="true" style="color:#54b4db">●</span></td><td><span aria-hidden="true" style="color:#54b4db">●</span></td><td><span aria-hidden="true" style="color:#54b4db">●</span></td><td><span aria-hidden="true" style="color:#54b4db">●</span></td><td><span aria-hidden="true" style="color:#54b4db">●</span></td><td><span aria-hidden="true" style="color:#54b4db">●</span></td><td><span aria-hidden="true" style="color:#54b4db">●</span></td>
          </tr>
          <tr><th scope="row" style="background:#faf3ba">4</th><td><span aria-hidden="true" style="color:#54b4db">●</span></td><td><span aria-hidden="true" style="color:#54b4db">●</span></td><td><span aria-hidden="true" style="color:#54b4db">●</span></td><td><span aria-hidden="true" style="color:#54b4db">●</span></td><td><span aria-hidden="true" style="color:#54b4db">●</span></td><td><span aria-hidden="true" style="color:#54b4db">●</span></td><td><span aria-hidden="true" style="color:#54b4db">●</span></td><td><span aria-hidden="true" style="color:#54b4db">●</span></td><td><span aria-hidden="true" style="color:#54b4db">●</span></td>
          </tr>
          <tr><th scope="row" style="background:#faf3ba">5</th><td><span aria-hidden="true" style="color:#d83b2e">●</span></td><td><span aria-hidden="true" style="color:#d83b2e">●</span></td><td><span aria-hidden="true" style="color:#d83b2e">●</span></td><td><span aria-hidden="true" style="color:#d83b2e">●</span></td><td><span aria-hidden="true" style="color:#d83b2e">●</span></td><td><span aria-hidden="true" style="color:#d83b2e">●</span></td><td><span aria-hidden="true" style="color:#d83b2e">●</span></td><td><span aria-hidden="true" style="color:#d83b2e">●</span></td><td><span aria-hidden="true" style="color:#d83b2e">●</span></td>
          </tr>
          </tbody>
          </table></div>
          <p>4 × 9 = 5 × 9 − 9</p>
        `
      },
      {
        title: "摘走一朵花后还剩多少片花瓣？",
        page: 47,
        content: `
          <ul data-pinyin><li>花坛里有 8 朵花，每朵有 9 片花瓣。如果摘走一朵，花坛里还剩多少片花瓣？</li></ul>
          <p data-pinyin="">在圆圈里填「+」或「−」。</p>
          <ul data-pinyin><li>7 × 9 = 8 × 9 ◯ 9</li><li>9 × 9 ◯ 9 = 8 × 9</li><li>9 × 8 = 9 × 9 ◯ 9</li></ul>
        `
      },
    ]
  },
  {
    id: "near-ten-transfer",
    items: [
      {
        title: "每组多 1 个，积只加 1 吗？",
        page: 21,
        content: `
          <p data-pinyin="">乔恩说，6 的乘法表比 5 的乘法表每组多 1 个，所以把 5 的乘法表中所有的积都加 1，就能得到 6 的乘法表。他说得对吗？</p>
        `
      },
      {
        title: "每排拿走一辆玩具车",
        page: 30,
        content: `
          <ul data-pinyin><li>「斯坦把玩具车在停车场里摆了 7 排，每排 6 辆。后来他每排拿走 1 辆。停车场里还剩多少辆？」</li></ul>
        `
      },
      {
        title: "花朵一样多，花瓣数变多少？",
        page: 30,
        content: `
          <p data-pinyin="">「菲奥娜和杰里米各有一些花。菲奥娜的花每朵有 5 片花瓣，她一共有 35 片花瓣。杰里米的花每朵有 6 片花瓣。如果他和菲奥娜的花一样多，杰里米一共有多少片花瓣？」</p>
        `
      },
      {
        title: "每排拿出一块饼干",
        page: 50,
        content: `
          <ul data-pinyin><li>莉莉烤了 6 排饼干，每排 9 块。她从每排取出 1 块送给朋友。莉莉还剩多少块饼干？</li></ul>
        `
      },
    ]
  },
  {
    id: "cuts-length",
    items: [
      {
        title: "先剪掉一段，再按长度分段",
        page: 36,
        content: `
          <ul data-pinyin><li>我从一条长 24 厘米的丝带上剪下 6 厘米。剩下的丝带能剪成几段 3 厘米长的丝带？</li></ul>
        `
      },
      {
        title: "改成每段 3 厘米",
        page: 58,
        content: `
          <ul data-pinyin><li>一条丝带正好能剪成 4 段，每段 9 厘米。如果改成每段 3 厘米，能剪出多少段？</li></ul>
        `
      },
    ]
  },
  {
    id: "picture-groups",
    title: "看图分组与列式",
    items: [
      {
        title: "找出每组有 3 个的图",
        page: 12,
        content: `
          <p data-pinyin="">哪些图片可以表示每组有 3 个？对每幅能表示每组有 3 个的图，各写出两道乘法算式。</p>
          <div class="spread">
          <div aria-label="5 条竖的长条，每条有 3 格" role="img"><span aria-hidden="true" style="display:inline-flex"><span style="display:inline-grid;grid-template-columns:repeat(1,1.15rem);margin:.08rem"><span style="display:inline-block;width:1.15rem;height:1.15rem;border:1px solid #71776f;box-sizing:border-box"></span><span style="display:inline-block;width:1.15rem;height:1.15rem;border:1px solid #71776f;box-sizing:border-box"></span><span style="display:inline-block;width:1.15rem;height:1.15rem;border:1px solid #71776f;box-sizing:border-box"></span></span><span style="display:inline-grid;grid-template-columns:repeat(1,1.15rem);margin:.08rem"><span style="display:inline-block;width:1.15rem;height:1.15rem;border:1px solid #71776f;box-sizing:border-box"></span><span style="display:inline-block;width:1.15rem;height:1.15rem;border:1px solid #71776f;box-sizing:border-box"></span><span style="display:inline-block;width:1.15rem;height:1.15rem;border:1px solid #71776f;box-sizing:border-box"></span></span><span style="display:inline-grid;grid-template-columns:repeat(1,1.15rem);margin:.08rem"><span style="display:inline-block;width:1.15rem;height:1.15rem;border:1px solid #71776f;box-sizing:border-box"></span><span style="display:inline-block;width:1.15rem;height:1.15rem;border:1px solid #71776f;box-sizing:border-box"></span><span style="display:inline-block;width:1.15rem;height:1.15rem;border:1px solid #71776f;box-sizing:border-box"></span></span><span style="display:inline-grid;grid-template-columns:repeat(1,1.15rem);margin:.08rem"><span style="display:inline-block;width:1.15rem;height:1.15rem;border:1px solid #71776f;box-sizing:border-box"></span><span style="display:inline-block;width:1.15rem;height:1.15rem;border:1px solid #71776f;box-sizing:border-box"></span><span style="display:inline-block;width:1.15rem;height:1.15rem;border:1px solid #71776f;box-sizing:border-box"></span></span><span style="display:inline-grid;grid-template-columns:repeat(1,1.15rem);margin:.08rem"><span style="display:inline-block;width:1.15rem;height:1.15rem;border:1px solid #71776f;box-sizing:border-box"></span><span style="display:inline-block;width:1.15rem;height:1.15rem;border:1px solid #71776f;box-sizing:border-box"></span><span style="display:inline-block;width:1.15rem;height:1.15rem;border:1px solid #71776f;box-sizing:border-box"></span></span></span></div>
          <div aria-label="3 条横的长条，每条有 5 格" role="img"><span aria-hidden="true" style="display:inline-flex;flex-direction:column"><span style="display:inline-grid;grid-template-columns:repeat(5,1.15rem);margin:.08rem"><span style="display:inline-block;width:1.15rem;height:1.15rem;border:1px solid #71776f;box-sizing:border-box"></span><span style="display:inline-block;width:1.15rem;height:1.15rem;border:1px solid #71776f;box-sizing:border-box"></span><span style="display:inline-block;width:1.15rem;height:1.15rem;border:1px solid #71776f;box-sizing:border-box"></span><span style="display:inline-block;width:1.15rem;height:1.15rem;border:1px solid #71776f;box-sizing:border-box"></span><span style="display:inline-block;width:1.15rem;height:1.15rem;border:1px solid #71776f;box-sizing:border-box"></span></span><span style="display:inline-grid;grid-template-columns:repeat(5,1.15rem);margin:.08rem"><span style="display:inline-block;width:1.15rem;height:1.15rem;border:1px solid #71776f;box-sizing:border-box"></span><span style="display:inline-block;width:1.15rem;height:1.15rem;border:1px solid #71776f;box-sizing:border-box"></span><span style="display:inline-block;width:1.15rem;height:1.15rem;border:1px solid #71776f;box-sizing:border-box"></span><span style="display:inline-block;width:1.15rem;height:1.15rem;border:1px solid #71776f;box-sizing:border-box"></span><span style="display:inline-block;width:1.15rem;height:1.15rem;border:1px solid #71776f;box-sizing:border-box"></span></span><span style="display:inline-grid;grid-template-columns:repeat(5,1.15rem);margin:.08rem"><span style="display:inline-block;width:1.15rem;height:1.15rem;border:1px solid #71776f;box-sizing:border-box"></span><span style="display:inline-block;width:1.15rem;height:1.15rem;border:1px solid #71776f;box-sizing:border-box"></span><span style="display:inline-block;width:1.15rem;height:1.15rem;border:1px solid #71776f;box-sizing:border-box"></span><span style="display:inline-block;width:1.15rem;height:1.15rem;border:1px solid #71776f;box-sizing:border-box"></span><span style="display:inline-block;width:1.15rem;height:1.15rem;border:1px solid #71776f;box-sizing:border-box"></span></span></span></div>
          </div>
          <div class="spread">
          <figure><img alt="三枚 5 便士硬币" height="266" loading="lazy" src="math-patterns-ncetm-figures/p12-coins.webp" width="334"/>
          </figure>
          <figure><img alt="一块黄色的板上有 3 个圆孔，一块蓝色的板上有 5 个圆孔" height="245" loading="lazy" src="math-patterns-ncetm-figures/p12-mixed-shapes.webp" width="332"/>
          </figure>
          </div>
          <div class="spread">
          <figure><img alt="五块黄色的板，每块有 3 个圆孔" height="227" loading="lazy" src="math-patterns-ncetm-figures/p12-yellow-shapes.webp" width="331"/>
          </figure>
          <div aria-label="点阵" class="figure-scroll" role="region" tabindex="0"><div aria-label="5 行 3 列的蓝色圆点" role="img"><div aria-hidden="true" class="dot-array" style="--columns:3;--array-width:3rem"><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span></div></div></div>
          </div>
        `
      },
      {
        title: "找出每组有 6 个的图",
        page: 25,
        content: `
          <p data-pinyin="">「下面哪些图可以表示每组 6 个？对能表示每组 6 个的每一幅图，写出两道乘法算式。」</p>
          <div style="display:grid;gap:.2em"><div style="display:flex;justify-content:space-around;align-items:center;gap:.3rem;padding:.35rem;border:1px solid var(--project-border)"><div aria-label="七个不同颜色的六边形" role="img" style="display:flex;gap:.32rem;justify-content:space-between;width:100%"><span style="min-width:0;width:clamp(1rem,8vw,2.6rem);aspect-ratio:1.12;background:#a8d7ec;clip-path:polygon(25% 0,75% 0,100% 50%,75% 100%,25% 100%,0 50%)"></span><span style="min-width:0;width:clamp(1rem,8vw,2.6rem);aspect-ratio:1.12;background:#fff4b8;clip-path:polygon(25% 0,75% 0,100% 50%,75% 100%,25% 100%,0 50%)"></span><span style="min-width:0;width:clamp(1rem,8vw,2.6rem);aspect-ratio:1.12;background:#b9d68c;clip-path:polygon(25% 0,75% 0,100% 50%,75% 100%,25% 100%,0 50%)"></span><span style="min-width:0;width:clamp(1rem,8vw,2.6rem);aspect-ratio:1.12;background:#f9a7d3;clip-path:polygon(25% 0,75% 0,100% 50%,75% 100%,25% 100%,0 50%)"></span><span style="min-width:0;width:clamp(1rem,8vw,2.6rem);aspect-ratio:1.12;background:#f5ca40;clip-path:polygon(25% 0,75% 0,100% 50%,75% 100%,25% 100%,0 50%)"></span><span style="min-width:0;width:clamp(1rem,8vw,2.6rem);aspect-ratio:1.12;background:#cfd2f6;clip-path:polygon(25% 0,75% 0,100% 50%,75% 100%,25% 100%,0 50%)"></span><span style="min-width:0;width:clamp(1rem,8vw,2.6rem);aspect-ratio:1.12;background:#a2e6d6;clip-path:polygon(25% 0,75% 0,100% 50%,75% 100%,25% 100%,0 50%)"></span></div></div><div style="display:flex;justify-content:space-around;align-items:center;gap:.3rem;padding:.35rem;border:1px solid var(--project-border)"><img alt="四只昆虫，每只有六条腿" height="167" loading="lazy" src="math-patterns-ncetm-figures/p25-beetles.webp" width="706"/></div><div style="display:flex;justify-content:space-around;align-items:center;gap:.3rem;padding:.35rem;border:1px solid var(--project-border)"><div aria-label="两个计数片，分别写着 6 和 3" role="img" style="display:flex;gap:1rem"><span style="display:inline-grid;place-items:center;min-width:1.55em;min-height:1.55em;padding:.02em .15em;border:1px solid #698ca0;border-radius:50%;background:#c9e5ef;color:#183d50">6</span><span style="display:inline-grid;place-items:center;min-width:1.55em;min-height:1.55em;padding:.02em .15em;border:1px solid #698ca0;border-radius:50%;background:#c9e5ef;color:#183d50">3</span></div></div><div style="display:flex;justify-content:space-around;align-items:center;gap:.3rem;padding:.35rem;border:1px solid var(--project-border)"><div style="flex:1;min-width:0"><img alt="盘中有六块饼干" height="161" loading="lazy" src="math-patterns-ncetm-figures/p25-saucer.webp" width="158"/></div><div style="flex:1;min-width:0"><img alt="盘中有六块饼干" height="161" loading="lazy" src="math-patterns-ncetm-figures/p25-saucer.webp" width="158"/></div><div style="flex:1;min-width:0"><img alt="盘中有六块饼干" height="161" loading="lazy" src="math-patterns-ncetm-figures/p25-saucer.webp" width="158"/></div><div style="flex:1;min-width:0"><img alt="盘中有六块饼干" height="161" loading="lazy" src="math-patterns-ncetm-figures/p25-saucer.webp" width="158"/></div><div style="flex:1;min-width:0"><img alt="盘中有六块饼干" height="161" loading="lazy" src="math-patterns-ncetm-figures/p25-saucer.webp" width="158"/></div></div><div style="display:flex;justify-content:space-around;align-items:center;gap:.3rem;padding:.35rem;border:1px solid var(--project-border)"><div aria-label="六个蓝色三角形" role="img" style="display:flex;gap:.2rem;justify-content:space-between;width:100%"><span style="flex:1;max-width:3.2rem;aspect-ratio:1.17;background:#51a6c9;clip-path:polygon(50% 0,100% 100%,0 100%)"></span><span style="flex:1;max-width:3.2rem;aspect-ratio:1.17;background:#51a6c9;clip-path:polygon(50% 0,100% 100%,0 100%)"></span><span style="flex:1;max-width:3.2rem;aspect-ratio:1.17;background:#51a6c9;clip-path:polygon(50% 0,100% 100%,0 100%)"></span><span style="flex:1;max-width:3.2rem;aspect-ratio:1.17;background:#51a6c9;clip-path:polygon(50% 0,100% 100%,0 100%)"></span><span style="flex:1;max-width:3.2rem;aspect-ratio:1.17;background:#51a6c9;clip-path:polygon(50% 0,100% 100%,0 100%)"></span><span style="flex:1;max-width:3.2rem;aspect-ratio:1.17;background:#51a6c9;clip-path:polygon(50% 0,100% 100%,0 100%)"></span></div></div><div style="display:flex;justify-content:space-around;align-items:center;gap:.3rem;padding:.35rem;border:1px solid var(--project-border)"><div style="flex:1;min-width:0"><img alt="六罐饮料，前后各三罐" height="171" loading="lazy" src="math-patterns-ncetm-figures/p25-juice-bottles.webp" width="226"/></div><div style="flex:1;min-width:0"><img alt="六罐饮料，前后各三罐" height="171" loading="lazy" src="math-patterns-ncetm-figures/p25-juice-bottles.webp" width="226"/></div><div style="flex:1;min-width:0"><img alt="六罐饮料，前后各三罐" height="171" loading="lazy" src="math-patterns-ncetm-figures/p25-juice-bottles.webp" width="226"/></div></div></div>
        `
      },
      {
        title: "每组 6 个和一共 6 组",
        page: 29,
        content: `
          <p data-pinyin="">「把每组 6 个点圈起来，并补全句子。」</p>
          <div aria-label="点阵" class="figure-scroll" role="region" tabindex="0"><div aria-label="4 行，每行 6 个点" role="img"><div aria-hidden="true" class="dot-array" style="--columns:6;--array-width:6rem"><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span></div></div></div>
          <p data-pinyin="">共有 ____ 组，每组 6 个。</p>
          <p data-pinyin="">「圈出数量相同的 6 组，并补全句子。」</p>
          <div aria-label="点阵" class="figure-scroll" role="region" tabindex="0"><div aria-label="4 行，每行 6 个点" role="img"><div aria-hidden="true" class="dot-array" style="--columns:6;--array-width:6rem"><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span></div></div></div>
          <p data-pinyin="">共有 6 组，每组 ____ 个。</p>
          <ul class="equation-list"><li>6 × □ = 24</li><li>□ × 6 = 24</li></ul>
        `
      },
      {
        title: "找出每组有 9 个的图",
        page: 44,
        content: `
          <p data-pinyin="">下面哪些图能表示每组有 9 个？对于每一幅能表示每组有 9 个的图，写出两道乘法算式。</p>
          <div class="spread">
          <figure><img alt="四个彩色多边形，各自的边数相同" height="156" loading="lazy" src="math-patterns-ncetm-figures/p44-polygons.webp" width="630"/><figcaption>多边形</figcaption>
          </figure>
          <figure aria-label="一排九枚相同的五便士硬币" role="img"><div style="display:grid;grid-template-columns:repeat(9,minmax(0,1fr));gap:.13rem;max-width:34rem"><img alt="" height="97" loading="lazy" src="math-patterns-ncetm-figures/p44-coins.webp" width="90"/><img alt="" height="97" loading="lazy" src="math-patterns-ncetm-figures/p44-coins.webp" width="90"/><img alt="" height="97" loading="lazy" src="math-patterns-ncetm-figures/p44-coins.webp" width="90"/><img alt="" height="97" loading="lazy" src="math-patterns-ncetm-figures/p44-coins.webp" width="90"/><img alt="" height="97" loading="lazy" src="math-patterns-ncetm-figures/p44-coins.webp" width="90"/><img alt="" height="97" loading="lazy" src="math-patterns-ncetm-figures/p44-coins.webp" width="90"/><img alt="" height="97" loading="lazy" src="math-patterns-ncetm-figures/p44-coins.webp" width="90"/><img alt="" height="97" loading="lazy" src="math-patterns-ncetm-figures/p44-coins.webp" width="90"/><img alt="" height="97" loading="lazy" src="math-patterns-ncetm-figures/p44-coins.webp" width="90"/></div><figcaption>硬币</figcaption>
          </figure>
          <figure aria-label="五个相同的圆孔板，每块上有四排双孔，最上排另有一个孔" role="img"><div style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:.13rem;max-width:34rem"><img alt="" height="340" loading="lazy" src="math-patterns-ncetm-figures/p44-counter-board.webp" width="141"/><img alt="" height="340" loading="lazy" src="math-patterns-ncetm-figures/p44-counter-board.webp" width="141"/><img alt="" height="340" loading="lazy" src="math-patterns-ncetm-figures/p44-counter-board.webp" width="141"/><img alt="" height="340" loading="lazy" src="math-patterns-ncetm-figures/p44-counter-board.webp" width="141"/><img alt="" height="340" loading="lazy" src="math-patterns-ncetm-figures/p44-counter-board.webp" width="141"/></div><figcaption>圆孔板</figcaption>
          </figure>
          <figure aria-label="九架红色飞机呈菱形排列，五排分别有 1、2、3、2、1 架" role="img"><div style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));max-width:28rem;gap:.08rem"><img alt="" height="129" loading="lazy" src="math-patterns-ncetm-figures/p44-planes.webp" style="grid-column:3;grid-row:1" width="118"/><img alt="" height="129" loading="lazy" src="math-patterns-ncetm-figures/p44-planes.webp" style="grid-column:2;grid-row:2" width="118"/><img alt="" height="129" loading="lazy" src="math-patterns-ncetm-figures/p44-planes.webp" style="grid-column:4;grid-row:2" width="118"/><img alt="" height="129" loading="lazy" src="math-patterns-ncetm-figures/p44-planes.webp" style="grid-column:1;grid-row:3" width="118"/><img alt="" height="129" loading="lazy" src="math-patterns-ncetm-figures/p44-planes.webp" style="grid-column:3;grid-row:3" width="118"/><img alt="" height="129" loading="lazy" src="math-patterns-ncetm-figures/p44-planes.webp" style="grid-column:5;grid-row:3" width="118"/><img alt="" height="129" loading="lazy" src="math-patterns-ncetm-figures/p44-planes.webp" style="grid-column:2;grid-row:4" width="118"/><img alt="" height="129" loading="lazy" src="math-patterns-ncetm-figures/p44-planes.webp" style="grid-column:4;grid-row:4" width="118"/><img alt="" height="129" loading="lazy" src="math-patterns-ncetm-figures/p44-planes.webp" style="grid-column:3;grid-row:5" width="118"/></div><figcaption>飞机</figcaption>
          </figure>
          </div>
        `
      },
    ]
  },
  {
    id: "scaling-products",
    title: "加倍、减半与三倍",
    items: [
      {
        title: "用点阵说出两倍和一半",
        page: 37,
        content: `
          <div aria-label="5 行，每行 3 个蓝点和 3 个橙点" role="img" style="display:grid;gap:.2rem;position:relative;max-width:15rem;margin: .55rem 0"><div style="display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:.55rem; padding:.12rem .3rem;"><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#54b4db"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#54b4db"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#54b4db"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#ed930c"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#ed930c"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#ed930c"></i></div><div style="display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:.55rem; padding:.12rem .3rem;"><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#54b4db"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#54b4db"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#54b4db"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#ed930c"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#ed930c"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#ed930c"></i></div><div style="display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:.55rem; padding:.12rem .3rem;"><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#54b4db"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#54b4db"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#54b4db"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#ed930c"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#ed930c"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#ed930c"></i></div><div style="display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:.55rem; padding:.12rem .3rem;"><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#54b4db"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#54b4db"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#54b4db"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#ed930c"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#ed930c"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#ed930c"></i></div><div style="display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:.55rem; padding:.12rem .3rem;"><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#54b4db"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#54b4db"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#54b4db"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#ed930c"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#ed930c"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#ed930c"></i></div></div>
          <p data-pinyin="">有几个 6？</p>
          <div aria-label="5 行，每行 3 个蓝点和 3 个橙点" role="img" style="display:grid;gap:.2rem;position:relative;max-width:15rem;margin: .55rem 0"><div style="display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:.55rem; padding:.12rem .3rem;border:1px solid #cf4439;"><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#54b4db"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#54b4db"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#54b4db"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#ed930c"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#ed930c"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#ed930c"></i></div><div style="display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:.55rem; padding:.12rem .3rem;border:1px solid #cf4439;"><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#54b4db"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#54b4db"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#54b4db"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#ed930c"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#ed930c"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#ed930c"></i></div><div style="display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:.55rem; padding:.12rem .3rem;border:1px solid #cf4439;"><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#54b4db"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#54b4db"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#54b4db"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#ed930c"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#ed930c"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#ed930c"></i></div><div style="display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:.55rem; padding:.12rem .3rem;border:1px solid #cf4439;"><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#54b4db"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#54b4db"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#54b4db"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#ed930c"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#ed930c"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#ed930c"></i></div><div style="display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:.55rem; padding:.12rem .3rem;border:1px solid #cf4439;"><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#54b4db"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#54b4db"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#54b4db"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#ed930c"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#ed930c"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#ed930c"></i></div></div>
          <p data-pinyin="">有几个 3？</p>
          <div aria-label="覆盖所有橙点后，露出 5 排蓝点，每排 3 个" role="img" style="display:grid;gap:.2rem;position:relative;max-width:15rem;margin: .55rem 0"><span aria-hidden="true" style="position:absolute;left:52%;right:0;top:0;bottom:0;background:#acacac;border:1px solid #333"></span><div style="display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:.55rem; padding:.12rem .3rem;border:1px solid #cf4439;max-width:52%;grid-template-columns:repeat(3,minmax(0,1fr));"><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#54b4db"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#54b4db"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#54b4db"></i></div><div style="display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:.55rem; padding:.12rem .3rem;border:1px solid #cf4439;max-width:52%;grid-template-columns:repeat(3,minmax(0,1fr));"><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#54b4db"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#54b4db"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#54b4db"></i></div><div style="display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:.55rem; padding:.12rem .3rem;border:1px solid #cf4439;max-width:52%;grid-template-columns:repeat(3,minmax(0,1fr));"><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#54b4db"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#54b4db"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#54b4db"></i></div><div style="display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:.55rem; padding:.12rem .3rem;border:1px solid #cf4439;max-width:52%;grid-template-columns:repeat(3,minmax(0,1fr));"><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#54b4db"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#54b4db"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#54b4db"></i></div><div style="display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:.55rem; padding:.12rem .3rem;border:1px solid #cf4439;max-width:52%;grid-template-columns:repeat(3,minmax(0,1fr));"><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#54b4db"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#54b4db"></i><i aria-hidden="true" style="display:block;min-width:0;aspect-ratio:1;border-radius:100%;border:1px solid #425962;background:#54b4db"></i></div></div>
          <p data-pinyin="">观察 5 × 3 和 5 × 6、6 × 3 和 6 × 6、7 × 3 和 7 × 6，用下面的句式说明它们的关系。</p>
          <ul data-pinyin="">
          <li>6 是 3 的两倍，所以 □ 个 6 是 □ 个 3 的两倍。</li>
          <li>3 是 6 的一半，所以 □ 个 3 是 □ 个 6 的一半。</li>
          </ul>
        `
      },
      {
        title: "算家务时间和纸牌得分",
        page: 38,
        content: `
          <p data-pinyin="">斯特凡做三件家务，每件花 5 分钟，一共花了 15 分钟。卡拉做六件每件 5 分钟的家务，她一共要花多少时间？</p>
          <h4 data-pinyin="">纸牌得分</h4>
          <p data-pinyin="">彼得和玛丽亚在玩纸牌游戏。每人要收集四张点数相同的牌，把这四张牌的点数加起来就是得分。</p>
          <div class="spread">
          <figure><img alt="彼得拿到四张 6" height="266" loading="lazy" src="math-patterns-ncetm-figures/p38-peter.webp" width="366"/><figcaption data-pinyin="">彼得得分 24。</figcaption>
          </figure>
          <figure><img alt="玛丽亚拿到四张 3" height="266" loading="lazy" src="math-patterns-ncetm-figures/p38-maria.webp" width="360"/><figcaption data-pinyin="">玛丽亚得分 □。</figcaption>
          </figure>
          </div>
          <ul data-pinyin=""><li>谁的得分更高？</li><li>玛丽亚得了多少分？</li></ul>
        `
      },
      {
        title: "一样多的三角形和九边形",
        page: 62,
        content: `
          <p data-pinyin="">费莉西蒂和哈米德各有一些图形。</p>
          <figure><img alt="左边蓝色三角形，右边淡紫色九边形" height="121" loading="lazy" src="math-patterns-ncetm-figures/p62-polygons.webp" width="299"/><figcaption data-pinyin="">三角形和九边形</figcaption>
          </figure>
          <ul data-pinyin=""><li>费莉西蒂有 4 个三角形。一共有多少条边？</li><li>哈米德的九边形和费莉西蒂的三角形一样多。他的图形一共有多少条边？</li></ul>
        `
      },
    ]
  },
  {
    id: "equal-total-regroup",
    title: "总数相同，换组计算",
    items: [
      {
        title: "同一组圆点的两种分法",
        page: 35,
        content: `
          <p data-pinyin="">比较 4 × 3 = 12 和 2 × 6 = 12。观察线段图，说说这两道算式的因数和积有什么特点。</p>
          <div aria-label="线段图 · 同一个 12 的两种分法" class="table-wrap" role="region" tabindex="0">
          <table style="width:100%;table-layout:fixed">
          <caption>线段图 · 同一个 12 的两种分法</caption>
          <tbody>
          <tr><td colspan="4">12</td>
          </tr>
          <tr><td>3</td><td>3</td><td>3</td><td>3</td>
          </tr>
          <tr><td colspan="2">6</td><td colspan="2">6</td>
          </tr>
          </tbody>
          </table></div>
          <ul data-pinyin="">
          <li>里希掷两枚骰子，都是 6 点。艾米丽掷四枚骰子，都是 3 点。她说自己的总点数比里希多。她说得对吗？为什么？</li>
          <li>有 24 颗弹珠。
                        <ul><li>平均分给 3 个孩子，每人分到几颗？</li><li>平均分给 6 个孩子，每人分到几颗？</li></ul>
          </li>
          </ul>
          <h4 data-pinyin="">点阵题</h4>
          <div aria-label="点阵" class="figure-scroll" role="region" tabindex="0"><div aria-label="6 行 8 列的蓝色圆点" role="img"><div aria-hidden="true" class="dot-array" style="--columns:8;--array-width:8rem"><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span><span class="dot-cell"><span class="dot"></span></span></div></div></div>
          <p data-pinyin="">有几个 6？</p>
          <p>□ × 6 = □</p>
          <p data-pinyin="">有几个 3？</p>
          <p>□ × 3 = □</p>
        `
      },
      {
        title: "人数翻倍，糖果重新平分",
        page: 36,
        content: `
          <ul data-pinyin><li>三个孩子分一些糖果，每人得到 10 颗。如果又来了三个孩子，要把所有糖果重新平均分，每人能得到几颗？</li></ul>
        `
      },
      {
        title: "同一批苹果按 3 个或 9 个分组",
        page: 57,
        content: `
          <p data-pinyin="">图上有 4 盒苹果。</p>
          <div aria-label="四盒苹果，每盒排成三行，每行三个" class="apple-model" role="img"><div class="apple-group"><img alt="3 行 3 列苹果" height="98" loading="lazy" src="math-patterns-ncetm-figures/p54-apples.webp" width="97"/></div><div class="apple-group"><img alt="3 行 3 列苹果" height="98" loading="lazy" src="math-patterns-ncetm-figures/p54-apples.webp" width="97"/></div><div class="apple-group"><img alt="3 行 3 列苹果" height="98" loading="lazy" src="math-patterns-ncetm-figures/p54-apples.webp" width="97"/></div><div class="apple-group"><img alt="3 行 3 列苹果" height="98" loading="lazy" src="math-patterns-ncetm-figures/p54-apples.webp" width="97"/></div></div>
          <ul data-pinyin=""><li>有几个 9？用标着 9 的计数片表示，在数轴上每次跳 9，再写一道乘法算式。</li><li>有几个 3？用标着 3 的计数片表示，在同一条数轴上每次跳 3，再写一道乘法算式。</li><li>用条形图表示两种分组，说说它们的关系。</li></ul>
          <div aria-label="数轴" class="figure-scroll" role="region" tabindex="0"><div aria-label="数轴刻度 0、3、6、9、12、15、18、21、24、27、30、33、36" role="img"><div aria-hidden="true" class="line-track" style="--line-width:26rem"><div class="line-tick"><span>0</span></div><div class="line-tick"><span>3</span></div><div class="line-tick"><span>6</span></div><div class="line-tick"><span>9</span></div><div class="line-tick"><span>12</span></div><div class="line-tick"><span>15</span></div><div class="line-tick"><span>18</span></div><div class="line-tick"><span>21</span></div><div class="line-tick"><span>24</span></div><div class="line-tick"><span>27</span></div><div class="line-tick"><span>30</span></div><div class="line-tick"><span>33</span></div><div class="line-tick"><span>36</span></div></div></div></div>
        `
      },
      {
        title: "同样多的小棒拼成不同图形",
        page: 59,
        content: `
          <p data-pinyin="">杰克和米莎用小棒拼三角形和九边形。</p>
          <figure><img alt="红色小棒拼成的三角形和九边形" height="186" loading="lazy" src="math-patterns-ncetm-figures/p59-sticks.webp" width="373"/><figcaption data-pinyin="">拼一个三角形用 3 根小棒，拼一个九边形用 9 根小棒。</figcaption>
          </figure>
          <ul data-pinyin=""><li>杰克拼了 9 个三角形。米莎用同样多的小棒，可以拼几个九边形？</li><li>现在米莎拼了 4 个九边形。杰克用同样多的小棒，可以拼几个三角形？</li></ul>
        `
      },
    ]
  },
  {
    id: "two-step-context",
    title: "乘除两步应用",
    items: [
      {
        title: "先求总数或现在的组数",
        page: 17,
        content: `
          <ul data-pinyin><li>盒装果汁每包有 3 盒。我原先有几包，乔丹又给了我 1 包。我现在有 30 盒果汁。原先有几包？</li><li>汤姆带了 10 颗糖去聚会，娜拉带了 7 颗，苏带了 10 颗。他们平分这些糖。每个孩子分到多少颗？</li></ul>
        `
      },
      {
        title: "买苹果和分糖",
        page: 29,
        content: `
          <ul data-pinyin><li>苹果每袋装 6 个。莉莉买了装满苹果的 4 袋，又另外买了 3 个。她一共买了多少个苹果？</li><li>卡什维买了 6 袋苹果，每袋 6 个。回家路上有 4 个苹果从袋子里掉了出来。他还剩多少个苹果？</li><li>6 个孩子平分 30 颗糖。每人留 1 颗以后吃，剩下的现在就吃掉。每个孩子现在吃了多少颗糖？</li></ul>
        `
      },
      {
        title: "平分之后每人吃掉一个",
        page: 50,
        content: `
          <ul data-pinyin><li>8 个孩子在学校一起烤了 72 个咖喱角，再平均分。每个孩子在学校吃了 1 个，每人还剩几个可以带回家？</li></ul>
        `
      },
    ]
  },
];
