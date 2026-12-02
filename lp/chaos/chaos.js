/**
 * Chaos harness: renders any dev-process-kit view or board with any registered fixture, the way an
 * agent-generated page would (one `<dpk-app>` holding one `<dpk-page>`, whose content is the view or
 * board, its base data baked into a `<script type="application/json">` child, loaded via
 * `../kit.js`), so the result can be screenshotted headlessly across viewport/theme/lang by
 * `dev/qa/chaos-capture.ts`.
 *
 * Not published: `.github/workflows/pages.yml` only copies top-level `lp/*.html` and `lp/*.js`, so
 * `lp/chaos/**` never reaches GitHub Pages.
 *
 * URL contract: `?content=<name>&fixture=<name>[&theme=light|dark][&lang=ja|en][&notes=on]`.
 * With no `content`, this renders an index of every content x fixture as links.
 *
 * Fixture contract (see `lp/chaos/fixtures/plain.js` for a worked example). `fixtures/components.js`
 * and `fixtures/grill.js` are special-cased: components are no content of their own, and grill
 * (ADR 20261016_grill-in-core) is a feature of every content's shell rather than a content of its
 * own, so both render through `plain` and are merged into `plain`'s registry.
 *
 * @typedef {{
 *   description: string,
 *   base: unknown,
 *   grill?: unknown,
 *   slots?: string,
 *   attributes?: Record<string, string>,
 *   lang?: 'ja'|'en',
 *   hash?: string,
 *   draft?: Array<{ type: string, target: string | { type: string, id: string }, payload?: unknown }>,
 *   comments?: Array<[target: string, body: string]>,
 *   prepare?: (el: HTMLElement) => void | Promise<void>,
 * }} Fixture
 */

import { loadKit } from '../kit.js';

/**
 * Every content this kit can put in a page, in `docs/` order: the six views and the four boards
 * that are a page's whole subject. `entries` is what must be loaded before the element exists — a
 * view has an entry of its own, every board ships in `boards.js` — and `plain` also loads the
 * components and boards that the fixtures merged into its registry embed.
 */
const CONTENTS = [
  { name: 'prototype', kind: 'view', entries: ['views/prototype.js'] },
  { name: 'usm', kind: 'view', entries: ['views/usm.js'] },
  { name: 'event-storming', kind: 'board', entries: ['boards.js'] },
  { name: 'example-mapping', kind: 'board', entries: ['boards.js'] },
  { name: 'plain', kind: 'view', entries: ['views/plain.js', 'components.js', 'boards.js'] },
  { name: 'slides', kind: 'view', entries: ['views/slides.js'] },
  { name: 'task-board', kind: 'view', entries: ['views/task-board.js'] },
  { name: 'delegation-poker', kind: 'view', entries: ['views/delegation-poker.js'] },
  { name: 'whiteboard', kind: 'board', entries: ['boards.js'] },
  { name: 'bpmn', kind: 'board', entries: ['boards.js'] },
];

/**
 * Attributes the app owns, because the app is the shell: the draft's storage, the color scheme and
 * the review popover it opens on load. Everything else a fixture names belongs to the content
 * element itself (`mode` on delegation poker, `style` on a board).
 */
const APP_ATTRIBUTES = new Set(['notes', 'theme', 'storage', 'storage-key']);

const tagFor = (content) => `dpk-${content.kind}-${content.name}`;

const root = document.getElementById('app');

/** The JSON block an element reads as its base data; the questions block goes after it (docs/index.md#base-data). */
const jsonBlock = (value, attribute) => {
  const script = document.createElement('script');
  script.type = 'application/json';
  if (attribute !== undefined) script.setAttribute(attribute, '');
  script.textContent = JSON.stringify(value);
  return script;
};

/** Loads one `lp/chaos/fixtures/*.js` registry module, or `null` when there is none (yet). */
const loadFixtureModule = async (name) => {
  try {
    const module = await import(`./fixtures/${name}.js`);
    return module.default ?? null;
  } catch (error) {
    console.error(`chaos: could not load fixtures/${name}.js`, error);
    return null;
  }
};

/**
 * Loads `lp/chaos/fixtures/<content>.js`, or `null` when there is none (yet).
 *
 * Components are no content, so `fixtures/components.js` (diagrams and standalone components,
 * rendered through `slot="main"`) has no content of its own; neither is grill (core now, not a
 * content — see the file-level comment). Both sets of fixtures are merged into `plain`'s, the
 * content that hosts arbitrary slotted content.
 */
const loadFixtures = async (name) => {
  const own = await loadFixtureModule(name);
  if (name !== 'plain') return own;
  const components = await loadFixtureModule('components');
  const grill = await loadFixtureModule('grill');
  return { ...own, ...components, ...grill };
};

/** `{ content: [fixtureName, ...] }` for every content that has a fixture file. Exposed for chaos-capture.ts. */
const discoverAll = async () => {
  const entries = await Promise.all(CONTENTS.map(async (content) => [content.name, await loadFixtures(content.name)]));
  /** @type {Record<string, string[]>} */
  const discovered = {};
  for (const [name, fixtures] of entries) {
    if (fixtures !== null) discovered[name] = Object.keys(fixtures);
  }
  return discovered;
};

const link = (href, text) => {
  const a = document.createElement('a');
  a.href = href;
  a.textContent = text;
  return a;
};

/** No `content`: list every content x fixture as links. */
const renderIndex = async () => {
  const discovered = await discoverAll();
  window.chaosFixtures = discovered;

  const title = document.createElement('h1');
  title.textContent = 'dev-process-kit — chaos harness';
  root.append(title);

  const intro = document.createElement('p');
  intro.textContent = 'Pick a content x fixture to render it in isolation, with memory-only storage.';
  root.append(intro);

  for (const content of CONTENTS) {
    const fixtureNames = discovered[content.name];
    const section = document.createElement('section');
    const heading = document.createElement('h2');
    heading.textContent = `${content.name} (${content.kind})`;
    section.append(heading);

    if (fixtureNames === undefined) {
      const empty = document.createElement('p');
      empty.className = 'chaos-empty';
      empty.textContent = '(no fixtures yet)';
      section.append(empty);
    } else {
      const list = document.createElement('ul');
      for (const fixtureName of fixtureNames) {
        const item = document.createElement('li');
        item.append(link(`?content=${content.name}&fixture=${fixtureName}`, fixtureName));
        list.append(item);
      }
      section.append(list);
    }
    root.append(section);
  }

  document.documentElement.dataset.chaosReady = 'true';
};

/** A `content` given but no `fixture`: list that content's fixtures as a convenience. */
const renderFixtureList = (content, fixtures) => {
  window.chaosFixtures = { [content.name]: Object.keys(fixtures) };

  const title = document.createElement('h1');
  title.textContent = `${content.name} — fixtures`;
  root.append(title);

  const list = document.createElement('ul');
  for (const [name, fixture] of Object.entries(fixtures)) {
    const item = document.createElement('li');
    item.append(link(`?content=${content.name}&fixture=${name}`, name));
    if (fixture.description) item.append(document.createTextNode(` — ${fixture.description}`));
    list.append(item);
  }
  root.append(list);

  document.documentElement.dataset.chaosReady = 'true';
};

const renderError = (message) => {
  document.documentElement.dataset.chaosError = message;
  const p = document.createElement('p');
  p.setAttribute('role', 'alert');
  p.textContent = message;
  root.append(p);
};

const toTargetObject = (target) => {
  if (typeof target !== 'string') return target;
  const separator = target.indexOf(':');
  return { type: target.slice(0, separator), id: target.slice(separator + 1) };
};

/**
 * Inside an app, every target is addressed inside its page after an `@` (`story:checkout.pay@scope`,
 * docs/page.md#targets), which is also how the draft stores it. A fixture writes the target its own
 * content's `actions.ts`/`apply.ts` uses, so this is the one place that turns one into the other.
 *
 * A board takes no domain target through the app: its own chrome addresses every element as
 * `element:<provider>/<domainType>/<domainId>` (ADR 20260924_component-element-actions), and its
 * `reduce.ts#nativeTargetOf` unwraps that back into the plain domain target, so the "kind" segment is
 * the domain target's own `type`, verbatim.
 */
const actionTarget = (content, provider, target) => {
  const resolved = toTargetObject(target);
  const scoped = provider === null ? resolved : { type: 'element', id: `${provider}/${resolved.type}/${resolved.id}` };
  return { type: scoped.type, id: `${scoped.id}@${content.name}` };
};

/**
 * `commentRef`'s own "kind" label mostly matches the domain target type its board's `actions.ts` uses
 * (whiteboard, example-mapping — verified call-by-call), so a fixture's `comments` entry (already
 * written in that domain vocabulary, e.g. `item:idea-1`) wraps the same way a draft target does.
 * Event storming's individual notes are the one exception: its domain target type is `element` (every
 * note, command, hotspot or actor alike), but `commentRef('note', …)` gives it the human-facing kind
 * `note` instead — so a fixture comment on one (`element:customer`) needs that one kind translated to
 * line up with the option `commentTargets` actually offers, or it would dispatch fine (comments take
 * any target) but never highlight the note it was meant for.
 */
const COMMENT_KIND_OVERRIDES = { 'event-storming': { element: 'note' } };

const commentTarget = (content, provider, target) => {
  if (provider === null) return actionTarget(content, provider, target);
  const { type, id } = toTargetObject(target);
  const kind = COMMENT_KIND_OVERRIDES[content.name]?.[type] ?? type;
  return { type: 'element', id: `${provider}/${kind}/${id}@${content.name}` };
};

/**
 * Dispatches the fixture's draft one action at a time. `dispatch()` rejects an action whose target is
 * missing, but a real page meets such actions all the time: a draft persisted against an older base.
 * Those are restored the way storage restores them (`importDraft`), so they show up stale.
 * `data-chaos-stale` counts them, so a fixture typo is still visible in the report.
 */
const applyDraft = (app, content, provider, draft) => {
  const rejected = [];
  for (const input of draft) {
    const outcome = app.api.dispatch({ ...input, target: actionTarget(content, provider, input.target) });
    if (!outcome.ok) rejected.push(input);
  }
  if (rejected.length === 0) return;
  const restored = rejected.map((input, index) => ({
    id: `chaos-stale-${index}`,
    type: input.type,
    target: actionTarget(content, provider, input.target),
    payload: input.payload ?? {},
    createdAt: new Date(Date.UTC(2026, 0, 1, 0, index)).toISOString(),
  }));
  app.api.importDraft([...app.api.actions, ...restored]);
  const kept = app.api.actions.filter((action) => action.id.startsWith('chaos-stale-')).length;
  document.documentElement.dataset.chaosStale = `${kept}/${rejected.length}`;
};

/**
 * A page content draws no banner of its own (the app owns the shell), so the kit reports a base JSON
 * its content rejects on the console and nowhere else. Turn that into `data-chaos-error`: a fixture
 * whose data stopped validating must not read as an empty page that rendered.
 */
const KIT_DATA_ERROR = /^\[dev-process-kit\] invalid (?:base|element) data:/;
const kitDataErrors = [];
const logError = console.error.bind(console);
console.error = (...args) => {
  logError(...args);
  const first = args[0];
  if (typeof first === 'string' && KIT_DATA_ERROR.test(first)) kitDataErrors.push(String(args[1]));
};

/** Renders one content x fixture combination into `#app`, applying query overrides, then flags readiness. */
const renderFixture = async (content, fixtureName, fixture, overrides) => {
  const explicitLang = overrides.lang ?? fixture.lang;
  if (explicitLang) document.documentElement.lang = explicitLang;
  document.documentElement.dataset.chaosLang = explicitLang ?? 'en';

  // A fresh navigation starts with an empty hash; set it before the elements connect, so the app's
  // initial navigation (read once, on connect) picks it up.
  location.hash = fixture.hash ?? '';

  const app = document.createElement('dpk-app');
  app.setAttribute('storage', 'memory');
  app.setAttribute('storage-key', `chaos:${content.name}:${fixtureName}`);
  if (explicitLang) app.setAttribute('lang', explicitLang);
  app.append(jsonBlock({ title: `${content.name} — ${fixtureName}` }));

  const el = document.createElement(tagFor(content));
  // A board scopes its own comment targets and element actions by its `id`, which is also the provider
  // segment `actionTarget`/`commentTarget` build every fixture target with. Without one, both are
  // addressed by the page name instead, and `commentTargets` groups every target under a blank label.
  if (content.kind === 'board') el.id = content.name;
  el.append(jsonBlock(fixture.base ?? {}));
  if (fixture.grill !== undefined) el.append(jsonBlock(fixture.grill, 'data-dpk-grill'));
  // The fixture's own markup is the author's, written as HTML exactly as a page's would be.
  if (fixture.slots !== undefined) el.append(document.createRange().createContextualFragment(fixture.slots));

  for (const [name, value] of Object.entries(fixture.attributes ?? {})) {
    (APP_ATTRIBUTES.has(name) ? app : el).setAttribute(name, value);
  }
  if (overrides.theme) app.setAttribute('theme', overrides.theme);
  if (overrides.notes === 'on') app.setAttribute('notes', 'on');

  const page = document.createElement('dpk-page');
  page.setAttribute('name', content.name);
  page.append(el);
  app.append(page);

  root.append(app);

  try {
    await loadKit(content.entries);

    const missing = ['dpk-app', el.localName].filter((tag) => customElements.get(tag) === undefined);
    if (missing.length > 0) {
      throw new Error(`${missing.join(', ')} not defined — ${content.entries.join(', ')} did not register it`);
    }
    await app.api.ready;

    const provider = content.kind === 'board' ? content.name : null;
    if (fixture.draft && fixture.draft.length > 0) applyDraft(app, content, provider, fixture.draft);

    for (const [target, body] of fixture.comments ?? []) {
      const outcome = app.api.comment(commentTarget(content, provider, target), body);
      if (!outcome.ok) {
        console.error('chaos: comment dispatch failed', outcome.issues);
        document.documentElement.dataset.chaosError = JSON.stringify(outcome.issues);
      }
    }

    await fixture.prepare?.(el);
    await app.updateComplete;

    if (kitDataErrors.length > 0) {
      document.documentElement.dataset.chaosError = kitDataErrors.join('; ');
      return;
    }

    // Reached the end of the flow: the page is as rendered as this fixture gets, even if a
    // draft/comment above was rejected (that only sets chaosError; it does not block capture).
    document.documentElement.dataset.chaosReady = 'true';
  } catch (error) {
    console.error('chaos: failed to render fixture', error);
    document.documentElement.dataset.chaosError = String(error instanceof Error ? error.message : error);
  }
};

const main = async () => {
  const params = new URLSearchParams(location.search);
  const contentName = params.get('content');
  const fixtureName = params.get('fixture');
  const overrides = {
    theme: params.get('theme'),
    lang: params.get('lang'),
    notes: params.get('notes'),
  };

  if (contentName === null) {
    await renderIndex();
    return;
  }

  const content = CONTENTS.find((entry) => entry.name === contentName);
  if (content === undefined) {
    renderError(`unknown content "${contentName}"`);
    return;
  }

  const fixtures = await loadFixtures(content.name);
  if (fixtures === null) {
    renderError(`no fixtures registered for content "${contentName}" (lp/chaos/fixtures/${contentName}.js)`);
    return;
  }

  if (fixtureName === null) {
    renderFixtureList(content, fixtures);
    return;
  }

  const fixture = fixtures[fixtureName];
  if (fixture === undefined) {
    renderError(`unknown fixture "${fixtureName}" for content "${contentName}"`);
    return;
  }

  await renderFixture(content, fixtureName, fixture, overrides);
};

void main();
