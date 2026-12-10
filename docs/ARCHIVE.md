<!-- このファイルは .github/workflows/sync-tasks.yml が自動生成します。手で編集せず、GitHub Issue を操作してください。 -->

# ARCHIVE

## アプリを完成させる。 (2026-12-10 完了)

- [x] T-0003 [REQ] 要件定義書のレビューと未確定部分の確定 (#3) @suzukihinata-dev
- [x] T-0004 [BD] 基本設計: データ基盤(Day・ノート入出力・scoreboard 形式) (#4) @suzukihinata-dev
- [x] T-0007 [BD] 基本設計: ウィザード入力 (#7) @suzukihinata-dev
- [x] T-0008 [BD] 基本設計: スコアボード表示とグラフ画面 (#8) @suzukihinata-dev
- [x] T-0009 [BD] 基本設計: AI 用コピー・設定・公開要件 (#9) @suzukihinata-dev
- [x] T-0117 [BD] 基本設計: Obsidian の殻(main・Modal・ItemView・設定タブ・ビルド) (#117) @suzukihinata-dev
- [x] T-0005 [DD] 詳細設計: データ基盤 - Day の採番とノート名 (#5) @suzukihinata-dev
- [x] T-0010 [DD] 詳細設計: ウィザード - 画面遷移とテンプレート (#10) @suzukihinata-dev
- [x] T-0011 [DD] 詳細設計: 表示とグラフ - カード (#11) @suzukihinata-dev
- [x] T-0012 [DD] 詳細設計: AI コピー・設定・公開 - AI コピー (#12) @suzukihinata-dev
- [x] T-0014 [DD] 詳細設計: データ基盤 - scoreboard (#14) @suzukihinata-dev
- [x] T-0015 [DD] 詳細設計: データ基盤 - note (#15) @suzukihinata-dev
- [x] T-0017 [DD] 詳細設計: ウィザード - 入力チェック (#17) @suzukihinata-dev
- [x] T-0018 [DD] 詳細設計: ウィザード - 貼り付け (#18) @suzukihinata-dev
- [x] T-0019 [DD] 詳細設計: ウィザード - 下書き (#19) @suzukihinata-dev
- [x] T-0021 [DD] 詳細設計: 表示とグラフ - 集計と指標 (#21) @suzukihinata-dev
- [x] T-0022 [DD] 詳細設計: 表示とグラフ - グラフ (#22) @suzukihinata-dev
- [x] T-0023 [DD] 詳細設計: 表示とグラフ - まとめと更新 (#23) @suzukihinata-dev
- [x] T-0025 [DD] 詳細設計: AI コピー・設定・公開 - 設定 (#25) @suzukihinata-dev
- [x] T-0026 [DD] 詳細設計: AI コピー・設定・公開 - 公開要件 (#26) @suzukihinata-dev
- [x] T-0119 [DD] 詳細設計: Obsidian の殻 - Vault とコマンド (#119) @suzukihinata-dev
- [x] T-0120 [DD] 詳細設計: Obsidian の殻 - カードとウィザードの描画 (#120) @suzukihinata-dev
- [x] T-0121 [DD] 詳細設計: Obsidian の殻 - グラフと設定の描画 (#121) @suzukihinata-dev
- [x] T-0122 [DD] 詳細設計: Obsidian の殻 - 接続とビルド (#122) @suzukihinata-dev
- [x] T-0028 [IMP] 実装: データ基盤 - Day の採番とノート名 - parseDayNumber・dayNoteName (#28) @suzukihinata-dev
- [x] T-0029 [IMP] 実装: データ基盤 - Day の採番とノート名 - nextDayNumber・newDayNoteContent (#29) @suzukihinata-dev
- [x] T-0031 [IMP] 実装: データ基盤 - scoreboard - parseScoreboard (#31) @suzukihinata-dev
- [x] T-0032 [IMP] 実装: データ基盤 - scoreboard - serializeScoreboard (#32) @suzukihinata-dev
- [x] T-0033 [IMP] 実装: データ基盤 - scoreboard - normalizeDecimal・computeDerived (#33) @suzukihinata-dev
- [x] T-0035 [IMP] 実装: データ基盤 - ノート - splitMatches (#35) @suzukihinata-dev
- [x] T-0036 [IMP] 実装: データ基盤 - ノート - renderMatchSection・replaceScoreboardBlock (#36) @suzukihinata-dev
- [x] T-0037 [IMP] 実装: データ基盤 - ノート - loadMatches・saveMatchSection (#37) @suzukihinata-dev
- [x] T-0039 [IMP] 実装: ウィザード - 画面遷移とテンプレート - defaultTemplates・createInitialState (#39) @suzukihinata-dev
- [x] T-0040 [IMP] 実装: ウィザード - 画面遷移とテンプレート - goNext・goBack (#40) @suzukihinata-dev
- [x] T-0041 [IMP] 実装: ウィザード - 画面遷移とテンプレート - suggestionsFromPrevious・buildMatchMarkdown (#41) @suzukihinata-dev
- [x] T-0043 [IMP] 実装: ウィザード - 入力チェック - validateScoreboardInput (#43) @suzukihinata-dev
- [x] T-0044 [IMP] 実装: ウィザード - 入力チェック - toScoreboardValues・checkConsistency (#44) @suzukihinata-dev
- [x] T-0046 [IMP] 実装: ウィザード - 貼り付け - parsePaste (#46) @suzukihinata-dev
- [x] T-0047 [IMP] 実装: ウィザード - 貼り付け - applyPaste (#47) @suzukihinata-dev
- [x] T-0049 [IMP] 実装: ウィザード - 下書き - createDraftManager (#49) @suzukihinata-dev
- [x] T-0051 [IMP] 実装: 表示とグラフ - カード - buildCardModel・resultClass (#51) @suzukihinata-dev
- [x] T-0053 [IMP] 実装: 表示とグラフ - 集計と指標 - allMetrics・defaultMetrics・metricValue (#53) @suzukihinata-dev
- [x] T-0054 [IMP] 実装: 表示とグラフ - 集計と指標 - collectPoints (#54) @suzukihinata-dev
- [x] T-0055 [IMP] 実装: 表示とグラフ - 集計と指標 - applyFilter (#55) @suzukihinata-dev
- [x] T-0056 [IMP] 実装: 表示とグラフ - 集計と指標 - sortPoints (#56) @suzukihinata-dev
- [x] T-0058 [IMP] 実装: 表示とグラフ - グラフ - computeAxis (#58) @suzukihinata-dev
- [x] T-0059 [IMP] 実装: 表示とグラフ - グラフ - xTickLabels (#59) @suzukihinata-dev
- [x] T-0060 [IMP] 実装: 表示とグラフ - グラフ - buildChartModel (#60) @suzukihinata-dev
- [x] T-0061 [IMP] 実装: 表示とグラフ - グラフ - renderChartSvg (#61) @suzukihinata-dev
- [x] T-0063 [IMP] 実装: 表示とグラフ - まとめと更新 - computeSummary (#63) @suzukihinata-dev
- [x] T-0064 [IMP] 実装: 表示とグラフ - まとめと更新 - createDebouncer・isTargetPath (#64) @suzukihinata-dev
- [x] T-0065 [IMP] 実装: 表示とグラフ - まとめと更新 - loadGraphState / saveGraphState (#65) @suzukihinata-dev
- [x] T-0067 [IMP] 実装: AI コピー・設定・公開 - 設定 - defaultSettings・loadSettings / saveSettings (#67) @suzukihinata-dev
- [x] T-0068 [IMP] 実装: AI コピー・設定・公開 - 設定 - addField・removeField・renameField (#68) @suzukihinata-dev
- [x] T-0069 [IMP] 実装: AI コピー・設定・公開 - 設定 - moveField・resetTemplates (#69) @suzukihinata-dev
- [x] T-0071 [IMP] 実装: AI コピー・設定・公開 - 公開要件 - validateManifest (#71) @suzukihinata-dev
- [x] T-0072 [IMP] 実装: AI コピー・設定・公開 - 公開要件 - missingRootFiles・findForbiddenImports (#72) @suzukihinata-dev
- [x] T-0074 [IMP] 実装: AI コピー・設定・公開 - AI コピー - defaultInstruction・extractTexts (#74) @suzukihinata-dev
- [x] T-0075 [IMP] 実装: AI コピー・設定・公開 - AI コピー - previousMatch・currentDay (#75) @suzukihinata-dev
- [x] T-0076 [IMP] 実装: AI コピー・設定・公開 - AI コピー - buildAiText (#76) @suzukihinata-dev
- [x] T-0077 [IMP] 実装: AI コピー・設定・公開 - AI コピー - copyDayForAi (#77) @suzukihinata-dev
- [x] T-0124 [IMP] 実装: Obsidian の殻 - Vault とコマンド - createVaultNoteStore (#124) @suzukihinata-dev
- [x] T-0125 [IMP] 実装: Obsidian の殻 - Vault とコマンド - commandDefinitions・startNewDay・currentDayPath (#125) @suzukihinata-dev
- [x] T-0126 [IMP] 実装: Obsidian の殻 - Vault とコマンド - saveMatch (#126) @suzukihinata-dev
- [x] T-0128 [IMP] 実装: Obsidian の殻 - カードとウィザードの描画 - renderCard (#128) @suzukihinata-dev
- [x] T-0129 [IMP] 実装: Obsidian の殻 - カードとウィザードの描画 - renderWizardStep (#129) @suzukihinata-dev
- [x] T-0131 [IMP] 実装: Obsidian の殻 - グラフと設定の描画 - renderGraphView (#131) @suzukihinata-dev
- [x] T-0132 [IMP] 実装: Obsidian の殻 - グラフと設定の描画 - renderSettings (#132) @suzukihinata-dev
- [x] T-0134 [IMP] 実装: Obsidian の殻 - 接続とビルド - manifest.json・ファイル構成・esbuild ビルド (#134) @suzukihinata-dev
- [x] T-0135 [IMP] 実装: Obsidian の殻 - 接続とビルド - styles.css・main.ts (#135) @suzukihinata-dev
- [x] T-0118 [ST] システム・受入テスト: 受入テスト 49 件を Green にする (#118) @suzukihinata-dev
- [x] T-0006 [REVIEW] まとめレビュー: アプリを完成させる。 (#6) @suzukihinata-dev

## その他（Milestone なし）

- [x] T-0001 [IMP] testfirst-waterfall の導入 (#1)
- [x] T-0143 [IMP] 保守: 型チェックを CI に加える (#143)
- [x] T-0159 [IMP] バージョンを 0.2.0 に上げる (#159)
- [x] T-0162 [IMP] 結果ボタン(VICTORY/DEFEAT/DRAW)の選択が見た目に反映されない (#162)
- [x] T-0176 [IMP] バージョンを 0.3.0 に上げる (#176)
- [x] T-0179 [IMP] 結果ボタンの選択中の色が Obsidian のボタン標準スタイルに負けて効かない (#179)
- [x] T-0181 [IMP] バージョンを 0.3.1 に上げる (#181)
- [x] T-0196 [IMP] バージョンを 0.4.0 に上げる (#196)
- [x] T-0207 [IMP] バージョンを 0.5.0 に上げる (#207)
