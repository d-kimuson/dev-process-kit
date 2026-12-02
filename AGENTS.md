# dev-process-kit

Agent が生成し人がブラウザでレビューする単一 HTML ページの
**構造・レビュー・Agent へのフィードバック**を共通化する Web Components である。
ビルド不要の ESM として配布し、Custom Elements / attributes / properties /
events / slots だけを公開契約にする（Lit は実装詳細）。

## Directory Structure

依存の向きは `lib ← core ← components ← boards ← views ← app / page ← entries` である（[Architecture](dev-docs/guidelines/architecture.md)）。

```text
.
├── src/
│   ├── lib/           # dev-process-kit を知らない小さな共通ヘルパー
│   ├── core/          # 内部実装（draft pipeline / persistence / shell / ViewElement / dpk-app と dpk-page の本体）
│   ├── components/    # 埋め込み専用の公開要素 dpk-*
│   ├── boards/        # 公開要素 dpk-board-*（view に埋め込むか、page の中身になる）。base/ は全 board の基底
│   ├── views/         # 公開要素 dpk-view-*（page 専用の中身）
│   ├── app/ page/     # dpk-app と dpk-page を、page に置ける中身の一覧とともに登録する
│   ├── entries/       # 配信する entrypoint（views/<name> / boards / components / sync）
│   └── index.ts       # 配信する entrypoint（全部入り）
├── dist/              # npm パッケージの中身（`pnpm build` の生成物。直接編集も commit もしない）
├── lp/                # Landing Site（GitHub Pages に公開。配布物には含めない）
├── docs/              # 利用者向け（index / page / views / boards / components。Git tag `v<version>` で読まれる）
├── dev-docs/          # 開発者向け（利用者向けの docs/ とは分ける）
│   ├── guidelines/    # Harness / 設計 / 検証 / commit / ADR の書き方
│   ├── playbooks/     # 特定の改善作業の手順
│   └── adr/           # 覆すコストが高い意思決定の記録（一覧は adr/index.md）
├── skills/            # 利用者（Agent）向け skill。最新版の見つけ方と docs への入口
├── .agents/skills/    # 開発者向け skill（release）
├── dev/lints/         # リポジトリ固有の oxlint ルール（層の境界と規約の強制）
├── dev/types/         # 型検査だけを目的とした compile-time guard
├── dev/qa/            # 実ブラウザでのサンプル smoke check
├── dev/eval/ dev/layout-bench/  # 図の layout 品質の計測
└── dev/sync-demo/     # ドラフト共有を複数ブラウザで試すローカル sync server（`pnpm demo:sync`）
```

## References

必要な文書だけを読む（Progressive Disclosure）。タスクに応じて次を参照する。

| File                                                      | Target                                          | When to refer                            |
| :-------------------------------------------------------- | :---------------------------------------------- | :--------------------------------------- |
| [Harness](dev-docs/guidelines/harness.md)                 | `AGENTS.md`, `docs/**`, `dev-docs/**`, `dev/**` | 指示・文書・lint 構成を変えるとき        |
| [Architecture](dev-docs/guidelines/architecture.md)       | `src/**`                                        | 責務境界や依存方向に関わる変更をするとき |
| [Coding](dev-docs/guidelines/coding.md)                   | `src/**`                                        | コードを書く・直すとき                   |
| [Testing and QA](dev-docs/guidelines/qa.md)               | tests, browser verification                     | 検証方法を計画・実行するとき             |
| [ER optimization](dev-docs/playbooks/erd-optimization.md) | ER layout/routing/labels, `dev/eval/**`         | ER の読みやすさを計測・改善するとき      |
| [Commit](dev-docs/guidelines/commit.md)                   | Git commits                                     | コミットを作成するとき                   |
| [ADR](dev-docs/guidelines/adr.md)                         | `dev-docs/adr/**`                               | 意思決定を記録するとき                   |
| [Release](.agents/skills/release/SKILL.md)                | `package.json` の `version`、tag                | リリースするとき                         |

利用者（Agent）は `skills/dev-process-kit/SKILL.md` に従い、npm の最新バージョンの Git tag（`v<version>`）で `docs/` を読む。`docs/` は npm パッケージに含めず、`dev-docs/` を参照しない。

配布は npm パッケージ `dev-process-kit` で、ページは jsDelivr から exact version を固定して読む。entry の一覧は `vite.config.ts` の `ENTRIES` が正本で、`package.json` の `exports` と一致しないと build が失敗する。
