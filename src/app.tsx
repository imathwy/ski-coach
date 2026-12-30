import { drillById, stageById } from './content';
import { faultById } from './content/faults';
import { SITE } from './meta';
import { About } from './pages/About';
import { DrillPage } from './pages/Drill';
import { FaultPage, FaultsPage } from './pages/Fix';
import { GoPage } from './pages/Go';
import { Home } from './pages/Home';
import { MovesPage } from './pages/Moves';
import { StagePage } from './pages/Stage';
import { link, route } from './router';
import { NoSave } from './ui/NoSave';

declare const __VERSION__: string;

function Header({ at }: { at: string }) {
  const here = (n: string) => (at.startsWith(n) ? 'page' : undefined);
  return (
    <header class="top">
      <a class="brand" href={link.home()} aria-label={`${SITE}，回首页`}>
        {SITE}
      </a>
      <nav aria-label="主要页面">
        <a href={`${link.home()}#route`}>路线</a>
        <a href={link.moves()} aria-current={here('moves')}>
          动作
        </a>
        <a href={link.faults()} aria-current={here('fault')}>
          查毛病
        </a>
        <a href={link.about()} aria-current={here('about')}>
          说明
        </a>
      </nav>
    </header>
  );
}

function Missing() {
  return (
    <div class="page-head missing">
      <h1>这条道没开放</h1>
      <p>这个地址下没有内容，可能是链接写错了。</p>
      <p>
        <a class="btn" href={link.home()}>
          回首页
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
        跳到正文
      </a>
      {!go && <Header at={r.name} />}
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
          <p>滑雪有风险。这里的内容不能代替现场教练，滑的时候别看手机。</p>
          <p>
            <a href={`${link.about()}#safe`}>雪道安全</a>
            <a href={`${link.about()}#sources`}>资料出处</a>
            <span>版本 {__VERSION__}</span>
          </p>
        </footer>
      )}
      <NoSave />
    </>
  );
}
