# Testing and QA Guideline

Verify acceptance criteria with the lightest reproducible method that exercises the relevant boundary. Static checks establish code consistency; QA establishes behavior.

## Verification layers

Use the lowest layer that can provide credible evidence:

1. **Pure unit tests** cover domain transitions, presentation derivation, navigation, and other behavior without effects.
2. **Custom Element integration tests** cover rendering, events, dispatch, rerendering, and persistence at the component boundary.
3. **Build checks** (`vite.config.ts`, run by every build) cover the package boundary: `exports` in `package.json` matches the entries, and every bundled license is on the allowlist. `pnpm pack --dry-run` shows what npm would ship.
4. **Real-browser QA** covers behavior that simulated DOM environments cannot represent reliably, including drag gestures, popovers, slot routing, cross-origin module loading, and browser-specific APIs.
5. **Human QA** is reserved for visual judgment and product decisions that cannot be made reproducibly by an agent.

Do not move a check to a heavier layer merely because that layer is available. Conversely, do not use a unit test as evidence for integration behavior it never exercises.

Some behavior is a matter of degree rather than pass/fail — a generated layout can be valid yet still hard to read. For that, score it with a pure metric over the actual drawn geometry and ratchet the score down over time, instead of eyeballing screenshots. `src/lib/layout/metrics.ts`'s `scoreLayout` and the layout bench (`dev/layout-bench.ts`, `pnpm bench:layout`) are the current example: crossings, edges cutting through a node or frame they do not join, total edge length/bends, overlaps, collinear overlap (two edges, or an edge and a frame border, running along the same line), aspect-ratio deviation and wasted area, combined into one weighted total per fixture. The corpus is the ER diagram's sample schemas plus fixtures for the boards that route their own edges — BPMN, state diagram and architecture map — each run through its own board's parse, place and route pipeline. The scored figure is not the one the reader sees: the bench places the state diagram and the architecture map with `fixedLayout` at `padding: 0` where the element keeps 72px of figure padding, takes the state diagram's fixed placement even when the reader's automatic one is different, and routes the architecture map without its label-driven relane. A score therefore compares fixtures with each other rather than predicting what a page draws. `dev/layout-bench.test.ts` ratchets every fixture against `dev/layout-bench/baseline.ts` and runs inside `pnpm test`, the CI check, so a layout regression fails without a browser.

## Real-browser QA

Follow the shared `browser-ops` skill for browser lifecycle, profiles, and authentication. Start development servers through `pueue`, and use the repository's browser smoke script for the repeatable baseline. Add direct browser interaction only for behavior outside that script's coverage.

To look at how a view, board or component actually renders an arbitrary data pattern — the analog of swapping a backend response — rather than asserting pass/fail, use the chaos harness (`lp/chaos/`, driven headlessly by `dev/qa/chaos-capture.ts`). It is not a regression test; see its own header comment for usage.

Draft sharing (`docs/sync.md`) needs several readers at once, which the smoke script does not cover. `pnpm demo:sync` (`dev/sync-demo/`, usage in its `server.ts`) serves the samples behind a local server that follows the protocol's server rules, with a per-tab offline switch, polling or a live channel, and a viewer of the server's log. Open it as two readers, from two browsers or from `localhost` and `127.0.0.1`, to check that changes reach the other reader, survive going offline and a reload, and carry their author. Its `hub.ts` is also the reference for what a server must do; keep it in step with `docs/sync.md`.

Exercise the built bundle from the sample's separate origin. This preserves the deployment boundary and catches failures hidden by importing source modules directly. For a typical change, verify the affected scenarios among:

- the sample renders without an error banner or console error;
- the module loads across origins;
- the review accepts a comment;
- an authored action changes the visible state;
- draft state survives a reload;
- navigation is canonicalized;
- a navigation link does what it says: the smoke script presses the first `role="tab"` link of every sample that is not the current one and fails unless it becomes the current one, so a link that moves nothing — what `hash="off"` did while rendering as usual — cannot pass as a rendered page. A sample with no such link is skipped.

When adopting an API with limited browser availability, verify both the supported path and the fallback or feature-detection path in the relevant engines.

`main` publishes the samples to GitHub Pages (`.github/workflows/pages.yml`), where they load the latest npm release instead of a local build (`lp/kit.js`); the smoke script accepts that site too: `pnpm qa:browser https://d-kimuson.github.io/dev-process-kit`. Under `pnpm dev`, `?dpk-version=<version>` on a sample loads a published version the same way.

Use HTTP-level checks for CORS headers and missing assets. These are protocol contracts and are more directly observed without a browser UI.

## Evidence

Do not commit session records to the repository. Report real-browser results in the ticket or pull request: the tested build or URL, scenarios, results, failures and reruns, and any remaining human judgment. Attach screenshots only when they add evidence that commands and assertions cannot capture. A check worth repeating belongs in an executable script such as `dev/qa/browser-smoke.ts`, not in prose.

In a ticket or pull request, map evidence to the acceptance criteria. Report unresolved failures rather than replacing them with a general statement that the checks passed.
