# Recipes: persona, storyboard, small component tree

Some artifacts have no board of their own: they are a few cards in a grid. Build them in `dpk-view-plain` from the CSS atoms that `components.js` ships (`.dpk-grid`, `.dpk-card`, `.dpk-avatar`, `dl.dpk-dl`, `.dpk-badge`, `.dpk-smartphone`; see the [catalog](https://d-kimuson.github.io/dev-process-kit/#catalog-persona)) and wrap them in `dpk-commentable` (`components/commentable.md`), so every card or frame takes a comment of its own. Load `views/plain.js` and `components.js`.

The finished sample: [persona and storyboard](https://d-kimuson.github.io/dev-process-kit/persona-storyboard.html).

## Persona

Use a persona when designers and engineers must picture the same user before building a feature. Write it from interviews, and say whom and when you interviewed.

| Card         | Contents                                                                     |
| ------------ | ---------------------------------------------------------------------------- |
| Profile      | `.dpk-avatar`, name, role, then the facts that change design in `dl.dpk-dl`  |
| Goals        | What the person wants to finish, as a `ul`                                   |
| Frustrations | What costs them time today, as a `ul`                                        |
| Day          | When each task happens, as a `dl.dpk-dl`                                     |
| Quote        | One sentence in their words, in a `figure` with the evidence as `figcaption` |

```html
<script type="module" src="https://cdn.jsdelivr.net/npm/dev-process-kit@<version>/dist/views/plain.js"></script>
<script type="module" src="https://cdn.jsdelivr.net/npm/dev-process-kit@<version>/dist/components.js"></script>
<style>
  .persona {
    grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
    --dpk-card-gap: 12px;
  }
  .persona figure {
    margin: 0;
  }
  .persona-who {
    display: flex;
    align-items: center;
    gap: 12px;
    padding-bottom: 12px;
    border-bottom: 1px solid var(--dpk-rule);
  }
  .persona-who h3,
  .persona-who p {
    margin: 0;
  }
  .persona blockquote {
    margin: 0;
    font-size: var(--dpk-text-lg);
  }
  @media (max-width: 760px) {
    .persona {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>

<dpk-app storage-key="persona-project-manager">
  <dpk-page name="persona" label="ペルソナ">
    <dpk-view-plain>
      <script type="application/json">
        {
          "title": "ペルソナ: プロジェクトマネージャー",
          "sections": [{ "id": "persona", "title": "プロジェクトマネージャーのペルソナ" }]
        }
      </script>

      <div slot="main">
        <section data-dpk-target="section:persona">
          <h2>プロジェクトマネージャーのペルソナ</h2>
          <button type="button" class="dpk-comment-btn" data-dpk-comment="section:persona">
            このペルソナにコメント
          </button>
          <p class="dpk-muted">プロジェクトマネージャー 6 名へのインタビュー (2026 年 11 月) から作成。</p>

          <dpk-commentable id="persona-sato" heading="ペルソナ: 佐藤 健太">
            <div class="dpk-grid persona">
              <article class="dpk-card" data-dpk-item="persona:profile" data-dpk-label="佐藤 健太: プロフィール">
                <div class="persona-who">
                  <span class="dpk-avatar" data-size="lg" data-tone="blue" aria-hidden="true">佐</span>
                  <div>
                    <h3>佐藤 健太</h3>
                    <p class="dpk-muted">プロジェクトマネージャー · 38 歳</p>
                  </div>
                </div>
                <dl class="dpk-dl">
                  <dt>担当プロジェクト</dt>
                  <dd>12 件</dd>
                  <dt>端末</dt>
                  <dd>Mac と Windows の PC</dd>
                  <dt>IT 習熟</dt>
                  <dd>高 (表計算と自動化が得意)</dd>
                </dl>
              </article>
              <div class="dpk-grid" data-cols="2">
                <article class="dpk-card" data-dpk-item="persona:goals" data-dpk-label="佐藤 健太: 目標">
                  <h3>目標</h3>
                  <ul>
                    <li>進捗確認の会議を半分にする</li>
                    <li>週次レポートを自動でまとめる</li>
                  </ul>
                </article>
                <article class="dpk-card" data-dpk-item="persona:frustrations" data-dpk-label="佐藤 健太: 不満">
                  <h3>不満</h3>
                  <ul>
                    <li>進捗がチャット・表計算・タスク管理に分散している</li>
                    <li>同じ内容を複数のツールへ手で転記している</li>
                  </ul>
                </article>
                <article class="dpk-card" data-dpk-item="persona:day" data-dpk-label="佐藤 健太: 1 日の流れ">
                  <h3>1 日の流れ</h3>
                  <dl class="dpk-dl">
                    <dt>9:00</dt>
                    <dd>朝会で blocker を確認する</dd>
                    <dt>夕方</dt>
                    <dd>進捗レポートを更新する</dd>
                  </dl>
                </article>
                <figure
                  class="dpk-card"
                  data-tone="accent"
                  data-dpk-item="persona:quote"
                  data-dpk-label="佐藤 健太: 口癖"
                >
                  <h3>口癖</h3>
                  <blockquote>「進捗を聞くために、毎週 3 つのツールを開いて回っている」</blockquote>
                  <figcaption class="dpk-muted">インタビューで 6 名中 4 名が同じ趣旨を話した</figcaption>
                </figure>
              </div>
            </div>
          </dpk-commentable>
        </section>
      </div>
    </dpk-view-plain>
  </dpk-page>
</dpk-app>
```

- One persona per page. Several personas go in several `<dpk-page>`s, each with its own `dpk-commentable` id.
- Keep only the facts that change a design decision. Age and family are noise unless the feature depends on them.
- Give each card a `data-dpk-label` with the persona's name, so a comment reads as "佐藤 健太: 不満" in the review.

## Storyboard

Use a storyboard to agree on the moment a requirement comes from: what the user is doing, where, and what they see. Write the requirement in one sentence above the frames.

- One event per frame, in an `ol`, so the order is in the markup.
- A frame is a `figure`: the picture, then a `figcaption` that says what happens. Stick figures in inline SVG are enough; a screen goes in a small `.dpk-smartphone`.
- Emphasize only the frame the requirement comes from, with `data-state="highlight"` and an accent badge.

```html
<script type="module" src="https://cdn.jsdelivr.net/npm/dev-process-kit@<version>/dist/views/plain.js"></script>
<script type="module" src="https://cdn.jsdelivr.net/npm/dev-process-kit@<version>/dist/components.js"></script>
<style>
  .storyboard {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .frame figure {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin: 0;
  }
  .frame-visual {
    position: relative;
    display: grid;
    place-items: center;
    height: 252px;
    border-radius: var(--dpk-radius-lg);
    background: var(--dpk-paper-sunken);
  }
  .frame-visual > .dpk-badge {
    position: absolute;
    top: 8px;
    left: 8px;
  }
  .frame .dpk-smartphone {
    --dpk-smartphone-width: 124px;
    padding: 6px;
    border-radius: 20px;
  }
  .screen {
    padding: 12px 8px;
    font-size: 10px;
  }
  .sketch {
    width: 180px;
    fill: none;
    stroke: var(--dpk-ink-soft);
    stroke-width: 2;
    stroke-linecap: round;
  }
  .sketch .tone {
    fill: var(--dpk-accent-soft);
    stroke: var(--dpk-accent);
  }
</style>

<dpk-app storage-key="storyboard-out-of-stock">
  <dpk-page name="storyboard" label="ストーリーボード">
    <dpk-view-plain>
      <script type="application/json">
        {
          "title": "ストーリーボード: 在庫切れ通知",
          "sections": [{ "id": "storyboard", "title": "在庫切れ通知から代替品を選ぶ" }]
        }
      </script>

      <div slot="main">
        <section data-dpk-target="section:storyboard">
          <h2>在庫切れ通知から代替品を選ぶ</h2>
          <button type="button" class="dpk-comment-btn" data-dpk-comment="section:storyboard">
            このストーリーボードにコメント
          </button>
          <p>通知を受けた直後に代替品を 1 タップで選べることが、この場面の要件になる。</p>

          <dpk-commentable id="storyboard-out-of-stock" heading="ストーリーボード: 在庫切れ通知">
            <ol class="dpk-grid storyboard" data-cols="3">
              <li class="dpk-card frame" data-dpk-item="frame:train" data-dpk-label="コマ 1: 電車でアプリを開く">
                <figure>
                  <div class="frame-visual">
                    <span class="dpk-badge" aria-hidden="true">1</span>
                    <svg
                      class="sketch"
                      viewBox="0 0 180 140"
                      role="img"
                      aria-label="電車の座席でスマートフォンを見る人"
                    >
                      <circle cx="50" cy="48" r="12" />
                      <path d="M38 108 V78 Q38 64 50 64 Q62 64 62 78 V108 Z" />
                      <path d="M8 132 H172" />
                      <rect class="tone" x="72" y="82" width="11" height="17" rx="2" />
                    </svg>
                  </div>
                  <figcaption>仕事帰りの電車で、ネットスーパーのアプリを開く</figcaption>
                </figure>
              </li>
              <li
                class="dpk-card frame"
                data-state="highlight"
                data-dpk-item="frame:notice"
                data-dpk-label="コマ 2: 在庫切れの通知が届く"
              >
                <figure>
                  <div class="frame-visual">
                    <span class="dpk-badge" data-tone="accent" aria-hidden="true">2</span>
                    <div class="dpk-smartphone">
                      <div class="dpk-smartphone-screen">
                        <div class="screen"><b>牛乳 1L が在庫切れ</b><br />配送前に代わりの商品を選べます</div>
                      </div>
                    </div>
                  </div>
                  <figcaption>配送の前に「牛乳が在庫切れ」の通知が届く</figcaption>
                </figure>
              </li>
              <li class="dpk-card frame" data-dpk-item="frame:pick" data-dpk-label="コマ 3: 代替品を選ぶ">
                <figure>
                  <div class="frame-visual">
                    <span class="dpk-badge" aria-hidden="true">3</span>
                    <div class="dpk-smartphone">
                      <div class="dpk-smartphone-screen">
                        <div class="screen"><b>代わりの商品</b><br />✓ 牛乳 500mL × 2</div>
                      </div>
                    </div>
                  </div>
                  <figcaption>1 タップで代替品を選ぶと、そのまま注文が変わる</figcaption>
                </figure>
              </li>
            </ol>
          </dpk-commentable>
        </section>
      </div>
    </dpk-view-plain>
  </dpk-page>
</dpk-app>
```

- Number the frames with a badge marked `aria-hidden="true"`: the `ol` already gives screen readers the order.
- A `.dpk-smartphone-screen` is always light, like a real phone screen. Write the text inside it in fixed light colors, not in `--dpk-ink`.
- Six frames fill two rows of `data-cols="3"`; under 640px the grid becomes one column.

## Small component tree

A tree of a handful of components needs no board: draw it with `dpk-diagram` (`components/diagram.md`) inside the page, with `direction="down"` and one edge per parent and child. Use `dpk-board-tree-diagram` (`boards/tree-diagram.md`) when the tree is the page's subject: many nodes, folding, or comments on each node.
