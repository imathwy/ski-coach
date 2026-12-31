[中文](README.md) | English

# Turn by Turn

**Drill down. Level up.**

An online coach for alpine skiers. Pick a level, watch a 3D skier go through it step by step, ski it yourself, then check how you did. **One thing per run.**

**Try it, nothing to install: <https://imathwy.github.io/ski-coach/en/>** (Chinese version: <https://imathwy.github.io/ski-coach/>)

![Turn by Turn: the home page, the Stork turns level, more drills, why a drill isn't working, and on-snow mode](docs/preview-en.webp)

## What it does

- **One page per level, one step at a time.** 7 levels, 31 main drills, 101 steps. Tap a step and the 3D skier shows you that step.
- **More drills at every level.** Another 50 to pick from, 81 in all. Each has three steps and tells you when you've got it, what's wrong if you haven't, and how to fix it. You don't need them to pass a level.
- **Find a drill by what you want to work on.** The Drills page lists all 81 drills from easy to hard. Filter it by balance, outside foot, leg steering, edging, transitions and rhythm, speed control, or agility.
- **Watch real skiers.** 57 drills link to real skiers on YouTube. The videos play there, not on this site. Most are in English, and those come first.
- **Know when you've passed.** Every step says how much to ski and how to tell when you've got it. Every level also has a short checklist. Check off each item as you get it.
- **Know what's wrong when you're stuck.** Every step gives the most common reason, a fix you can try right away, and the step to go back to if that doesn't help.
- **See the movement clearly.** Play the 3D skier, drag through the movement, slow it down, and look from 5 angles. Tap a cue and the camera moves in on that part of the body. Tap a mistake and switch between wrong and right. In one-foot drills, a gauge shows which foot the force is on.
- **Pose the skier yourself.** Drag the sliders for upper body direction, edge angle, knee bend, fore-aft balance and angulation, and see how far is too far.
- **On-snow mode.** Big type, and a button you press and hold, so nothing gets tapped by accident. Turn on the voice and the coach says one line in your ear every 20 seconds: first what to do, then how it should feel, then what to change if it isn't working. Pick a female or a male voice. When you stop, you answer one question: did you do it? If not, you get the likely problem and a fix, and you ski it again. Miss it twice in a row and the site suggests going back a step. If step 1 is already too hard, you practice the one thing you're missing most, then come straight back. If you quit partway, one tap on the home page picks up where you left off.
- **Fix a problem.** Burning thighs, tails washing out, freezing up on steep slopes. Start from one of 15 things that feel wrong and find the cause and the drills for it.
- **Chinese and English.** Every drill, every page and the coach's voice come in both languages. The 中文 / EN switch in the top corner keeps you on the same page, and your progress is shared between the two.
- **Works with no signal.** Open the site once while you're online and give it about ten seconds. After that, it opens with no signal. Do this once for each language. On an iPhone, add it to your home screen first, then open it once from the icon. Turn on the coach's voice while you still have signal, too. Your progress stays on your device, and you can copy it as a link to take it with you.

| Level | Main drills, step by step | More drills, pick any | China level |
|---|---|---|---|
| 1 Wedge | Flat glide, Straight run, Wedge stop, Wedge turn, Airplane turn | Sidestep uphill, Herringbone climb, Step turn, Straight-run hops, Stop on a mark, Hands-on-knees turn, Foot-lift wedge turn, Backward wedge | 1–4 |
| 2 Wedge christie | Traverse, Sideslip, Wedge garland, Wedge christie turn | Falling leaf, Slip and set, Stepping traverse, Uphill arc, Wedge wiggles, Shrinking wedge | 5 |
| 3 Parallel | Parallel turn, Pole cradle turn, Thousand steps, Hockey stop | Parallel garland, No-pole turns, Poles behind your back, Shuffle turn, Turn to a stop, Wide and narrow stance, Change of pace, Hop over the pole | 6 (parallel turns) |
| 4 Stork turns | One-foot glide, Stork turn, Inside foot control, Javelin turn | Skating, One-foot J turn, Inside foot taps, Three ways to lift, Early foot switch, Pole cradle stork turn, Inside foot tips first, One ski only | None of its own |
| 5 Transitions and short turns | One flat beat, Pole plant, Pivot slips, Picture frame turns, Short turns | Flat 360, Double pole plant, Linked hockey stops, Lane change, Hourglass turns, Leapers, Sideslip to short turns, Hop turns | 8 |
| 6 Carving | Railroad tracks, J turn, Pole drag, Outside boot touch, Carved turn | Swizzles, Crab walk, Carved garland, Cowboy turns, Knee push turns, Tuck turns | Toward 9 |
| 7 Dynamic carving | One-foot carving, White Pass turn, Retraction turn, Long carved turns | Schlopy drill, Inside ski turn, Outrigger turn, Skate to arc, Edge-to-edge hops, Short carved turns | 9 (carving) |

In a stork turn, also called a lifted ski turn, you ski the whole turn on the outside ski. The inside foot is lifted off the snow and kept under control, and all the force is on the outside foot.

"China level" is the matching level in China's Technical Standard for Recreational Alpine Skiing Levels (双板滑雪大众技术等级标准), published by the Winter Sports Administrative Center of the General Administration of Sport of China.

## Safety first

This site can't replace an instructor on the hill. The 3D skier's movements are calculated from physics and teaching material. They show the idea and are not footage of a real person. Don't look at your phone while you ski. Stop at the side of the trail, where people above can see you, and then take it out.

## How the 3D skier moves

No motion capture and no model files. It's all code:

1. Each drill is a set of values that change over time: ski direction, edge angle, wedge angle, the pose of the hips and upper body, and the position of the hands and poles.
2. The boots lock the shins, bone lengths are fixed, and inverse kinematics solves for the knees and hips.
3. Body lean is calculated from speed and turn radius, so fast turns lean more and slow turns lean less.
4. The tracks in the snow come from the same values. The slider on the home page, the icon of each drill and the progress bar all show the tracks that movement would really leave.

A mistake is the correct movement with a few values changed, so the two line up exactly when you compare them. When the path itself is wrong, for example when the skier can't stop and slides too far, the whole movement is replaced with a wrong one.

Besides turns that repeat left and right, the 3D skier can do three more kinds of movement:

- **Turns that change along the way.** Size, speed and stance width can be different in every turn, as in Hourglass turns, Lane change and Change of pace.
- **Each foot on its own.** Climbing, stepping, skating, swizzles. Wherever a foot comes down, it leaves its mark in the snow. The skier can also ski backward, spin in place, or wear only one ski.
- **Jumps.** Straight-run hops, Leapers, Hop turns, Hop over the pole. The higher the jump, the longer the time in the air.

## Local development

You need Node 22 or newer.

```bash
npm ci
npm run dev                 # dev server, Chinese
npm run dev -- --mode en    # dev server, English. The address ends in /ski-coach/en/
npm run build               # builds both: Chinese into dist/, English into dist/en/
npm run check               # type check, unit tests, build, browser tests. Must pass before a release
npm run proof               # prints all text for proofreading. Add -- en for English, or -- stork en for one level
```

Browser tests use the Chrome on your system, or the one `CHROME_BIN` points to. To test in Safari's engine, run `npx playwright-core install --with-deps webkit` once, then `E2E_BROWSER=webkit npm run test:e2e`. Both languages have their own tests. The English suites are `pages-en`, `fit-en` and `english`. CI runs all of them in both browsers for every pull request and every push to `main`.

If you only changed the text of a few drills and want a quick check that it fits on small screens, build first, then run `ONLY="stork tap" node --test tests/e2e/fit-en.test.mjs`. For Chinese, use `fit.test.mjs`.

| Folder | What's in it |
|---|---|
| `src/content/` | Levels, main drills (`drills/`), more drills (`more/`), the coach's spoken lines (`voice.ts`), problems, videos of real skiers, sources. All in Chinese. To change the teaching, start here, then add the English |
| `src/en/` | The English for the teaching content, see "Two languages" below |
| `src/engine/` | Movements, skeleton solver, footprints and ski tracks, 3D scene |
| `src/session/` | On-snow flow, pose feedback, voice |
| `src/store/` | Progress on the device and backup links |
| `src/pages/`, `src/ui/` | Pages and the player |
| `scripts/` | Build: font subsetting, prerendering, offline cache |
| `tests/` | Unit tests and tests in real browsers (`tests/e2e/`) |
| `tools/` | Small tools for screenshots, still pictures and icons, and for [making the coach's voice](tools/voice/README.md) (in Chinese) |

What the product covers is in [PRODUCT.md](PRODUCT.md), and the visual rules are in [DESIGN.md](DESIGN.md). Both are in Chinese.

### Two languages

One source is built into two sites, one in Chinese and one in English.

- Interface text has both languages side by side in the code: `t('中文', 'English')`, from `src/lang.ts`. The build keeps only one of them (`scripts/lang.mjs`).
- Teaching content is written once, in Chinese, in `src/content/`. The English is in `src/en/content/`, one JSON file per source file. Each Chinese sentence is a key, and its value is the English.
- When you change a Chinese sentence, its English no longer matches. The build then stops with the file and line until you add the new English. To change only the English, edit the value in the JSON.
- `npm test` runs the unit tests for Chinese, then the ones about text again for English. They catch English that is too long, drill names in quotes that don't match, and sentences with no English yet.
- Style and word choices for the English are in the last section of [DESIGN.md](DESIGN.md) (in Chinese).

### Add a drill

Main drills go in `src/content/drills/`, in the file for their level. You need them to pass the level, so keep them few and good. All others go in `src/content/more/`, with `extra: true`. Both are written the same way, and both say what they mainly train (`aim`), which the Drills page uses to filter.

- Single moves, such as climbing or a small hop, go in `src/content/moves.ts`, so several drills can share them.
- `src/content/easier.ts` says which step of which drill to go back to when step 1 is too hard.
- What the coach says on snow goes in `src/content/voice.ts`, three lines per step, with the English in `src/en/content/voice.json`. The lines then have to be turned into sound. See [tools/voice/README.md](tools/voice/README.md) (in Chinese).
- Videos of real skiers go in `src/content/videos.ts`, by drill id. Watch the video yourself first and make sure it shows this drill. No more than three per drill, with videos in Chinese first. The English site moves the ones in English to the front by itself.
- The English for every sentence goes in the JSON file of the same name in `src/en/content/`.

Types and tests check that no field is missing, that text isn't too long, that the 3D skier doesn't lose balance and that bones don't stretch. `npm run -s proof -- stork en` prints all the English of that level, and without `en` it prints the Chinese. Read both through once. Last, make the still pictures again, which both languages share: keep `npm run dev -- --port 5199` running and run `npm run make:posters`.

### Release

A push to `main` is checked and published to GitHub Pages automatically. To release a new version:

1. Build, then run `node tools/links.mjs` to see whether the videos and sources on other sites still open.
2. In [CHANGELOG.md](CHANGELOG.md) (in Chinese), move everything under `[未发布]` ("unreleased") to the new version.
3. Run `npm version minor` (or `patch`, `major`). It changes the version number, commits and adds the tag.
4. Run `git push`. When every check has passed and the site is updated, run `node tools/live.mjs` to check pages, 3D and offline use at the real address.
5. If all is well, push the tag with `git push --follow-tags`. The GitHub Release is made from the changelog.

### Use your own domain

1. Verify the domain under Pages in your GitHub account settings. It asks you to add a TXT record, which has to stay there. Once it's verified, nobody else can use it for their own site. See [GitHub's guide](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/verifying-your-custom-domain-for-github-pages).
2. Add a DNS record at your domain registrar. For a subdomain such as `www`, add a CNAME that points to `imathwy.github.io`. For a bare domain, add A records that point to GitHub's addresses. See [GitHub's guide](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site). With Cloudflare DNS, turn the proxy off, or GitHub can't get a certificate.
3. When the DNS record works, enter the domain in the repository's Pages settings, with or without `www`, whichever you'll keep using. The old address starts to redirect right away.
4. In Actions, run Site once by hand. The addresses inside every page have to be made again, and until the run finishes the pages on the new domain are broken.
5. Turn on Enforce HTTPS in the Pages settings as soon as you can, which may take up to a day, then run Site again. Offline use doesn't work without HTTPS.

The old address then redirects to the new domain. A browser that has opened the old address uses the version it saved for offline use. Once all five steps are done, the page says "This site has moved", and one tap takes the skier there with their progress. A home screen icon still points to the old address and has to be added again.

Two cases can't bring their progress along. Versions up to 1.4.1 don't say anything, and apps such as WeChat mostly save no offline version, so they go straight to the new domain. The progress is still on the phone, stored under `https://imathwy.github.io`. If someone needs it back, a small page in another repository of this account can read `yitang.progress` and pass it on in a link.

If the new domain later points to another server, older phones recognize the new site only when all three of these hold:

- The domain is still in the repository's Pages settings, so the old address keeps redirecting.
- The redirect goes to an `https://` address. Run `curl -I https://imathwy.github.io/ski-coach/sw.js` and look at the `Location` line.
- That server sends `Access-Control-Allow-Origin: *` with `sw.js`.

## Sources and license

The teaching draws on public material from the General Administration of Sport of China, PSIA-AASI, PSIA Northwest, Alpine Canada, U.S. Ski & Snowboard, CYSL and FIS, plus a community drill sheet and a few threads on the SkiTalk forum, all rewritten in our own words. Every drill page lists its sources at the bottom. The full list is on the site's [About page](https://imathwy.github.io/ski-coach/en/about/#sources).

The videos of real skiers were published by other people. This site only links to them. It doesn't repost them, and opening the site sends no request to YouTube. They were picked by title, channel and screenshots, not watched from start to finish. If one is wrong or no longer plays, please file an [issue](https://github.com/imathwy/ski-coach/issues).

The code is released under the [MIT license](LICENSE). Open-source projects it uses or learned from:

| Project | License | Used for |
|---|---|---|
| [three.js](https://github.com/mrdoob/three.js) | MIT | 3D graphics |
| [Preact](https://github.com/preactjs/preact), [Signals](https://github.com/preactjs/signals) | MIT | User interface |
| [Smiley Sans (得意黑)](https://github.com/atelier-anchor/smiley-sans) | OFL-1.1 | Title font, subset and renamed Yitang Display as its license requires. See [OFL.txt](assets/fonts/OFL.txt) |
| [Qwen3-TTS](https://github.com/QwenLM/Qwen3-TTS) | Apache-2.0 | The coach's voices. They come with the model and are not recordings of a person |
| [workout-cool](https://github.com/Snouzy/workout-cool), [free-exercise-db](https://github.com/yuhonas/free-exercise-db) | MIT, Unlicense | Ideas for organizing training content |
| [mannequin.js](https://github.com/boytchev/mannequin.js), [digitizdat/ski](https://github.com/digitizdat/ski) | GPL-3.0 | Ideas only, no code used |
