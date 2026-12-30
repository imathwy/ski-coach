import { drillById } from '../content';
import { RULES, RULES_SOURCE, TERMS } from '../content/guide';
import { CREDITS, FILMS, SOURCES } from '../content/sources';
import { EN, t } from '../lang';
import { ISSUES } from '../meta';
import { ROOT, link } from '../router';
import { Keep } from './Keep';

export function About() {
  return (
    <article class="about">
      <header class="page-head">
        <h1>{t('说明', 'About')}</h1>
        <p>
          {t('先看安全，再看名词和资料出处。最下面能', 'Safety, ski terms and sources. At the bottom, ')}
          <a href="#data">{t('备份进度', 'back up your progress')}</a>
          {t('，也写了怎么', ' and ')}
          <a href="#install">{t('放到手机主屏幕', 'add the site to your home screen')}</a>
          {t('。', '.')}
        </p>
      </header>

      <section aria-labelledby="safe">
        <h2 id="safe">{t('安全', 'Safety')}</h2>
        <p>
          <strong>{t('这里不能代替现场教练。', 'This site can’t replace an instructor on the hill. ')}</strong>
          {t(
            '小人的动作是按力学和教学资料算出来的示意，不是真人录像。你的身体、雪况和坡度都不一样，拿不准就请教练当面看。',
            'The 3D skier’s moves are calculated from physics and teaching material to show the idea. They aren’t a recording of a real skier. Your body, the snow and the slope are all different, so if you’re not sure, have an instructor watch you.',
          )}
        </p>
        <p>
          <strong>{t('滑的时候不看手机。', 'Don’t look at your phone while you ski. ')}</strong>
          {t('停在雪道边上，上面的人看得到你，再拿出来。', 'Stop at the side of the trail, where people above can see you, before you take it out.')}
        </p>
        <p>
          <strong>{t('第一次上雪，先请现场教练上一节课。', 'First time on snow? Take a lesson with an instructor first. ')}</strong>
          {t('戴好头盔。固定器让雪具店按你的身高、体重和水平调好，摔倒时板子才脱得开。', 'Wear a helmet. Have the ski shop set your bindings for your height, weight and ability, so your skis release when you fall.')}
        </p>
        <p>
          <strong>{t('一个人滑，先存好雪场的急救电话，', 'Skiing alone? Save the resort’s ski patrol number first, ')}</strong>
          {t('告诉别人你在哪条道。累了就收工，别硬滑最后一趟。', 'and tell someone which trail you’re on. When you’re tired, call it a day. Don’t force one last run.')}
        </p>
        <p>{t('国际雪联给所有滑雪者定了十条守则，概括起来是：', 'The International Ski and Snowboard Federation (FIS) has ten rules for everyone on the slopes. In short:')}</p>
        <ol class="rules">
          {RULES.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ol>
        <p class="small">
          {t('这是概括，不是官方译文。', 'This is a summary, not the official text. ')}
          <a href={RULES_SOURCE.href}>{RULES_SOURCE.label}</a>
        </p>
      </section>

      <section aria-labelledby="terms">
        <h2 id="terms">{t('名词', 'Terms')}</h2>
        {EN && <p>Distances are in meters. One meter is a little over 3 feet, and a ski is a little under 2 meters long.</p>}
        <dl class="terms">
          {TERMS.map((x) => (
            <div key={x.term}>
              <dt>{x.term}</dt>
              <dd>
                {x.mean}
                {x.drill && (
                  <>
                    {' '}
                    <a href={link.drill(x.drill)}>{t(`看“${drillById(x.drill)!.title}”`, `See “${drillById(x.drill)!.title}”`)}</a>
                  </>
                )}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="sources">
        <h2 id="sources">{t('教学资料', 'Teaching sources')}</h2>
        <p>{t('练习的做法和要点参考了下面这些公开资料，用自己的话重新整理。每个练习的页面底部都写了出处。', 'How the drills work and what to look for comes from the public material below, rewritten in our own words. Each drill page lists its sources at the bottom.')}</p>
        <p>
          <strong>{t('还没有请持证教练逐条审过。', 'No certified instructor has checked every line yet. ')}</strong>
          {t('发现教得不对，请', 'If something is taught wrong, please ')}
          <a href={ISSUES}>{t('到 GitHub 上说一声', 'tell us on GitHub')}</a>
          {t('。', '.')}
        </p>
        <p>
          {FILMS.note}
          {t('还想多看几个，可以翻', ' Want more? Browse ')}
          <a href={FILMS.list.href}>{FILMS.list.label}</a>
          {t('。', '.')}
        </p>
        <ul class="sources">
          {SOURCES.map((s) => (
            <li key={s.id}>
              <h3>{s.title}</h3>
              <p>
                {s.org}
                {t('。', '. ')}
                {s.used}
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
        <h2 id="open">{t('开源项目', 'Open-source projects')}</h2>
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
          {t('标题字体的', 'Read the ')}
          <a href={`${ROOT}licenses/YitangDisplay-OFL.txt`}>{t('许可证全文', 'full license for the heading font')}</a>
          {t('。', '.')}
        </p>
      </section>

      <Keep />
    </article>
  );
}
