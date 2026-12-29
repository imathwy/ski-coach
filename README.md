# 一趟

双板滑雪的线上教练。选级别，看 3D 小人一步一步演，上雪照着练，滑完自己对照。**一趟只练一件事。**

**打开就能用：<https://imathwy.github.io/ski-coach/>**

![一趟：首页、鹤弯这一级、做不到的原因、上雪模式、没做到时的改法](docs/preview.webp)

## 能做什么

- **一级一页，一步一步往上走。** 7 级，31 个练习，拆成 101 步。点哪一步，小人就演哪一步。
- **知道怎样算过关。** 每一步都写着滑多少、怎样算做到。每一级另有几条过关标准，做到一条勾一条。
- **做不到，知道问题在哪。** 每一步都写着最常见的原因、马上能用的改法，还是不行该退回哪一步。
- **看清动作。** 小人可以播放、拖动、慢放，从 5 个方向看。点一条要领，镜头推近到那个部位；点一个错误，和正确动作来回对比。练单脚的时候，旁边标着力踩在哪只脚。
- **自己摆姿势。** 拖动上身朝向、立刃、屈膝、前后重心、反弓，看看多到什么程度就站不住。
- **上雪模式。** 大字、长按防误触，要点可以每 20 秒念一遍。滑完回答“做到了吗”，没做到就说出问题和改法，再滑一次；连着两次没做到，会建议退一步。
- **查毛病。** 大腿酸、弯尾甩、陡坡不敢下……从感觉反查原因和该做的练习。
- **没信号也能用。** 打开过一次就能离线，可以放到手机主屏幕。进度只存在本机，能复制成链接带走。

| 级别 | 练什么 | 对应国标 |
|---|---|---|
| 1 犁式 | 平地滑行、直滑降、刹车、犁式转弯、飞机手 | 1–4 级 |
| 2 半犁式 | 斜滑降、横滑降、犁式花环、半犁式转弯 | 5 级 |
| 3 平行式 | 平行式中弯、双手抱杖弯、千步弯、急停 | 6 级 |
| 4 鹤弯 | 单脚直滑、鹤弯、管住内脚、标枪弯 | 没有单列 |
| 5 换弯与小弯 | 换弯平板一拍、点杖、变向横滑降、取景框小弯、点杖小弯 | 7–8 级 |
| 6 卡宾入门 | 滚刃双轨、J 弯、拖杖弯、手摸外靴、基础刻滑中弯 | 通往 9 级 |
| 7 动态刻滑 | 单脚刻滑、内脚起弯、屈腿换弯、大弯刻滑 | 9 级 |

鹤弯（Stork Turn，也叫鹤立弯）是抬起并管住内脚，只用外脚那块板滑，所有的力都在外脚。国标指国家体育总局冬季运动管理中心《双板滑雪大众技术等级标准》。

## 先说安全

这里不能代替现场教练。小人的动作按力学和教学资料算出来，是示意，不是真人录像。滑的时候不看手机：停在雪道边上，上面的人看得到你，再拿出来。

## 小人是怎么动的

没有动作捕捉，也没有模型文件，全部是代码：

1. 每个练习写成一组随时间变化的量：板的朝向、立刃、开角，胯和上身的姿势，手和杖的位置。
2. 雪靴锁住小腿，骨骼长度固定，用反向运动学解出膝盖和胯。
3. 身体倾斜由速度和弯的半径算出来，所以快弯自然倒得多，慢弯倒得少。
4. 雪痕也由同一组数据算出来。首页的滑杆、每个练习的图标、进度条，都是它在雪上真正会留下的痕迹。

错误动作是在正确动作上改几个量得到的，所以两边能严格对齐着比。

## 本地开发

需要 Node 22 或更新的版本。

```bash
npm ci
npm run dev         # 开发服务器
npm run check       # 类型检查、单元测试、构建、浏览器测试，发布前都要过
npm run proof       # 打印全部文字，通读校对用；后面可以加级别，例如 -- stork
```

浏览器测试默认用系统里的 Chrome，也可以用 `CHROME_BIN` 指定。想在 Safari 的内核里测，先运行一次 `npx playwright-core install --with-deps webkit`，再运行 `E2E_BROWSER=webkit npm run test:e2e`。每次推送，流水线会把两种都测一遍。

| 目录 | 内容 |
|---|---|
| `src/content/` | 级别、练习、毛病、资料出处。改教学内容只动这里 |
| `src/engine/` | 动作、骨骼求解、3D 场景 |
| `src/session/` | 上雪流程、姿势判断、语音 |
| `src/store/` | 本地进度和备份链接 |
| `src/pages/`、`src/ui/` | 页面和播放器 |
| `scripts/` | 构建：裁剪字体、预渲染、离线缓存 |
| `tests/` | 单元测试和真实浏览器测试（`tests/e2e/`） |
| `tools/` | 截图、生成静态图和图标的小工具 |

产品范围见 [PRODUCT.md](PRODUCT.md)，视觉规则见 [DESIGN.md](DESIGN.md)。

### 加一个练习

在 `src/content/drills/` 对应级别的文件里加一项。类型和测试会检查该有的字段、文字长度、动作会不会失去平衡、骨骼会不会拉伸。然后重新生成静态图：先开着 `npm run dev -- --port 5199`，再运行 `npm run make:posters`。

### 发布

推送到 `main` 会自动检查并发布到 GitHub Pages。发新版本：

1. 把 [CHANGELOG.md](CHANGELOG.md) 里“未发布”的内容移到新版本下面。
2. `npm version minor`（或 `patch`、`major`），它会改版本号、提交、打标签。
3. `git push --follow-tags`，GitHub Release 会按更新记录自动生成。
4. 发布完成后运行 `node tools/live.mjs`，在正式地址上检查页面、3D 和离线。

想用自己的域名，在仓库的 Pages 设置里填好就行，站点地址会自动跟着变。

## 资料和许可

教学内容参考了国家体育总局、PSIA-AASI、PSIA Northwest、Alpine Canada、CYSL 和国际雪联的公开资料，用自己的话重新整理。每个练习的页面底部写了出处，完整清单在网站的[说明页](https://imathwy.github.io/ski-coach/about/#sources)。

代码以 [MIT](LICENSE) 许可发布，用到或参考的开源项目：

| 项目 | 许可 | 用途 |
|---|---|---|
| [three.js](https://github.com/mrdoob/three.js) | MIT | 3D 画面 |
| [Preact](https://github.com/preactjs/preact)、[Signals](https://github.com/preactjs/signals) | MIT | 界面 |
| [得意黑 Smiley Sans](https://github.com/atelier-anchor/smiley-sans) | OFL-1.1 | 标题字体，按许可裁剪并改名为 Yitang Display，见 [OFL.txt](assets/fonts/OFL.txt) |
| [workout-cool](https://github.com/Snouzy/workout-cool)、[free-exercise-db](https://github.com/yuhonas/free-exercise-db) | MIT、Unlicense | 参考训练内容的组织方式 |
| [mannequin.js](https://github.com/boytchev/mannequin.js)、[digitizdat/ski](https://github.com/digitizdat/ski) | GPL-3.0 | 只参考思路，没有使用代码 |
