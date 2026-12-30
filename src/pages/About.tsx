import { drillById } from '../content';
import { RULES, RULES_SOURCE, TERMS } from '../content/guide';
import { CREDITS, FILMS, SOURCES } from '../content/sources';
import { BASE, link } from '../router';
import { Keep } from './Keep';

export function About() {
  return (
    <article class="about">
      <header class="page-head">
        <h1>说明</h1>
        <p>先看安全，再看名词。资料从哪里来，也写在这里。</p>
      </header>

      <section aria-labelledby="safe">
        <h2 id="safe">安全</h2>
        <p>
          <strong>这里不能代替现场教练。</strong>小人的动作是按力学和教学资料算出来的示意，不是真人录像。你的身体、雪况和坡度都不一样，拿不准就请教练当面看。
        </p>
        <p>
          <strong>滑的时候不看手机。</strong>停在雪道边上，上面的人看得到你，再拿出来。
        </p>
        <p>
          <strong>第一次上雪，先请现场教练上一节课。</strong>戴好头盔。固定器让雪具店按你的身高、体重和水平调好，摔倒时板子才脱得开。
        </p>
        <p>
          <strong>一个人滑，先存好雪场的急救电话，</strong>告诉别人你在哪条道。累了就收工，别硬滑最后一趟。
        </p>
        <p>国际雪联给所有滑雪者定了十条守则，概括起来是：</p>
        <ol class="rules">
          {RULES.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ol>
        <p class="small">
          这是概括，不是官方译文。<a href={RULES_SOURCE.href}>{RULES_SOURCE.label}</a>
        </p>
      </section>

      <section aria-labelledby="terms">
        <h2 id="terms">名词</h2>
        <dl class="terms">
          {TERMS.map((t) => (
            <div key={t.term}>
              <dt>{t.term}</dt>
              <dd>
                {t.mean}
                {t.drill && (
                  <>
                    {' '}
                    <a href={link.drill(t.drill)}>看“{drillById(t.drill)!.title}”</a>
                  </>
                )}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="sources">
        <h2 id="sources">教学资料</h2>
        <p>练习的做法和要点参考了下面这些公开资料，用自己的话重新整理。每个练习的页面底部都写了出处。</p>
        <p>
          {FILMS.note}还想多看几个，可以翻<a href={FILMS.list.href}>{FILMS.list.label}</a>。
        </p>
        <ul class="sources">
          {SOURCES.map((s) => (
            <li key={s.id}>
              <h3>{s.title}</h3>
              <p>
                {s.org}。{s.used}
              </p>
              {s.urls.length > 0 && (
                <p>
                  {s.urls.map((u) => (
                    <a href={u.href} key={u.href}>
                      {u.label}
                    </a>
                  ))}
                </p>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="open">
        <h2 id="open">开源项目</h2>
        <ul class="credits">
          {CREDITS.map((c) => (
            <li key={c.name}>
              <a href={c.href}>{c.name}</a>
              <span>{c.license}</span>
              <span>{c.how}</span>
            </li>
          ))}
        </ul>
        <p class="small">
          标题字体的<a href={`${BASE}licenses/YitangDisplay-OFL.txt`}>许可证全文</a>。
        </p>
      </section>

      <Keep />
    </article>
  );
}
