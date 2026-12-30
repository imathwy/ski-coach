// 量每帧的脚本用时，不含显卡：node tools/frame.mjs [练习…]。需要先起开发服务器：npm run dev -- --port 5199
// 别的地址用 AT 指定，例如 AT=http://localhost:5300/ski-coach/
import { chromium } from 'playwright-core';

const ids = process.argv.length > 2 ? process.argv.slice(2) : ['stork', 'short-turn', 'gs-carve'];
const b = await chromium.launch({ ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : { channel: 'chrome' }), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage();
await p.goto(`${process.env.AT ?? 'http://localhost:5199/ski-coach/'}tools/sheet.html`);
for (const id of [...ids, '首页'])
  console.log(
    await p.evaluate(async (id) => {
      const base = '/ski-coach/src/';
      const [{ Stage }, { TURN }, { STAGES, drillById, drillMotion }] = await Promise.all(['engine/stage.ts', 'engine/motion.ts', 'content/index.ts'].map((f) => import(base + f)));
      const c = document.createElement('canvas');
      c.style.cssText = 'position:fixed;left:0;top:0;width:200px;height:240px';
      document.body.append(c);
      const s = new Stage(c);
      const d = drillById(id);
      if (d) s.setMotion(drillMotion(d), { run: d.terrain.run, phase: 0.3 });
      else s.setLive({ ...TURN, ...STAGES[3].demo }, { run: 'green', slope: 12 });
      s.settle();
      s.renderer.render = () => {}; // 不算画的时间
      const spent = {};
      const watch = (o, k, name) => {
        const f = o[k].bind(o);
        spent[name] = 0;
        o[k] = (...a) => {
          const t = performance.now();
          const r = f(...a);
          spent[name] += performance.now() - t;
          return r;
        };
      };
      watch(s.rig, 'apply', '小人');
      watch(s, 'marks', '雪痕和扬雪');
      const run = (n) => {
        const t = performance.now();
        for (let i = 0; i < n; i++) s.advance(1 / 60);
        return performance.now() - t;
      };
      run(120); // 先热身，等脚本编译好
      for (const k in spent) spent[k] = 0;
      const N = 600;
      const all = run(N);
      s.dispose();
      c.remove();
      return `${id}：每帧 ${(all / N).toFixed(2)} 毫秒，其中${Object.entries(spent).map(([k, v]) => `${k} ${(v / N).toFixed(2)}`).join('、')}`;
    }, id),
  );
await b.close();
