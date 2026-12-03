# Component: code (`<dpk-code>`)

A syntax-highlighted code block with a filename bar and a copy button. Load `components.js`, `boards.js`, or `index.js` for it.

```html
<dpk-code filename="total.ts" language="ts">
  <script type="text/plain">
    export const total = (xs: number[]): number => xs.reduce((a, b) => a + b, 0);
  </script>
</dpk-code>
```

## Input and indentation

Put the source inside a `<script type="text/plain">` child so HTML tags and `<` do not need escaping (the element observes mutations to it). Without a `script[type="text/plain"]` child the element reads its own text. If the source (the script, or else the text) is empty or whitespace-only, it falls back to the `code` property/attribute.

Before rendering and copying, the block removes all leading and trailing blank lines and the smallest indentation (spaces or tabs) shared by all non-empty lines. You can indent `<script type="text/plain">` to match the surrounding HTML without adding extra leading spaces to the rendered code.

## Attributes and properties

| Name       | Kind       | Meaning                                                                         |
| ---------- | ---------- | ------------------------------------------------------------------------------- |
| `filename` | attr/prop  | Label shown in the header bar (defaults to `code` / `コード`).                  |
| `language` | attr/prop  | Grammar name for highlighting (case-insensitive); also shown in the header bar. |
| `code`     | attr/prop  | Fallback source string used when light-DOM text is empty.                       |
| `text`     | prop (r/o) | The trimmed code string that is rendered and copied.                            |

## Languages

| Grammar | Accepted `language` values                                                |
| ------- | ------------------------------------------------------------------------- |
| JS / TS | `js`, `javascript`, `jsx`, `mjs`, `cjs`, `ts`, `typescript`, `tsx`, `mts` |
| HTML    | `html`, `xml`, `svg`, `vue`                                               |
| CSS     | `css`                                                                     |
| JSON    | `json`, `jsonc`, `json5`                                                  |
| Shell   | `sh`, `bash`, `zsh`, `shell`, `console`                                   |
| Quint   | `quint`, `qnt`                                                            |

Any other value (or omitting `language`) renders plain text without syntax highlighting.

## Styling

- `--dpk-code-max-height`: caps the `<pre>` height (default `480px`, scrolls on overflow).
- `--dpk-code-<kind>`: overrides a token colour (`comment`, `string`, `number`, `keyword`, `function`, `tag`, `attr`, `property`, `punct`).
