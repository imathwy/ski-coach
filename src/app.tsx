import { drillById, stageById } from './content';
import { faultById } from './content/faults';
import { t } from './lang';
import { ISSUES, SITE } from './meta';
import { About } from './pages/About';
import { DrillPage } from './pages/Drill';
import { FaultPage, FaultsPage } from './pages/Fix';
import { GoPage } from './pages/Go';
import { Home } from './pages/Home';
import { MovesPage } from './pages/Moves';
import { StagePage } from './pages/Stage';
import { link, pathOf, route, twin } from './router';
import { NoSave } from './ui/NoSave';

declare const __VERSION__: string;

/** 换成另一种语言，还是这一页。# 后面的在点的时候才带上：预渲染时不知道它是什么。没信号时先看另一种存过没有 */
function Switch({ path }: { path: string }) {
  return (
    <a
      class="lang"
      href={twin(path)}
      hreflang={t('en', 'zh-Hans')}
      lang={t('en', 'zh-Hans')}
      aria-label={t('EN, switch to English', '切换到中文')}
      onClick={(e) => {
        const to = twin(location.pathname) + location.hash;
        e.currentTarget.href = to;
        if (navigator.onLine || !('serviceWorker' in navigator)) return;
        e.preventDefault();
        import('./offline').then((m) => m.cross(to)).catch(() => location.assign(to));
      }}
    >
      {t('EN', '中文')}
    </a>
  );
}

function Header({ at, path }: { at: string; path: string }) {
  const here = (n: string) => (at.startsWith(n) ? 'page' : undefined);
  return (
    <header class="top">
      <a class="brand" href={link.home()} aria-label={t(`${SITE}，回首页`, `${SITE}, home`)}>
        {SITE}
      </a>
      <nav aria-label={t('主要页面', 'Main pages')}>
        <a href={`${link.home()}#route`}>{t('路线', 'Levels')}</a>
        <a href={link.moves()} aria-current={here('moves')}>
          {t('动作', 'Drills')}
        </a>
        <a href={link.faults()} aria-current={here('fault')}>
          {t('查毛病', 'Fix')}
        </a>
        <a href={link.about()} aria-current={here('about')}>
          {t('说明', 'About')}
        </a>
        <Switch path={path} />
      </nav>
    </header>
  );
}

function Missing() {
  return (
    <div class="page-head missing">
      <h1>{t('这条道没开放', 'This run is closed')}</h1>
      <p>{t('这个地址下没有内容，可能是链接写错了。', 'There is nothing at this address. The link may be mistyped.')}</p>
      <p>
        <a class="btn" href={link.home()}>
          {t('回首页', 'Back to the home page')}
        </a>
      </p>
    </div>
  );
}

export function App() {
  const r = route.value;
  const go = r.name === 'go';
  return (
    <>
      <a class="skip" href="#main">
        {t('跳到正文', 'Skip to the content')}
      </a>
      {!go && <Header at={r.name} path={pathOf(r)} />}
      <main id="main" tabIndex={-1}>
        {r.name === 'home' && <Home />}
        {r.name === 'stage' && <StagePage key={r.id} s={stageById(r.id)!} />}
        {r.name === 'moves' && <MovesPage />}
        {r.name === 'drill' && <DrillPage key={r.id} d={drillById(r.id)!} />}
        {r.name === 'go' && <GoPage key={r.id} d={drillById(r.id)!} />}
        {r.name === 'faults' && <FaultsPage />}
        {r.name === 'fault' && <FaultPage key={r.id} f={faultById(r.id)!} />}
        {r.name === 'about' && <About />}
        {r.name === 'missing' && <Missing />}
      </main>
      {!go && (
        <footer class="foot">
          <p>{t('滑雪有风险。这里的内容不能代替现场教练，滑的时候别看手机。', 'Skiing has risks. This site is no substitute for an instructor on the hill. Don’t look at your phone while you ski.')}</p>
          <p>
            <a href={`${link.about()}#safe`}>{t('雪道安全', 'Trail safety')}</a>
            <a href={`${link.about()}#sources`}>{t('资料出处', 'Sources')}</a>
            <a href={ISSUES}>{t('到 GitHub 反馈问题', 'Report a problem on GitHub')}</a>
            <span>{t(<>版本 {__VERSION__}</>, <>Version {__VERSION__}</>)}</span>
          </p>
        </footer>
      )}
      <NoSave />
    </>
  );
}
