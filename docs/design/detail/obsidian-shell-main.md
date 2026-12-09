# 詳細設計: Obsidian の殻 - 接続とビルド

Issue #122 (T-0122) / 親の基本設計: `docs/design/basic/obsidian-shell.md`
対象のモジュール: `main.ts, styles.css, manifest.json, esbuild.config.mjs, README.md, LICENSE`

関数ごとのテストリスト(正常系 → 境界値 → 異常系の順)。1項目 = 1つの単体テスト。実装の Issue(下の表)でチェックを付ける。

## manifest.json

- [ ] validateManifest が空配列を返す
- [ ] id は match-memo、isDesktopOnly は false
- [ ] version は package.json の version と同じ
- [ ] minAppVersion を持つ

## ファイル構成

- [ ] リポジトリの直下に README.md・LICENSE・manifest.json がある(missingRootFiles が空)
- [ ] src/ の全ファイルに findForbiddenImports の違反がない(main.ts の obsidian は許す)
- [ ] README.md に説明、インストール、使い方、プライバシー(外部送信なし)の節がある

## esbuild ビルド

- [ ] `npm run build` が main.js を作る
- [ ] main.js は obsidian と electron を external にする
- [ ] ビルドは型チェック(tsc)を先に通す

## styles.css

- [ ] mm-result-win・loss・draw・none のクラスを定義する
- [ ] 色は Obsidian の CSS 変数(var(--...))だけで、固定の色を書かない

## main.ts

- [ ] onload が commandDefinitions の5コマンドを登録する
- [ ] scoreboard のコードブロックプロセッサを登録する
- [ ] グラフの ItemView を登録し、コマンドとリボンから開ける
- [ ] 設定タブを登録し、loadData/saveData で設定を読み書きする

## 実装の Issue への分け方

| 実装 | 対象 | 項目数 |
|---|---|---|
| #134 | manifest.json・ファイル構成・esbuild ビルド | 10 |
| #135 | styles.css・main.ts | 6 |
