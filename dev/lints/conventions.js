/**
 * oxlint JS plugin — dev-process-kit project conventions.
 *
 * Rules:
 *   - core-content-boundaries: `src/core/**` must not import a view, a board, a component, the app or the page
 *   - lib-boundaries:           `src/lib/**` must not import core / components / views / boards / app / page
 *   - tier-boundaries:          components, boards and views import only the tiers below them
 *                              (lib <- core <- components <- boards <- views <- app / page)
 *   - content-isolation:       a view or board must not import another of its kind
 *   - pure-layer-boundaries:    a component, board or view file is pure (no DOM / Lit / other views or boards)
 *                              unless its place names a DOM role: element, view, styles, index, render/,
 *                              components/, controller, dom/, testing
 *   - entrypoint-imports:       internal modules must not import the public entrypoint
 *                              (`src/index.ts`, `src/entries/*`)
 *   - colocated-tests:          test files must sit next to their source, not in `__tests__/`
 *   - element-naming:           custom element tags are `dpk-view-<name>` or `dpk-board-<name>`, plus `dpk-internal-<name>-*`
 *                              (in src/views), `dpk-<name>` / `dpk-internal-<name>-*` (in src/components) or
 *                              `dpk-internal-layout-<name>` (in src/core/layouts), `dpk-app` / `dpk-page` / `dpk-plain` (in src/app, src/page,
 *                              src/plain), and the registered class is the tag in PascalCase; a component cannot take a name
 *                              the framework owns (`app`, `page`, or a `view-` / `board-` / `internal-` prefix)
 *   - localized-text:           Japanese text in `src/**` lives only in `messages.ts` dictionaries
 *   - no-side-stripe:           styles in `src/**` draw no colored stripe along one edge of a box
 *   - template-dispatch:        a view template (`src/views/<name>/render/**`, `view.ts`) must not
 *                              call `dispatch`: the templates draw the view model and emit intents
 *   - event-name-constants:     a `dpk-*` event name is written only in `src/core/events.ts`
 *
 * The architecture this encodes is the one `dev-docs/guidelines/architecture.md`
 * describes: `lib` holds dependency-free helpers, `core` owns the pipeline and
 * must stay content-agnostic, `components`, `views` and `boards` are the shipped
 * elements, and the public entrypoint composes them without being re-imported
 * from inside.
 *
 * oxlint's plugin API exposes per-node visitors (no `sourceCode.getDescendants`),
 * so every rule reports from the import-shaped visitors below.
 */

const normalize = (path) => path.replaceAll('\\', '/');

/** Classifies a file path into the layer that owns it. */
const classify = (path) => {
  const normalized = normalize(path);
  // `../../core` (a directory index) resolves without the `/index` suffix, so
  // strip it before matching; otherwise the boundary rules can be bypassed by
  // importing a layer's barrel instead of a concrete module.
  const target = normalized.replace(/\/index(\.ts)?$/, '');
  // `src/index.ts`, and `..` from `src/core` (which resolves to `src`), are both
  // the public entrypoint.
  if (target.endsWith('/src')) return { kind: 'entrypoint' };
  // The view and board barrels are composition roots: they register every
  // content, so they are the one place allowed to import them all.
  if (normalized.endsWith('/src/views/index.ts') || normalized.endsWith('/src/boards/index.ts')) {
    return { kind: 'entrypoint' };
  }
  // `src/entries/*` are the shipped entrypoints (`components.js`, `boards.js`,
  // `views/<name>.js`): they register elements and export the public API, so
  // nothing inside the framework may import one back either.
  if (/\/src\/entries\/[^/]+$/.test(target)) return { kind: 'entrypoint' };
  if (/\/src\/core(\/|$)/.test(target)) return { kind: 'core' };
  if (/\/src\/components(\/|$)/.test(target)) return { kind: 'components' };
  if (/\/src\/lib(\/|$)/.test(target)) return { kind: 'lib' };
  if (/\/src\/app(\/|$)/.test(target)) return { kind: 'app' };
  if (/\/src\/page(\/|$)/.test(target)) return { kind: 'page' };
  const view = target.match(/\/src\/views\/([^/]+)(?:\/|$)/);
  if (view) return { kind: 'view', name: view[1] };
  const board = target.match(/\/src\/boards\/([^/]+)(?:\/|$)/);
  if (board) return { kind: 'board', name: board[1] };
  if (/\/src\/views(\/|$)/.test(target)) return { kind: 'view', name: 'index' };
  if (/\/src\/boards(\/|$)/.test(target)) return { kind: 'board', name: 'index' };
  return { kind: 'other' };
};

/**
 * Resolves an import specifier to a comparable path. Relative specifiers are
 * resolved against the importing file's directory; bare package names are
 * returned unchanged so package imports never match `src/...` patterns.
 */
const resolveImportPath = (specifier, fromFile) => {
  if (!specifier.startsWith('.')) return specifier;
  const stack = normalize(fromFile).split('/').slice(0, -1);
  for (const part of specifier.split('/')) {
    if (part === '.' || part === '') continue;
    if (part === '..') stack.pop();
    else stack.push(part);
  }
  return stack.join('/');
};

/** Collects `{ node, specifier, resolved }` for every import edge in a file. */
const collectImports = (programNode, filename) => {
  const edges = [];
  const push = (node) => {
    if (typeof node.source?.value !== 'string') return;
    edges.push({
      node,
      specifier: node.source.value,
      resolved: resolveImportPath(node.source.value, filename),
    });
  };
  for (const statement of programNode.body) {
    if (
      statement.type === 'ImportDeclaration' ||
      statement.type === 'ExportNamedDeclaration' ||
      statement.type === 'ExportAllDeclaration'
    ) {
      push(statement);
    }
  }
  return edges;
};

/**
 * Runs `check(edge)` over every import edge, reporting once per program.
 *
 * Building the edge list in `Program` keeps the rules simple; `Program` is
 * entered before its children, so all imports are already present.
 */
const onImports = (context, check) => ({
  Program(node) {
    const filename = context.filename ?? context.getFilename();
    for (const edge of collectImports(node, filename)) check(edge, filename);
  },
});

/** Dynamic `import()` is a separate visitor because it is an expression. */
const onDynamicImport = (context, check) => ({
  ImportExpression(node) {
    if (typeof node.source?.value !== 'string') return;
    const filename = context.filename ?? context.getFilename();
    check(
      {
        node,
        specifier: node.source.value,
        resolved: resolveImportPath(node.source.value, filename),
      },
      filename,
    );
  },
});

const coreContentBoundaries = {
  create(context) {
    const filename = context.filename ?? context.getFilename();
    if (classify(filename).kind !== 'core') return {};
    const check = (edge) => {
      const target = classify(edge.resolved);
      if (!['view', 'board', 'components', 'app', 'page'].includes(target.kind)) return;
      context.report({
        node: edge.node,
        message:
          'Core must not import a view, a board or a component, nor the app or the page: the core is content-agnostic, and the tiers above it depend on the core, never the reverse.',
      });
    };
    return { ...onImports(context, check), ...onDynamicImport(context, check) };
  },
};

/**
 * `src/lib` holds small, reusable helpers (DOM interaction, formatting). It is
 * the lowest layer, so it must not know about dev-process-kit at all.
 */
const libBoundaries = {
  create(context) {
    const filename = context.filename ?? context.getFilename();
    if (classify(filename).kind !== 'lib') return {};
    const check = (edge) => {
      const target = classify(edge.resolved);
      if (['core', 'components', 'view', 'board', 'app', 'page'].includes(target.kind)) {
        context.report({
          node: edge.node,
          message: `lib must stay dependency-free: it must not import '${target.kind}'. Move the shared behaviour into lib instead.`,
        });
      }
    };
    return { ...onImports(context, check), ...onDynamicImport(context, check) };
  },
};

/**
 * The tiers above core, in the order of the layer diagram: each lists the
 * tiers above it, which it must not import. Core and lib have their own rules
 * above; the barrels and entries are composition roots and import every tier.
 */
const TIER_FORBIDDEN_IMPORTS = {
  components: ['board', 'view', 'app', 'page'],
  board: ['view', 'app', 'page'],
  view: ['app', 'page'],
};

const TIER_LABEL = { components: 'a component', board: 'a board', view: 'a view', app: 'the app', page: 'the page' };

const tierBoundaries = {
  create(context) {
    const filename = context.filename ?? context.getFilename();
    const self = classify(filename);
    const forbidden = TIER_FORBIDDEN_IMPORTS[self.kind];
    if (!forbidden) return {};
    const check = (edge) => {
      const target = classify(edge.resolved);
      if (!forbidden.includes(target.kind)) return;
      context.report({
        node: edge.node,
        message: `${TIER_LABEL[self.kind]} must not import ${TIER_LABEL[target.kind]}: lib <- core <- components <- boards <- views <- app / page. Move the shared code into a lower layer.`,
      });
    };
    return { ...onImports(context, check), ...onDynamicImport(context, check) };
  },
};

const contentIsolation = {
  create(context) {
    const filename = context.filename ?? context.getFilename();
    const self = classify(filename);
    if (self.kind !== 'view' && self.kind !== 'board') return {};
    const check = (edge) => {
      const target = classify(edge.resolved);
      if (target.kind !== self.kind || target.name === self.name) return;
      // A board may build on the shared board base; it is not another board.
      if (self.kind === 'board' && target.name === 'base') return;
      context.report({
        node: edge.node,
        message: `${self.kind === 'view' ? 'View' : 'Board'} '${self.name}' must not import ${self.kind} '${target.name}'. Share the behaviour through src/core or src/boards/base instead.`,
      });
    };
    return { ...onImports(context, check), ...onDynamicImport(context, check) };
  },
};

/**
 * A file of core, a component, a board or a view is pure unless its place says
 * it adapts the DOM: no DOM, no Lit, no content knowledge. A new file is pure
 * by default, so its role has to be named for it to reach the DOM.
 */
const CONTENT_FILE = /\/src\/(?:core\/|(?:components|boards|views)\/[^/]+\/)/;
/** The places that may reach the DOM, by role. Shared with the import check, so a path may lack `.ts`. */
const DOM_ADAPTER_FILE = new RegExp(
  [
    // the custom element, its view and its styles, and the barrel that defines it
    String.raw`/(?:element|view|styles|index)(?:\.ts)?$`,
    String.raw`-styles(?:\.ts)?$`,
    // Lit templates
    String.raw`/render(?:/|\.ts$|$)`,
    // the internal elements a board or a view renders
    String.raw`/src/(?:boards|views)/[^/]+/components/`,
    // Lit reactive controllers
    String.raw`(?:/|-)controller(?:\.ts)?$`,
    // code that calls a DOM API, as `lib/dom/` does
    String.raw`/dom/`,
    // test fixtures that build DOM
    String.raw`(?:/|\.)testing(?:/|\.ts$|$)`,
    // the page chrome core draws around every content: its badges, panels and menus
    String.raw`/src/core/shell/`,
  ].join('|'),
);
const isPureFile = (filename) =>
  CONTENT_FILE.test(filename) && !/\.(?:test|d)\.ts$/.test(filename) && !DOM_ADAPTER_FILE.test(filename);

const FORBIDDEN_PURE_IMPORTS = [
  { pattern: /^lit(?:$|\/)/, message: 'pure modules must not import Lit' },
  { pattern: /^(?:dompurify|@floating-ui\/dom)$/, message: 'pure modules must not import DOM libraries' },
  { pattern: /^marked$/, message: 'pure modules must not import rendering libraries' },
];

const PURE_FORBIDDEN_GLOBALS = [
  'document',
  'window',
  'navigator',
  'localStorage',
  'sessionStorage',
  'history',
  'location',
  'MutationObserver',
  'ResizeObserver',
  'IntersectionObserver',
  'requestAnimationFrame',
];

/** Generic AST walk; oxlint's plugin API has no descendant helper. */
const walk = (node, visit) => {
  if (!node || typeof node.type !== 'string') return;
  visit(node);
  for (const [key, value] of Object.entries(node)) {
    if (key === 'parent') continue;
    if (Array.isArray(value)) {
      for (const item of value) walk(item, visit);
    } else if (value && typeof value.type === 'string') {
      walk(value, visit);
    }
  }
};

/** Names bound by a binding pattern: `a`, `{ a }`, `[a]`, `a = 1`, `...a`. */
const collectPatternNames = (pattern, names) => {
  if (!pattern || typeof pattern.type !== 'string') return;
  switch (pattern.type) {
    case 'Identifier':
      names.add(pattern.name);
      return;
    case 'ObjectPattern':
      for (const property of pattern.properties ?? []) {
        if (property.type === 'RestElement') collectPatternNames(property.argument, names);
        else collectPatternNames(property.value, names);
      }
      return;
    case 'ArrayPattern':
      for (const element of pattern.elements ?? []) collectPatternNames(element, names);
      return;
    case 'AssignmentPattern':
      collectPatternNames(pattern.left, names);
      return;
    case 'RestElement':
      collectPatternNames(pattern.argument, names);
      return;
    default:
      return;
  }
};

/**
 * Every value name bound anywhere in the file.
 *
 * A name in this set shadows the global, so a local `const location = …` is not
 * a DOM read. Whole-file granularity is deliberately conservative: it can only
 * miss a violation that shadows a global in one scope and reads the real global
 * in another, which does not happen in practice.
 */
const collectDeclaredNames = (programNode) => {
  const names = new Set();
  walk(programNode, (node) => {
    if (node.type === 'VariableDeclarator') collectPatternNames(node.id, names);
    if (node.type === 'CatchClause') collectPatternNames(node.param, names);
    if (
      node.type === 'FunctionDeclaration' ||
      node.type === 'FunctionExpression' ||
      node.type === 'ArrowFunctionExpression'
    ) {
      if (node.id) names.add(node.id.name);
      for (const param of node.params ?? []) collectPatternNames(param, names);
    }
    if ((node.type === 'ClassDeclaration' || node.type === 'ClassExpression') && node.id) {
      names.add(node.id.name);
    }
    if (node.type === 'ImportDefaultSpecifier' || node.type === 'ImportNamespaceSpecifier') {
      names.add(node.local.name);
    }
    if (node.type === 'ImportSpecifier') names.add(node.local.name);
  });
  return names;
};

const pureLayerBoundaries = {
  create(context) {
    const filename = normalize(context.filename ?? context.getFilename());
    if (!isPureFile(filename)) return {};
    const self = classify(filename);
    let declared = new Set();

    const checkImport = (edge) => {
      const forbidden = FORBIDDEN_PURE_IMPORTS.find((entry) => entry.pattern.test(edge.specifier));
      if (forbidden) {
        context.report({ node: edge.node, message: forbidden.message });
        return;
      }
      const typeOnly = edge.node.importKind === 'type' || edge.node.exportKind === 'type';
      if (!typeOnly && DOM_ADAPTER_FILE.test(edge.resolved)) {
        context.report({ node: edge.node, message: 'pure modules must not import a DOM adapter or view' });
        return;
      }
      const target = classify(edge.resolved);
      if ((target.kind === 'view' || target.kind === 'board') && target.name !== self.name) {
        // The shared board base is the one pure foundation a board
        // may read; it is not another content element.
        if (self.kind === 'board' && target.name === 'base') return;
        context.report({ node: edge.node, message: 'pure modules must not depend on another view or board' });
      }
    };

    return {
      ...onDynamicImport(context, checkImport),
      Program(node) {
        declared = collectDeclaredNames(node);
        for (const edge of collectImports(node, filename)) checkImport(edge, filename);
      },
      Identifier(node) {
        if (!PURE_FORBIDDEN_GLOBALS.includes(node.name)) return;
        if (declared.has(node.name)) return;
        const parent = node.parent;
        if (parent?.type === 'MemberExpression' && parent.property === node && !parent.computed) {
          // `obj.document` is a field read. `globalThis.document` (and the same
          // through window/self) is the global itself; when the object is also a
          // forbidden global (`window.location`) that read is reported instead,
          // so one chain never produces two findings.
          const object = parent.object;
          const viaGlobalObject =
            object?.type === 'Identifier' && ['globalThis', 'window', 'self', 'global'].includes(object.name);
          if (!viaGlobalObject) return;
          if (object.type === 'Identifier' && PURE_FORBIDDEN_GLOBALS.includes(object.name)) return;
        }
        // `{ document: x }` and `{ document }` keys, and a type's `history:` field, are not global reads.
        if (parent?.type === 'Property' && parent.key === node && !parent.computed) return;
        if (parent?.type === 'TSPropertySignature' && parent.key === node && !parent.computed) return;
        context.report({
          node,
          message: `pure modules must not read the '${node.name}' global; keep DOM access in the element layer`,
        });
      },
    };
  },
};

const entrypointImports = {
  create(context) {
    const filename = normalize(context.filename ?? context.getFilename());
    if (!/\/src\//.test(filename)) return {};
    // A composition root composes the entries; nothing else may import one back.
    if (classify(filename).kind === 'entrypoint') return {};
    const check = (edge) => {
      if (classify(edge.resolved).kind !== 'entrypoint') return;
      context.report({
        node: edge.node,
        message:
          'Internal modules must not import the public entrypoint (src/index.ts, src/entries/*); import the concrete module instead.',
      });
    };
    return { ...onImports(context, check), ...onDynamicImport(context, check) };
  },
};

const RE_TEST_DIR = /(?:^|[/\\])__tests?__(?:[/\\]|$)/;

const colocatedTests = {
  create(context) {
    const filename = context.filename ?? context.getFilename();
    if (!RE_TEST_DIR.test(filename)) return {};

    return {
      Program(node) {
        context.report({
          node,
          message: 'Test files must be colocated with their source files, not placed in __tests__/ directories.',
        });
      },
    };
  },
};

const pascalCase = (tag) =>
  tag
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');

const isDefineCall = (node) => {
  const callee = node.callee;
  if (callee?.type !== 'MemberExpression' || callee.computed) return false;
  if (callee.property?.name !== 'define') return false;
  const object = callee.object;
  if (object?.type === 'Identifier') return object.name === 'customElements';
  return object?.type === 'MemberExpression' && !object.computed && object.property?.name === 'customElements';
};

/**
 * The names `dpk-` hands to the framework rather than to a content module: the app and page hosts,
 * and the three tier markers. A component's directory name is the part after `dpk-`, so a component
 * in `src/components/page/` would register the page host and take the element another tier owns.
 */
const RESERVED_COMPONENT_NAME = /^(?:app|page)$|^(?:view|board|internal)-/;

/**
 * Where a file may register elements, and the tags it may use: a view
 * registers `dpk-view-<name>` plus sub-elements `dpk-internal-<name>-*`, a
 * board registers `dpk-board-<name>` plus the same `dpk-internal-<name>-*`
 * sub-elements, and a component registers `dpk-<directory>` plus its own
 * `dpk-internal-<directory>-*` (a nested Custom Element still adds a shadow
 * boundary, so a piece composed by one of them follows that tier's naming
 * rather than inventing its own).
 */
const allowedTags = (filename) => {
  const view = filename.match(/\/src\/views\/([^/]+)\//);
  if (view) {
    const name = view[1];
    return {
      matches: (tag) => tag === `dpk-view-${name}` || tag.startsWith(`dpk-internal-${name}-`),
      expected: `\`dpk-view-${name}\` or \`dpk-internal-${name}-*\``,
    };
  }
  const board = filename.match(/\/src\/boards\/([^/]+)\//);
  if (board) {
    const name = board[1];
    return {
      matches: (tag) => tag === `dpk-board-${name}` || tag.startsWith(`dpk-internal-${name}-`),
      expected: `\`dpk-board-${name}\` or \`dpk-internal-${name}-*\``,
    };
  }
  // The app, page and plain-document hosts are the roles named without a tier prefix.
  if (/\/src\/app\//.test(filename)) {
    return { matches: (tag) => tag === 'dpk-app', expected: '`dpk-app`' };
  }
  if (/\/src\/page\//.test(filename)) {
    return { matches: (tag) => tag === 'dpk-page', expected: '`dpk-page`' };
  }
  if (/\/src\/plain\//.test(filename)) {
    return { matches: (tag) => tag === 'dpk-plain', expected: '`dpk-plain`' };
  }
  // The layouts divide the whole screen for the shell; they are internal to it, not a public element.
  const layout = filename.match(/\/src\/core\/layouts\/([^/]+)\//);
  if (layout) {
    const name = layout[1];
    return { matches: (tag) => tag === `dpk-internal-layout-${name}`, expected: `\`dpk-internal-layout-${name}\`` };
  }
  const component = filename.match(/\/src\/components\/([^/]+)\//);
  if (component) {
    const name = component[1];
    return {
      matches: (tag) => tag === `dpk-${name}` || tag.startsWith(`dpk-internal-${name}-`),
      expected: `\`dpk-${name}\` or \`dpk-internal-${name}-*\``,
      reserved: RESERVED_COMPONENT_NAME.test(name),
    };
  }
  return null;
};

const elementNaming = {
  create(context) {
    const filename = normalize(context.filename ?? context.getFilename());
    if (!/\/src\//.test(filename) || /\.test\.[cm]?[jt]sx?$/.test(filename)) return {};
    const allowed = allowedTags(filename);
    return {
      CallExpression(node) {
        if (!isDefineCall(node)) return;
        if (!allowed) {
          context.report({
            node,
            message:
              'Custom elements are registered only in src/views/**, src/boards/**, src/components/**, src/core/layouts/**, src/app/** and src/page/**.',
          });
          return;
        }
        const [tagNode, classNode] = node.arguments;
        if (tagNode?.type !== 'Literal' || typeof tagNode.value !== 'string') {
          context.report({
            node,
            message: 'Pass the custom element tag as a string literal so its name can be checked.',
          });
          return;
        }
        const tag = tagNode.value;
        if (allowed.reserved === true) {
          context.report({
            node: tagNode,
            message:
              'The name after `dpk-` is reserved: a component cannot register `dpk-app`, `dpk-page`, or a name starting with `view-`, `board-` or `internal-`. The app, the page, the contents and the shell own those names.',
          });
          return;
        }
        if (!allowed.matches(tag)) {
          context.report({ node: tagNode, message: `Tag \`${tag}\` must be ${allowed.expected} here.` });
          return;
        }
        const className = pascalCase(tag);
        if (classNode?.type === 'Identifier' && classNode.name !== className) {
          context.report({
            node: classNode,
            message: `The class registered as \`${tag}\` must be named \`${className}\`.`,
          });
        }
      },
    };
  },
};

/**
 * Hiragana, katakana, CJK ideographs, CJK symbols and punctuation, and the
 * full-width forms. Symbols such as `·`, `→`, `✓` are outside these ranges and
 * stay usable inline.
 */
const RE_JAPANESE = /[\u3000-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]/;

/**
 * The kit's own text follows the page's `lang` (see the UI localization ADR),
 * so Japanese UI text belongs in a module's `messages.ts`. Tests keep their
 * Japanese fixture data; comments are not literals and are never checked.
 */
const localizedText = {
  create(context) {
    const filename = normalize(context.filename ?? context.getFilename());
    if (!/\/src\//.test(filename) || /\.test\.[cm]?[jt]sx?$/.test(filename)) return {};
    if (filename.endsWith('/messages.ts')) return {};
    const report = (node) =>
      context.report({
        node,
        message: "Japanese text belongs in the module's messages.ts dictionary, so it follows the page's `lang`.",
      });
    return {
      Literal(node) {
        if (typeof node.value === 'string' && RE_JAPANESE.test(node.value)) report(node);
      },
      TemplateElement(node) {
        if (RE_JAPANESE.test(node.value?.cooked ?? node.value?.raw ?? '')) report(node);
      },
    };
  },
};

/** A box's four edges, physical and logical: the sides a stripe can run along. */
const EDGES = 'top|right|bottom|left|inline-start|inline-end|block-start|block-end';
/** A border thicker than a 1px divider along one edge: `border-top: 3px …`. */
const RE_EDGE_BORDER = new RegExp(`border-(?:${EDGES})\\s*:\\s*(?:[2-9]|\\d{2,})px`);
/** A rule that restyles one edge only: `border-top-color: …`, `border-left-width: 3px`. */
const RE_EDGE_RESTYLE = new RegExp(`border-(?:${EDGES})-(?:width|color)\\s*:`);
/** The box's own ring on every side; beside it, one edge is thicker or heavier rather than colored. */
const RE_RING = /(?:^|[\s;])border\s*:/;
/** An inset shadow that paints only one side: `inset 2px 0 0 …`, `inset -2px 0 0 …`. */
const RE_SIDE_SHADOW = /inset\s+-?(?:[2-9]|\d{2,})px\s+0(?:px)?\s+0(?:px)?\b/;
/** One `selector { body }` rule; nested blocks are matched innermost first. */
const RE_RULE = /([^{}]*)\{([^{}]*)\}/g;

/** A pseudo-element laid along one edge, from one end of it to the other, a few pixels thick. */
const isEdgeBar = (selector, body) => {
  if (!/::?(?:before|after)/.test(selector)) return false;
  const flush = (name) => new RegExp(`(?:^|[\\s;])${name}\\s*:\\s*0(?:px)?\\s*;`).test(body);
  const set = (name) => new RegExp(`(?:^|[\\s;])${name}\\s*:`).test(body);
  const thin = (name) => new RegExp(`(?:^|[\\s;])${name}\\s*:\\s*[1-5]px\\s*;`).test(body);
  // Down a side: flush with it, stretched from top to bottom.
  if ((flush('left') || flush('right')) && set('top') && set('bottom') && thin('width')) return true;
  // Across the box: flush with the top or the bottom, stretched from end to end.
  return (flush('top') || flush('bottom')) && set('left') && set('right') && thin('height');
};

/**
 * A colored stripe along one edge of a card is the stock look of generated UI,
 * and it says nothing a tint, a ring, or a chip in the head would not say
 * better. Any edge counts: a bar across the top or the bottom of a card says
 * exactly what one down its left side says, so the rule keeps its name but
 * reads every side. A box's ring — `border: 1px …` on every side, one of them
 * thicker — is a bevel rather than a stripe, and a 1px `border-left` stays
 * usable as a divider between columns.
 */
/** Whether a stylesheet draws a colored stripe along one edge of a box. */
const hasSideStripe = (css) => {
  if (RE_SIDE_SHADOW.test(css)) return true;
  for (const [, selector, body] of css.matchAll(RE_RULE)) {
    if (isEdgeBar(selector, body)) return true;
    // One edge thicker or colored, without the ring that would make it a bevel.
    if (RE_EDGE_BORDER.test(body)) return true;
    if (RE_EDGE_RESTYLE.test(body) && !RE_RING.test(body)) return true;
  }
  return false;
};

const noSideStripe = {
  create(context) {
    const filename = normalize(context.filename ?? context.getFilename());
    if (!/\/src\//.test(filename) || /\.test\.[cm]?[jt]sx?$/.test(filename)) return {};
    const report = (node) =>
      context.report({
        node,
        message: 'Draw no edge stripe: mark the box with a tint, a ring on every side, or a chip in its head instead.',
      });
    return {
      TemplateElement(node) {
        if (hasSideStripe(node.value?.raw ?? '')) report(node);
      },
    };
  },
};

/**
 * A Cancel beside a text field throws the reader's typed text away, while an
 * Escape keeps it for the next time the field opens (`text-recovery.ts`). The
 * kit tells the two apart by `data-dpk-text-discard` on the button, so every
 * Cancel an `html` template draws beside a text field carries it.
 */
const RE_TEXT_FIELD =
  /<textarea\b|<input\b(?![^>]*\btype=["']?(?:checkbox|radio|range|color|file|hidden|submit|button|reset|image)\b)/;
const RE_BUTTON = /<button\b([^>]*)>([\s\S]*?)<\/button>/g;
const CANCEL_LABEL = '\u0000cancel\u0000';

/** The template's markup, its expressions blanked out except the labels that read as Cancel. */
const markupOf = (quasi) =>
  quasi.quasis
    .map((element, index) => {
      const expression = quasi.expressions[index];
      if (expression === undefined) return element.value.raw;
      const label =
        expression.type === 'MemberExpression' &&
        expression.property.type === 'Identifier' &&
        /cancel/i.test(expression.property.name);
      return element.value.raw + (label ? CANCEL_LABEL : '\u0000');
    })
    .join('');

const discardOnCancel = {
  create(context) {
    const filename = normalize(context.filename ?? context.getFilename());
    if (!/\/src\//.test(filename) || /\.test\.[cm]?[jt]sx?$/.test(filename)) return {};
    return {
      TaggedTemplateExpression(node) {
        if (node.tag.type !== 'Identifier' || node.tag.name !== 'html') return;
        const markup = markupOf(node.quasi);
        if (!RE_TEXT_FIELD.test(markup)) return;
        for (const [, attributes, content] of markup.matchAll(RE_BUTTON)) {
          if (!content.includes(CANCEL_LABEL) || /\bdata-dpk-text-discard\b/.test(attributes)) continue;
          context.report({
            node,
            message:
              'Mark a Cancel beside a text field with data-dpk-text-discard: cancelling throws the typed text away, while Escape keeps it.',
          });
        }
      },
    };
  },
};

/**
 * A view's templates draw its view model and emit its intents; they receive no
 * draft to write to. A `dispatch` call in one builds an action in the template
 * instead of in the intents, the one place allowed to phrase one.
 *
 * Boards are not covered yet: their templates still receive the shell's context
 * and are to be given their own view model separately.
 */
const RE_VIEW_TEMPLATE = /\/src\/views\/[^/]+\/(?:render\/[^/]+\.ts|view\.ts)$/;

const templateDispatch = {
  create(context) {
    const filename = normalize(context.filename ?? context.getFilename());
    if (!RE_VIEW_TEMPLATE.test(filename) || /\.test\.[cm]?[jt]sx?$/.test(filename)) return {};
    return {
      Program(node) {
        walk(node, (child) => {
          if (child.type !== 'CallExpression') return;
          const callee = child.callee;
          if (callee?.type !== 'MemberExpression' || callee.computed) return;
          if (callee.property?.name !== 'dispatch') return;
          context.report({
            node: child,
            message:
              'A view template must not dispatch: it draws the view model and calls an intent, and the intent builds the action.',
          });
        });
      },
    };
  },
};

/**
 * The kit's event names live in one module, `src/core/events.ts`, which also
 * types each event's `detail` (`src/@types/events.d.ts`). A `dpk-*` literal
 * where an event name goes elsewhere is a name that module does not know.
 * Tests keep their literals: they pin the documented names.
 */
const EVENT_NAMES_MODULE = /\/src\/core\/events\.ts$/;
const RE_DPK_NAME = /^dpk-[a-z0-9-]+$/;
const LISTENER_METHODS = new Set(['addEventListener', 'removeEventListener']);
const EVENT_CONSTRUCTORS = new Set(['CustomEvent', 'Event']);

const isTypeRead = (node) => node?.type === 'MemberExpression' && !node.computed && node.property?.name === 'type';

/** Whether a string node sits where an event name goes. */
const isEventNamePosition = (node) => {
  const parent = node.parent;
  if (!parent) return false;
  if (parent.type === 'CallExpression' && parent.arguments[0] === node) {
    const callee = parent.callee;
    return callee?.type === 'MemberExpression' && !callee.computed && LISTENER_METHODS.has(callee.property?.name);
  }
  if (parent.type === 'NewExpression' && parent.arguments[0] === node) {
    return parent.callee?.type === 'Identifier' && EVENT_CONSTRUCTORS.has(parent.callee.name);
  }
  if (parent.type === 'BinaryExpression' && ['===', '!==', '==', '!='].includes(parent.operator)) {
    return isTypeRead(parent.left === node ? parent.right : parent.left);
  }
  if (parent.type === 'VariableDeclarator' && parent.init === node) {
    return parent.id?.type === 'Identifier' && /EVENT/i.test(parent.id.name);
  }
  if (parent.type === 'Property' && parent.value === node && !parent.computed) {
    const key = parent.key?.type === 'Identifier' ? parent.key.name : parent.key?.value;
    return typeof key === 'string' && /event/i.test(key);
  }
  return false;
};

const eventNameConstants = {
  create(context) {
    const filename = normalize(context.filename ?? context.getFilename());
    if (!/\/src\//.test(filename) || /\.test\.[cm]?[jt]sx?$/.test(filename)) return {};
    if (EVENT_NAMES_MODULE.test(filename)) return {};
    const check = (node, value) => {
      if (typeof value !== 'string' || !RE_DPK_NAME.test(value) || !isEventNamePosition(node)) return;
      context.report({
        node,
        message: `Name the event '${value}' with its constant from src/core/events.ts, where every dpk- event name and its detail type live.`,
      });
    };
    return {
      Literal(node) {
        check(node, node.value);
      },
      TemplateLiteral(node) {
        if (node.expressions.length === 0) check(node, node.quasis[0]?.value?.cooked);
      },
    };
  },
};

const plugin = {
  meta: {
    name: 'conventions',
  },
  rules: {
    'core-content-boundaries': coreContentBoundaries,
    'lib-boundaries': libBoundaries,
    'tier-boundaries': tierBoundaries,
    'content-isolation': contentIsolation,
    'pure-layer-boundaries': pureLayerBoundaries,
    'entrypoint-imports': entrypointImports,
    'colocated-tests': colocatedTests,
    'element-naming': elementNaming,
    'localized-text': localizedText,
    'no-side-stripe': noSideStripe,
    'discard-on-cancel': discardOnCancel,
    'template-dispatch': templateDispatch,
    'event-name-constants': eventNameConstants,
  },
};

export default plugin;

export {
  coreContentBoundaries,
  libBoundaries,
  tierBoundaries,
  contentIsolation,
  pureLayerBoundaries,
  entrypointImports,
  colocatedTests,
  elementNaming,
  localizedText,
  noSideStripe,
  discardOnCancel,
  templateDispatch,
  eventNameConstants,
  hasSideStripe,
  classify,
  resolveImportPath,
};
