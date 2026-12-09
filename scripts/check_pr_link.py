#!/usr/bin/env python3
"""PR と Issue と Milestone（目標）の紐付けを検査する（.github/workflows/link-check.yml から実行）。

feature ブランチからの PR について、次を確かめる。1つでも満たさなければ失敗（exit 1）。
  1. ブランチ名が feature/<タスクID>-<名前> で、タスクIDから Issue 番号が分かる
  2. PR の本文に、その Issue を閉じる記述（Closes #N / Fixes #N / Resolves #N）がある
  3. Issue が存在し（PR ではなく）、Open である
  4. Issue にラベル phase:*（REQ / BD / DD / IMP / ST）が付いている
  5. Issue に Open な Milestone（目標）が付いている
  6. Milestone の説明の「対象の工程」に、Issue の工程が含まれる
  7. 要件定義・基本設計・詳細設計の Issue なら、次の工程の子（Sub-Issue）があり、どれも仮のまま
     （本文に「完了後に確定」）でない（分け直し。plan の骨組みのまま閉じないため）
警告（失敗にしない）:
  - 「対象の工程」が未記入、またはタイトルからの推定でしか分からない
  - PR が別の Issue も閉じようとしている
例外:
  - ラベル ops（人の作業）・decision（人の判断）の Issue は、工程ラベル（4）を問わない
  - ラベル maintenance の Issue（ツールの導入・更新など、目標に属さない保守作業）は 5・6 を問わない
  - feature/ 以外のブランチ（release / hotfix / 戻しの PR など）は検査しない

標準ライブラリだけで動く。環境変数: GITHUB_REPOSITORY, GITHUB_TOKEN, GITHUB_EVENT_PATH（pull_request の内容）。
"""
from __future__ import annotations

import json
import os
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

PHASES = ["REQ", "BD", "DD", "IMP", "ST"]
MAINTENANCE = "maintenance"
NO_PHASE_LABELS = {"ops", "decision"}
NEXT_PHASE = {"REQ": "BD", "BD": "DD", "DD": "IMP"}
PLACEHOLDER_RE = re.compile(r"完了後に(?:内容を)?確定")
DEFAULT_ID_PATTERN = r"(?:T|R\d+|BL)-\d{4}"
CLOSES_RE = re.compile(r"(?i)\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s+#(\d+)")

# 工程の読み取り（プラグインの skills/workflow/scripts/milestone_scan.py と同じ規則。テストで一致を確かめている）
PHASE_WORDS = [
    ("基本設計", ["BD"]), ("詳細設計", ["DD"]), ("要件定義", ["REQ"]), ("要件", ["REQ"]),
    ("総合テスト", ["ST"]), ("システムテスト", ["ST"]), ("リリース", ["ST"]),
    ("実装", ["IMP"]), ("設計", ["BD", "DD"]),
]
PHASE_CODE_RE = re.compile(r"(?<![A-Za-z])(REQ|BD|DD|IMP|ST)(?![A-Za-z])")
RANGE_RE = re.compile(r"[〜～~→]|から")


def _mentions(text: str) -> list[tuple[int, int, list[str]]]:
    found: list[tuple[int, int, list[str]]] = []
    taken = [False] * len(text)
    for word, codes in PHASE_WORDS:
        for m in re.finditer(re.escape(word), text):
            if any(taken[m.start():m.end()]):
                continue
            for k in range(m.start(), m.end()):
                taken[k] = True
            found.append((m.start(), m.end(), codes))
    for m in PHASE_CODE_RE.finditer(text):
        found.append((m.start(), m.end(), [m.group(1)]))
    return sorted(found)


def phases_in(text: str) -> list[str]:
    mentions = _mentions(text)
    result: set[str] = set()
    for i, (_, end, codes) in enumerate(mentions):
        result.update(codes)
        if i + 1 < len(mentions):
            nxt_start, _, nxt_codes = mentions[i + 1]
            between = text[end:nxt_start]
            if "\n" not in between and RANGE_RE.search(between):
                lo = min(PHASES.index(c) for c in codes)
                hi = max(PHASES.index(c) for c in nxt_codes)
                result.update(PHASES[lo:hi + 1])
    return [p for p in PHASES if p in result]


def scope_of(ms: dict) -> tuple[list[str] | None, str]:
    desc = ms.get("description") or ""
    m = re.search(r"^#+\s*対象の工程\s*$(.*?)(?=^#+\s|\Z)", desc, re.M | re.S)
    if m:
        phases = phases_in(re.sub(r"<!--.*?-->", "", m.group(1), flags=re.S))
        if phases:
            return phases, "説明の「対象の工程」"
    title = ms.get("title", "")
    phases = phases_in(title)
    if phases:
        if "完了" in title:
            phases = PHASES[:max(PHASES.index(p) for p in phases) + 1]
        return phases, "タイトルからの推定（説明に「対象の工程」を書くと確定する）"
    return None, "「対象の工程」が未記入"


def _labels(issue: dict) -> set[str]:
    return {(x["name"] if isinstance(x, dict) else x) for x in issue.get("labels", [])}


def phase_of(issue: dict) -> str | None:
    for name in _labels(issue):
        if name.lower().startswith("phase:"):
            code = name.split(":", 1)[1].strip().upper()
            if code in PHASES:
                return code
    return None


def issue_number_from_branch(ref: str, pattern: str = DEFAULT_ID_PATTERN) -> tuple[str, int] | None:
    m = re.match(rf"^feature/({pattern})-", ref)
    if not m:
        return None
    digits = re.search(r"(\d{4})$", m.group(1))
    return (m.group(1), int(digits.group(1))) if digits else None


def check(head_ref: str, body: str, issue: dict | None, pattern: str = DEFAULT_ID_PATTERN,
          children: list[dict] | None = None) -> tuple[list[str], list[str]]:
    """(エラー, 警告) を返す。issue は API の Issue（milestone を含む）。見つからなければ None。

    children は Issue の Sub-Issue の一覧（要件定義・基本設計・詳細設計のときだけ検査する。None なら省く）。
    """
    errors: list[str] = []
    warnings: list[str] = []
    parsed = issue_number_from_branch(head_ref, pattern)
    if not parsed:
        return [f"ブランチ名 `{head_ref}` が `feature/<タスクID>-<名前>`（タスクIDの形 `{pattern}`）になっていません。"], []
    tid, number = parsed

    closes = {int(n) for n in CLOSES_RE.findall(body or "")}
    if number not in closes:
        errors.append(f"PR の本文に `Closes #{number}` がありません（ブランチのタスクID {tid} の Issue）。")
    extra = sorted(closes - {number})
    if extra:
        warnings.append("PR が別の Issue も閉じようとしています: " + ", ".join(f"#{n}" for n in extra)
                        + "。1つの PR では1つの Issue を扱います。")

    if issue is None:
        errors.append(f"Issue #{number} が見つかりません。")
        return errors, warnings
    if "pull_request" in issue:
        errors.append(f"#{number} は Issue ではなく PR です。")
        return errors, warnings
    if issue.get("state") != "open":
        errors.append(f"Issue #{number} は閉じています。Issue を開き直すか、正しい Issue を参照してください。")

    phase = phase_of(issue)
    if phase is None and not (NO_PHASE_LABELS & _labels(issue)):
        errors.append(f"Issue #{number} にラベル `phase:*`（req / bd / dd / imp / st）がありません。"
                      "人の作業なら `ops`、人の判断なら `decision` を付けます。")
    want = NEXT_PHASE.get(phase or "")
    if want and children is not None:
        kids = [c for c in children if c.get("state_reason") != "not_planned" and phase_of(c) == want]
        if not kids:
            errors.append(f"Issue #{number}（{phase}）に子の {want} Issue がありません。"
                          f"成果物の単位ごとに起票し、Sub-Issue にしてください（分け直し）。")
        for c in sorted(kids, key=lambda x: x["number"]):
            if c["state"] == "open" and PLACEHOLDER_RE.search(c.get("body") or ""):
                errors.append(f"子の #{c['number']} が仮のままです（本文に「完了後に確定」が残っている）。"
                              f"この {phase} の成果物から中身を書き、単位ごとに分けてください"
                              "（1つ目の単位に書き直し、残りは新しく起票）。")

    if MAINTENANCE in _labels(issue):
        return errors, warnings
    ms = issue.get("milestone")
    if not ms:
        errors.append(f"Issue #{number} に Milestone（目標）が付いていません。工程が合う目標を付けてください"
                      "（`/testfirst-waterfall:triage`）。目標に属さない保守作業なら、ラベル `maintenance` を付けます。")
        return errors, warnings
    if ms.get("state") != "open":
        errors.append(f"Issue #{number} の Milestone「{ms['title']}」は閉じています。Open な目標に付け替えてください。")
    scope, why = scope_of(ms)
    if scope is None:
        warnings.append(f"Milestone「{ms['title']}」の説明に「対象の工程」がありません（工程の検査を省きました）。")
    elif phase and phase not in scope:
        msg = (f"Issue #{number} の工程 {phase} は、Milestone「{ms['title']}」の対象の工程"
               f"（{'・'.join(scope)}）に含まれません。")
        if "推定" in why:
            warnings.append(msg + "（対象の工程はタイトルからの推定です。説明に書くと検査が確定します）")
        else:
            errors.append(msg + "工程が合う目標に付け替えてください（`/testfirst-waterfall:triage`）。")
    return errors, warnings


def _get(url: str, token: str) -> dict | None:
    req = urllib.request.Request(url, headers={"Authorization": f"Bearer {token}",
                                               "Accept": "application/vnd.github+json",
                                               "X-GitHub-Api-Version": "2022-11-28"})
    try:
        with urllib.request.urlopen(req) as res:
            return json.load(res)
    except urllib.error.HTTPError as e:
        if e.code in (404, 410):
            return None
        raise


def main() -> int:
    event = json.loads(Path(os.environ["GITHUB_EVENT_PATH"]).read_text(encoding="utf-8"))
    pr = event["pull_request"]
    head = pr["head"]["ref"]
    if not head.startswith("feature/"):
        print(f"feature ブランチではないため検査しません（{head}）。")
        return 0
    try:
        cfg = json.loads(Path(".testfirst-waterfall.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        cfg = {}
    pattern = cfg.get("task_id_pattern", DEFAULT_ID_PATTERN)
    parsed = issue_number_from_branch(head, pattern)
    issue = None
    children = None
    if parsed:
        api = os.environ.get("GITHUB_API_URL", "https://api.github.com")
        base = f"{api}/repos/{os.environ['GITHUB_REPOSITORY']}/issues/{parsed[1]}"
        issue = _get(base, os.environ["GITHUB_TOKEN"])
        if issue and "pull_request" not in issue and NEXT_PHASE.get(phase_of(issue) or ""):
            children = _get(f"{base}/sub_issues?per_page=100", os.environ["GITHUB_TOKEN"]) or []
    errors, warnings = check(head, pr.get("body") or "", issue, pattern, children)

    for w in warnings:
        print(f"::warning::{w}")
    for e in errors:
        print(f"::error::{e}")
    summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary:
        with open(summary, "a", encoding="utf-8") as f:
            f.write("## PR と Issue と Milestone の紐付け\n\n")
            f.write("".join(f"- ❌ {e}\n" for e in errors) + "".join(f"- ⚠ {w}\n" for w in warnings)
                    or "- ✅ 問題ありません\n")
    if not errors:
        print("紐付けに問題はありません。")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
