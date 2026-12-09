<!-- このファイルは .github/workflows/sync-tasks.yml が自動生成します。手で編集せず、GitHub Issue を操作してください。 -->

# 依存関係

Open な Milestone（目標）ごとの依存関係です。閉じた Milestone は描きません。

- 実線 `A --> B`：B は A の Sub-Issue（REQ → BD → DD → IMP の親子）
- 点線 `A -.-> B`：B は A の完了待ち（GitHub の「blocked by」、または本文の `依存: #A`）
- 色：緑＝完了（✓）／黄＝作業中（担当者あり）／灰の破線＝待ち（上流待ち、または親か依存先が未完了）／青＝着手できる／白の点線＝別の Milestone の Issue／橙の破線＝分け直し待ち（親は完了したが中身が仮のまま。start で確定して分け直す）、または規則に反する実装の仮 Issue
- Sub-Issue と「blocked by」の付け外しだけでは再生成されません。次に Issue が変わったとき（ラベル・担当・本文など）か、毎日の定期実行で反映されます。

## アプリを完成させる。（期限 2026-12-10）

進捗：66 / 72 件完了

```mermaid
flowchart LR
  classDef done fill:#dafbe1,stroke:#1a7f37,color:#0f3d1c
  classDef doing fill:#fff8c5,stroke:#9a6700,color:#3d2e00
  classDef wait fill:#f6f8fa,stroke:#8c959f,stroke-dasharray:4 3,color:#57606a
  classDef ready fill:#ddf4ff,stroke:#0969da,color:#0a3069
  classDef ext fill:#ffffff,stroke:#8c959f,stroke-dasharray:2 2,color:#57606a
  classDef split fill:#fff1e5,stroke:#bc4c00,stroke-dasharray:4 3,color:#762c00
  i3["✓ T-0003 · REQ<br/>要件定義書のレビューと未確定部分の確定"]:::done
  i4["✓ T-0004 · BD<br/>基本設計: データ基盤(Day・ノート入出力・scor…"]:::done
  i7["✓ T-0007 · BD<br/>基本設計: ウィザード入力"]:::done
  i8["✓ T-0008 · BD<br/>基本設計: スコアボード表示とグラフ画面"]:::done
  i9["✓ T-0009 · BD<br/>基本設計: AI 用コピー・設定・公開要件"]:::done
  i117["✓ T-0117 · BD<br/>基本設計: Obsidian の殻(main・Moda…"]:::done
  i5["✓ T-0005 · DD<br/>詳細設計: データ基盤 - Day の採番とノート名"]:::done
  i10["✓ T-0010 · DD<br/>詳細設計: ウィザード - 画面遷移とテンプレート"]:::done
  i11["✓ T-0011 · DD<br/>詳細設計: 表示とグラフ - カード"]:::done
  i12["✓ T-0012 · DD<br/>詳細設計: AI コピー・設定・公開 - AI コピー"]:::done
  i14["✓ T-0014 · DD<br/>詳細設計: データ基盤 - scoreboard"]:::done
  i15["✓ T-0015 · DD<br/>詳細設計: データ基盤 - note"]:::done
  i17["✓ T-0017 · DD<br/>詳細設計: ウィザード - 入力チェック"]:::done
  i18["✓ T-0018 · DD<br/>詳細設計: ウィザード - 貼り付け"]:::done
  i19["✓ T-0019 · DD<br/>詳細設計: ウィザード - 下書き"]:::done
  i21["✓ T-0021 · DD<br/>詳細設計: 表示とグラフ - 集計と指標"]:::done
  i22["✓ T-0022 · DD<br/>詳細設計: 表示とグラフ - グラフ"]:::done
  i23["✓ T-0023 · DD<br/>詳細設計: 表示とグラフ - まとめと更新"]:::done
  i25["✓ T-0025 · DD<br/>詳細設計: AI コピー・設定・公開 - 設定"]:::done
  i26["✓ T-0026 · DD<br/>詳細設計: AI コピー・設定・公開 - 公開要件"]:::done
  i119["✓ T-0119 · DD<br/>詳細設計: Obsidian の殻 - Vault と…"]:::done
  i120["✓ T-0120 · DD<br/>詳細設計: Obsidian の殻 - カードとウィザ…"]:::done
  i121["✓ T-0121 · DD<br/>詳細設計: Obsidian の殻 - グラフと設定の…"]:::done
  i122["✓ T-0122 · DD<br/>詳細設計: Obsidian の殻 - 接続とビルド"]:::done
  i28["✓ T-0028 · IMP<br/>実装: データ基盤 - Day の採番とノート名 - …"]:::done
  i29["✓ T-0029 · IMP<br/>実装: データ基盤 - Day の採番とノート名 - …"]:::done
  i31["✓ T-0031 · IMP<br/>実装: データ基盤 - scoreboard - pa…"]:::done
  i32["✓ T-0032 · IMP<br/>実装: データ基盤 - scoreboard - se…"]:::done
  i33["✓ T-0033 · IMP<br/>実装: データ基盤 - scoreboard - no…"]:::done
  i35["✓ T-0035 · IMP<br/>実装: データ基盤 - ノート - splitMatc…"]:::done
  i36["✓ T-0036 · IMP<br/>実装: データ基盤 - ノート - renderMat…"]:::done
  i37["✓ T-0037 · IMP<br/>実装: データ基盤 - ノート - loadMatch…"]:::done
  i39["✓ T-0039 · IMP<br/>実装: ウィザード - 画面遷移とテンプレート - d…"]:::done
  i40["✓ T-0040 · IMP<br/>実装: ウィザード - 画面遷移とテンプレート - g…"]:::done
  i41["✓ T-0041 · IMP<br/>実装: ウィザード - 画面遷移とテンプレート - s…"]:::done
  i43["✓ T-0043 · IMP<br/>実装: ウィザード - 入力チェック - valida…"]:::done
  i44["✓ T-0044 · IMP<br/>実装: ウィザード - 入力チェック - toScor…"]:::done
  i46["✓ T-0046 · IMP<br/>実装: ウィザード - 貼り付け - parsePas…"]:::done
  i47["✓ T-0047 · IMP<br/>実装: ウィザード - 貼り付け - applyPas…"]:::done
  i49["✓ T-0049 · IMP<br/>実装: ウィザード - 下書き - createDra…"]:::done
  i51["✓ T-0051 · IMP<br/>実装: 表示とグラフ - カード - buildCar…"]:::done
  i53["✓ T-0053 · IMP<br/>実装: 表示とグラフ - 集計と指標 - allMet…"]:::done
  i54["✓ T-0054 · IMP<br/>実装: 表示とグラフ - 集計と指標 - collec…"]:::done
  i55["✓ T-0055 · IMP<br/>実装: 表示とグラフ - 集計と指標 - applyF…"]:::done
  i56["✓ T-0056 · IMP<br/>実装: 表示とグラフ - 集計と指標 - sortPo…"]:::done
  i58["✓ T-0058 · IMP<br/>実装: 表示とグラフ - グラフ - computeA…"]:::done
  i59["✓ T-0059 · IMP<br/>実装: 表示とグラフ - グラフ - xTickLab…"]:::done
  i60["✓ T-0060 · IMP<br/>実装: 表示とグラフ - グラフ - buildCha…"]:::done
  i61["✓ T-0061 · IMP<br/>実装: 表示とグラフ - グラフ - renderCh…"]:::done
  i63["✓ T-0063 · IMP<br/>実装: 表示とグラフ - まとめと更新 - compu…"]:::done
  i64["✓ T-0064 · IMP<br/>実装: 表示とグラフ - まとめと更新 - creat…"]:::done
  i65["✓ T-0065 · IMP<br/>実装: 表示とグラフ - まとめと更新 - loadG…"]:::done
  i67["✓ T-0067 · IMP<br/>実装: AI コピー・設定・公開 - 設定 - def…"]:::done
  i68["✓ T-0068 · IMP<br/>実装: AI コピー・設定・公開 - 設定 - add…"]:::done
  i69["✓ T-0069 · IMP<br/>実装: AI コピー・設定・公開 - 設定 - mov…"]:::done
  i71["✓ T-0071 · IMP<br/>実装: AI コピー・設定・公開 - 公開要件 - v…"]:::done
  i72["✓ T-0072 · IMP<br/>実装: AI コピー・設定・公開 - 公開要件 - m…"]:::done
  i74["✓ T-0074 · IMP<br/>実装: AI コピー・設定・公開 - AI コピー -…"]:::done
  i75["✓ T-0075 · IMP<br/>実装: AI コピー・設定・公開 - AI コピー -…"]:::done
  i76["✓ T-0076 · IMP<br/>実装: AI コピー・設定・公開 - AI コピー -…"]:::done
  i77["✓ T-0077 · IMP<br/>実装: AI コピー・設定・公開 - AI コピー -…"]:::done
  i124["✓ T-0124 · IMP<br/>実装: Obsidian の殻 - Vault とコマ…"]:::done
  i125["✓ T-0125 · IMP<br/>実装: Obsidian の殻 - Vault とコマ…"]:::done
  i126["✓ T-0126 · IMP<br/>実装: Obsidian の殻 - Vault とコマ…"]:::done
  i128["✓ T-0128 · IMP<br/>実装: Obsidian の殻 - カードとウィザード…"]:::done
  i129["✓ T-0129 · IMP<br/>実装: Obsidian の殻 - カードとウィザード…"]:::done
  i131["T-0131 · IMP<br/>実装: Obsidian の殻 - グラフと設定の描画…"]:::ready
  i132["T-0132 · IMP<br/>実装: Obsidian の殻 - グラフと設定の描画…"]:::ready
  i134["T-0134 · IMP<br/>実装: Obsidian の殻 - 接続とビルド - …"]:::ready
  i135["T-0135 · IMP<br/>実装: Obsidian の殻 - 接続とビルド - …"]:::ready
  i118["T-0118 · ST<br/>システム・受入テスト: 受入テスト 49 件を Gre…"]:::ready
  i6["T-0006 · REVIEW<br/>まとめレビュー: アプリを完成させる。<br/>@suzukihinata-dev"]:::doing
  i3 --> i4
  i3 --> i7
  i3 --> i8
  i3 --> i9
  i3 --> i117
  i3 --> i118
  i4 --> i5
  i4 -.-> i7
  i4 -.-> i8
  i4 -.-> i9
  i4 --> i14
  i4 --> i15
  i5 --> i28
  i5 --> i29
  i7 --> i10
  i7 --> i17
  i7 --> i18
  i7 --> i19
  i8 --> i11
  i8 --> i21
  i8 --> i22
  i8 --> i23
  i9 --> i12
  i9 --> i25
  i9 --> i26
  i10 --> i39
  i10 --> i40
  i10 --> i41
  i11 --> i51
  i12 --> i74
  i12 --> i75
  i12 --> i76
  i12 --> i77
  i14 --> i31
  i14 --> i32
  i14 --> i33
  i15 --> i35
  i15 --> i36
  i15 --> i37
  i17 --> i43
  i17 --> i44
  i18 --> i46
  i18 --> i47
  i19 --> i49
  i21 --> i53
  i21 --> i54
  i21 --> i55
  i21 --> i56
  i22 --> i58
  i22 --> i59
  i22 --> i60
  i22 --> i61
  i23 --> i63
  i23 --> i64
  i23 --> i65
  i25 --> i67
  i25 --> i68
  i25 --> i69
  i26 --> i71
  i26 --> i72
  i117 -.-> i118
  i117 --> i119
  i117 --> i120
  i117 --> i121
  i117 --> i122
  i119 --> i124
  i119 --> i125
  i119 --> i126
  i120 --> i128
  i120 --> i129
  i121 --> i131
  i121 --> i132
  i122 --> i134
  i122 --> i135
```

## 要件を確定させる

Issue がありません。`/testfirst-waterfall:plan`（Codex は `$testfirst-plan`）で分解してください。

## Backlog（Milestone 未設定）

どの目標（Milestone）にも紐付いていない Issue です。`/testfirst-waterfall:triage`（Codex は `$testfirst-triage`）で付け先を決めてください。

```mermaid
flowchart LR
  classDef done fill:#dafbe1,stroke:#1a7f37,color:#0f3d1c
  classDef doing fill:#fff8c5,stroke:#9a6700,color:#3d2e00
  classDef wait fill:#f6f8fa,stroke:#8c959f,stroke-dasharray:4 3,color:#57606a
  classDef ready fill:#ddf4ff,stroke:#0969da,color:#0a3069
  classDef ext fill:#ffffff,stroke:#8c959f,stroke-dasharray:2 2,color:#57606a
  classDef split fill:#fff1e5,stroke:#bc4c00,stroke-dasharray:4 3,color:#762c00
  i143["T-0143 · IMP<br/>保守: 型チェックを CI に加える"]:::ready
```
