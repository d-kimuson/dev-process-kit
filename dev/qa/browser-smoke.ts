#!/usr/bin/env node
/**
 * Real-browser smoke check for the repository samples.
 *
 * Usage:
 *   pnpm dev                            # dev asset server + sample server, via portless
 *   node dev/qa/browser-smoke.ts https://lp.dev-process-kit.localhost
 *
 * Drives the repo's `agent-browser` devDependency (headless, shared agent profile
 * per the browser-ops skill) and fails when a sample reports a page error,
 * renders the template error banner, a navigation link it presses does not
 * take effect, or a surface that scrolls sideways cannot bring its last content
 * out from under the floating menu.
 */
import { execFileSync } from 'node:child_process';
import * as v from 'valibot';

// A trailing slash would make sample paths start with `//`, which history
// reads as another origin, so the page never renders.
const base = process.argv[2]?.replace(/\/+$/, '');
if (base === undefined) {
  console.error('usage: node dev/qa/browser-smoke.ts <lp-url>');
  process.exit(2);
}

/** A sample's shape: a `<dpk-page>`-hosted board, an `<dpk-app>` of pages, a `<dpk-plain>` page, or a bare template. */
type Shape = 'page' | 'app' | 'plain' | 'standalone';

/**
 * Sample page → the template it renders, the shape that owns its shell, and
 * whether it must draw the column of pages (`page-nav="sidebar-wide"`).
 *
 * `'app'` is a `<dpk-app>` document of pages (the shell — banner, review rail,
 * header row — lives in the app's shadow root), `'page'` a bare `<dpk-page>`
 * sample (shell in the page's shadow root; none at the moment), `'plain'` a
 * `<dpk-plain>` page whose author writes the whole body (shell in its own
 * shadow root, no pages), and `'standalone'` a template that is still the page
 * root on its own (none at the moment).
 *
 * Every landing sample but the catalog is an `'app'`: the chrome moved up from
 * the page to the document that owns it, so the app is where the banner and the
 * review rail are — and it also has to have rendered the board inside its page.
 *
 * The last entry of a sample is the page row the navigation check presses first,
 * for a sample whose navigation links only exist on a page other than the one it
 * opens with.
 */
const SAMPLES: readonly (readonly [sample: string, template: string, shape: Shape, list?: boolean, open?: string])[] = [
  // The catalog: a `<dpk-plain>`, so it brings the menu and the review but no
  // page switcher.
  ['index', 'plain', 'plain'],
  ['prototype', 'prototype', 'app'],
  ['usm', 'usm', 'app'],
  ['event-storming', 'event-storming', 'app'],
  ['example-mapping', 'example-mapping', 'app'],
  // English UI (`lang="en"`); every other sample is Japanese.
  ['example-mapping-en', 'example-mapping', 'app'],
  ['grill', 'plain', 'app'],
  ['bpmn', 'bpmn', 'app'],
  ['diagrams', 'plain', 'app'],
  ['design-doc', 'plain', 'app'],
  ['architecture', 'plain', 'app'],
  ['ddd-primer', 'plain', 'app'],
  ['formal-spec', 'plain', 'app'],
  ['formal-model-diagram', 'formal-model-diagram', 'app'],
  ['diff', 'plain', 'app'],
  ['code-review', 'plain', 'app'],
  ['slides', 'slides', 'app'],
  ['task-board', 'task-board', 'app'],
  ['delegation-poker', 'delegation-poker', 'app'],
  ['whiteboard', 'whiteboard', 'app'],
  // The three page navs (`?nav=` picks one) over one document of three pages;
  // only `?nav=sidebar-wide` draws the column of rows and its edge. Both open
  // the story map's page, whose tabs are navigation links.
  ['page-nav', 'plain', 'app', false, 'button.dpk-page-tab[data-page="scope"]'],
  ['page-nav?nav=sidebar-wide', 'plain', 'app', true, 'button.dpk-page-tab[data-page="scope"]'],
];
const SESSION = process.env['AGENT_BROWSER_SESSION'] ?? 'browser-ops';
const PROFILE = process.env['AGENT_BROWSER_PROFILE'] ?? `${process.env['HOME']}/.config/agent-browser/profiles/shared`;

const ab = (...args: readonly string[]): string =>
  execFileSync('pnpm', ['exec', 'agent-browser', '--session', SESSION, '--profile', PROFILE, ...args], {
    encoding: 'utf8',
  });

/** A sample's shape: a `<dpk-page>`-hosted board, an `<dpk-app>` of pages, or a bare template. */

/**
 * The probe result is external input: validate it instead of trusting its
 * shape. `pages`/`rendered` count the app's pages and those whose content
 * rendered; they are `0` for a sample that is not an app. `list` says whether
 * the app drew the column of pages.
 */
const probeSchema = v.object({
  banner: v.boolean(),
  rail: v.boolean(),
  pages: v.number(),
  rendered: v.number(),
  list: v.boolean(),
});

type ProbeState = v.InferOutput<typeof probeSchema>;

/**
 * Reads `{ banner, rail, pages, rendered }` out of the shell's shadow root, or
 * `null` when the probe failed. The shell is `<dpk-page>` for a board,
 * `<dpk-app>` for a document of pages, and the template element itself when it
 * is still the page root on its own. The same two things are read in every
 * shape — the error banner, and the review rail the shell mounts — so an app is
 * held to what a page is, plus its pages having rendered.
 */
const probeState = (template: string, shape: Shape): ProbeState | null => {
  const scope =
    shape === 'page'
      ? 'dpk-page'
      : shape === 'app'
        ? 'dpk-app'
        : shape === 'plain'
          ? 'dpk-plain'
          : `dpk-view-${template}`;
  try {
    const raw = ab(
      'eval',
      `(() => {
        const el = document.querySelector('${scope}');
        const shadow = el?.shadowRoot;
        const pages = [...document.querySelectorAll('${scope} > dpk-page')];
        const rendered = pages.filter((page) => page.firstElementChild?.shadowRoot).length;
        return JSON.stringify({
          banner: !!shadow?.querySelector('.dpk-banner'),
          rail: !!shadow?.querySelector('dpk-comment-panel'),
          pages: pages.length,
          rendered,
          list: !!shadow?.querySelector('.dpk-page-nav[data-expanded]'),
        });
      })()`,
    ).trim();
    const decoded: unknown = JSON.parse(raw);
    const parsed = v.safeParse(probeSchema, typeof decoded === 'string' ? JSON.parse(decoded) : decoded);
    return parsed.success ? parsed.output : null;
  } catch {
    return null;
  }
};

/** Blocks the event loop for `ms`, so the probe can be retried without going async. */
const sleep = (ms: number): void => {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
};

/**
 * A board takes an extra render pass to mount inside its `<dpk-page>` shell
 * (the page connects, then the board registers with it) — and an app's pages
 * likewise need a pass each to upgrade and render — so the comment panel can
 * still be missing right after `open` returns. Poll briefly rather than fail on
 * that race.
 */
const probeReady = (template: string, shape: Shape): ProbeState | null => {
  let state = probeState(template, shape);
  const missing = (ready: ProbeState | null): boolean =>
    ready === null || (!ready.banner && !ready.rail) || (shape === 'app' && ready.rendered === 0);
  for (let attempt = 0; attempt < 20 && missing(state); attempt += 1) {
    sleep(150);
    state = probeState(template, shape);
  }
  return state;
};

/** Whether a probe says the sample rendered as its shape promises. */
const healthy = (state: ProbeState | null, shape: Shape): boolean =>
  state !== null &&
  state.banner === false &&
  state.rail === true &&
  // An app holds pages, and at least one of them has to have rendered its board.
  (shape !== 'app' || (state.pages > 0 && state.rendered > 0));

/**
 * The catalog's `dpk-diagram` entries: ids of the figures that show their
 * error list, or that drew fewer lines than they have edge children.
 */
const brokenDiagrams = (): readonly string[] | null => {
  try {
    const raw = ab(
      'eval',
      `(() => JSON.stringify([...document.querySelectorAll('dpk-diagram')]
        .filter((diagram) => {
          const shadow = diagram.shadowRoot;
          const drawn = shadow?.querySelectorAll('.d-edge').length ?? 0;
          const edges = diagram.querySelectorAll('dpk-diagram-edge').length;
          return !shadow || shadow.querySelector('[role=alert]') !== null || drawn !== edges;
        })
        .map((diagram) => diagram.id)))()`,
    ).trim();
    const decoded: unknown = JSON.parse(raw);
    const parsed = v.safeParse(v.array(v.string()), typeof decoded === 'string' ? JSON.parse(decoded) : decoded);
    return parsed.success ? parsed.output : null;
  } catch {
    return null;
  }
};

/**
 * Queries every shadow root, so a probe reads what a sample draws inside its
 * shell and inside its contents.
 */
const DEEP_ALL = `const deepAll = (selector, root = document) => {
  const found = [...root.querySelectorAll(selector)];
  for (const host of root.querySelectorAll('*')) {
    if (host.shadowRoot) found.push(...deepAll(selector, host.shadowRoot));
  }
  return found;
};`;

/** What an `eval` answers with, decoded and validated; `null` when the page did not answer in that shape. */
const evalJson = <T>(script: string, schema: v.GenericSchema<T>): T | null => {
  try {
    const decoded: unknown = JSON.parse(ab('eval', script).trim());
    const parsed = v.safeParse(schema, typeof decoded === 'string' ? JSON.parse(decoded) : decoded);
    return parsed.success ? parsed.output : null;
  } catch {
    return null;
  }
};

/** The click answers which link it pressed (`href`), or that there was none to press. */
const navigationClickSchema = v.union([
  v.object({ skipped: v.literal(true) }),
  v.object({ skipped: v.literal(false), href: v.string() }),
]);

const navigationStateSchema = v.object({ selected: v.boolean() });

/** A page row pressed before the link, and the eval answering that the press was sent. */
const pageOpenSchema = v.object({ opened: v.boolean() });

type NavigationCheck = { readonly state: 'pass' | 'skip' | 'fail'; readonly detail: string };

/** One surface that scrolls sideways, and where its last content ends at the end of that scroll. */
type SurfaceCheck = {
  readonly el: string;
  readonly last: string;
  /** Pixels between the last content's right edge and the menu's left edge: negative when covered. */
  readonly room: number;
};

const clearanceSchema = v.union([
  v.object({ skipped: v.literal(true) }),
  v.object({
    skipped: v.literal(false),
    surfaces: v.array(v.object({ el: v.string(), last: v.string(), room: v.number() })),
  }),
]);

/**
 * The surfaces a sample scrolls sideways, each scrolled to its right end, with
 * the room its last content keeps from the floating menu.
 *
 * A surface is any box the page gives `overflow-x: auto | scroll` that actually
 * overflows, except a canvas viewport (`part="body canvas"`): a canvas is panned
 * and zoomed rather than read to its end, and the panel around it draws its own
 * room. A sample whose menu is docked anywhere but the right edge is skipped,
 * since nothing there is covered in the first place.
 */
const MENU_CLEARANCE = `(() => { ${DEEP_ALL}
  const host = document.querySelector('dpk-app, dpk-plain, dpk-page');
  const clearance = host ? parseFloat(getComputedStyle(host).getPropertyValue('--dpk-floating-menu-clearance')) : 0;
  const menu = deepAll('.dpk-floating-menu')[0];
  if (!(clearance > 0) || menu === undefined) return JSON.stringify({ skipped: true });
  const menuLeft = menu.getBoundingClientRect().left;
  const name = (node) => String(node.className || node.localName).split(' ')[0];
  const lastContent = (surface) => {
    let last = null;
    const walk = (node) => {
      const rect = node === surface ? null : node.getBoundingClientRect();
      if (rect && rect.width > 0 && rect.height > 0) last = node;
      for (const child of node.children) walk(child);
    };
    walk(surface);
    return last;
  };
  const surfaces = deepAll('*')
    .filter((el) => {
      if (!/^(auto|scroll)$/.test(getComputedStyle(el).overflowX)) return false;
      if ((el.getAttribute('part') ?? '').split(/\\s+/).includes('canvas')) return false;
      return el.scrollWidth > el.clientWidth + 2;
    })
    .map((el) => {
      const from = el.scrollLeft;
      el.scrollLeft = el.scrollWidth;
      const last = lastContent(el);
      const room = last === null ? Number.POSITIVE_INFINITY : menuLeft - last.getBoundingClientRect().right;
      const surface = { el: name(el), last: last === null ? '' : name(last), room: Math.round(room) };
      el.scrollLeft = from;
      return surface;
    });
  return JSON.stringify({ skipped: false, surfaces });
})()`;

/**
 * Checks that every surface the sample scrolls sideways can bring its last
 * content clear of the floating menu at the width the samples are read at.
 */
const checkMenuClearance = (): NavigationCheck => {
  const measured = evalJson(MENU_CLEARANCE, clearanceSchema);
  if (measured === null) return { state: 'fail', detail: 'the scroll surfaces could not be read' };
  if (measured.skipped) return { state: 'skip', detail: 'no menu on the right edge' };
  const surfaces: readonly SurfaceCheck[] = measured.surfaces;
  if (surfaces.length === 0) return { state: 'skip', detail: 'no surface scrolls sideways' };
  const covered = surfaces.filter((surface) => surface.room < 8);
  if (covered.length > 0) {
    return {
      state: 'fail',
      detail: covered
        .map((surface) => `${surface.el}: ${surface.last} ends ${surface.room}px from the menu`)
        .join(', '),
    };
  }
  return { state: 'pass', detail: surfaces.map((surface) => `${surface.el} ${surface.room}px`).join(', ') };
};

/**
 * Presses the first navigation link that is not the current one, and checks that
 * it became the current one.
 *
 * Rendering-only smoke passed a sample whose links did nothing under
 * `hash="off"`, so pressing one is what keeps that from coming back. A sample
 * with no such link is skipped rather than failed. `open` is the page row to
 * press first, for a sample whose links live on another page.
 */
const checkNavigation = (open: string | undefined): NavigationCheck => {
  try {
    if (open !== undefined) {
      const opened = evalJson(
        `(() => { ${DEEP_ALL}
          deepAll(${JSON.stringify(open)})[0]?.click();
          return JSON.stringify({ opened: true });
        })()`,
        pageOpenSchema,
      );
      if (opened === null) return { state: 'fail', detail: `could not press ${open}` };
      sleep(300);
    }
    const clicked = evalJson(
      `(() => { ${DEEP_ALL}
        const link = deepAll('a[role="tab"]').find((candidate) =>
          candidate.getAttribute('aria-selected') === 'false' &&
          (candidate.getAttribute('href') ?? '').includes('='));
        if (link === undefined) return JSON.stringify({ skipped: true });
        const href = link.getAttribute('href') ?? '';
        link.click();
        return JSON.stringify({ skipped: false, href });
      })()`,
      navigationClickSchema,
    );
    if (clicked === null) return { state: 'fail', detail: 'the navigation link could not be read' };
    if (clicked.skipped) return { state: 'skip', detail: 'no unselected navigation link' };
    const { href } = clicked;
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const landed = evalJson(
        `(() => { ${DEEP_ALL}
          const target = ${JSON.stringify(href)};
          return JSON.stringify({
            selected: deepAll('a[role="tab"]').some(
              (candidate) =>
                candidate.getAttribute('href') === target && candidate.getAttribute('aria-selected') === 'true',
            ),
          });
        })()`,
        navigationStateSchema,
      );
      if (landed?.selected === true) return { state: 'pass', detail: `followed ${href}` };
      sleep(150);
    }
    return { state: 'fail', detail: `${href} did not become the current one` };
  } catch (error) {
    return { state: 'fail', detail: String(error) };
  }
};

let failed = 0;
for (const [sample, template, shape, list, open] of SAMPLES) {
  let errors = '';
  try {
    // A sample may carry its query, so one page can be checked in more than one state.
    const [file, query] = sample.split('?');
    ab('open', `${base}/${file}.html${query === undefined ? '' : `?${query}`}`);
    // The width the samples are read at, and wide enough that a laptop's surfaces fit the menu far less.
    ab('set', 'viewport', '1280', '800');
    errors = ab('errors').trim();
  } catch (error) {
    errors = String(error);
  }
  const state = probeReady(template, shape);
  const ok = state !== null && errors === '' && healthy(state, shape) && (list !== true || state.list);
  if (!ok) failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${sample}: errors=${JSON.stringify(errors)} state=${JSON.stringify(state)}`);
  // Before the navigation check, which leaves the page on another tab.
  const clearance = checkMenuClearance();
  const clear = clearance.state !== 'fail';
  if (!clear) failed += 1;
  console.log(`${clear ? 'PASS' : 'FAIL'} ${sample} menu clearance (${clearance.state}): ${clearance.detail}`);
  const navigation = checkNavigation(open);
  const navigated = navigation.state !== 'fail';
  if (!navigated) failed += 1;
  console.log(`${navigated ? 'PASS' : 'FAIL'} ${sample} navigation (${navigation.state}): ${navigation.detail}`);
  if (sample === 'index') {
    const broken = brokenDiagrams();
    const drawn = broken !== null && broken.length === 0;
    if (!drawn) failed += 1;
    console.log(`${drawn ? 'PASS' : 'FAIL'} index diagrams: broken=${JSON.stringify(broken)}`);
  }
}

try {
  ab('close');
} catch {
  /* the session may already be gone; nothing to clean up */
}

if (failed > 0) {
  console.error(`✗ ${failed} sample(s) failed`);
  process.exit(1);
}
console.log('✔ all samples rendered without page errors');
