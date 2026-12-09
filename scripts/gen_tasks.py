#!/usr/bin/env python3
"""GitHub Issue から docs/TASK.md / docs/ARCHIVE.md / docs/DEPENDENCIES.md を生成する。

正は Issue。生成ルール:
- Open な Milestone の Issue         -> TASK.md の `## <Milestone 名>（期限 YYYY-MM-DD）`（期限の近い順。完了は [x]）
- Close した Milestone の完了 Issue  -> ARCHIVE.md の `## <Milestone 名> (YYYY-MM-DD 完了)`
- Milestone なしの未完了 Issue       -> TASK.md の `## Backlog`
- Milestone なしの完了 Issue         -> ARCHIVE.md の `## その他`
- Pull Request と「not planned」で閉じた Issue は載せない
- ラベル blocked-by-upstream の Open な Issue には「（上流待ち）」を付ける
TASK.md の先頭:
- 「止まっている作業」: 担当が付いたまま stale_days 日（既定 3）動きのない Issue（Issue・PR・feature ブランチの
  最終更新で判定）と、更新のない Open な PR
TASK.md の各節: 進捗に加えて「完了見込み」（直近 forecast_days 日（既定 14）に完了した Issue の規模から速度を出し、
  残りの規模を割る。期限に間に合わなければ警告）。日付で変わるので、毎日の定期実行で更新される
TASK.md / DEPENDENCIES.md の各節（Open な Milestone ごと）:
- 見出しの下に「進捗：完了 / 全体 件完了」。期限を過ぎて未完了が残れば「⚠ 期限を過ぎています」
- Issue が1件もない Open な Milestone も節を出し、plan で分解するよう案内する
- Backlog（Milestone なし）には、triage で付け先を決めるよう案内する
DEPENDENCIES.md（Mermaid の依存関係図）:
- Open な Milestone ごと（＋ Backlog）に1つの図。閉じた Milestone は描かない
- 実線 A --> B: A の Sub-Issue が B（REQ → BD → DD → IMP の親子）
- 点線 A -.-> B: B は A の完了待ち（GitHub の「blocked by」と、本文の「依存: #A」）
- 別の Milestone にある相手は、外部ノード（点線の枠）として描く
- 循環している依存があれば、図の前に一覧を出す
タスクIDは .testfirst-waterfall.json の task_id_style で決まる:
- number（推奨）: T-<Issue番号4桁>。Milestone に依存しない
- milestone（旧方式・既定）: <R番号>-<Issue番号4桁>、R<n> 形式でない Milestone や Milestone なしは BL-

使い方:
  GITHUB_TOKEN=... GITHUB_REPOSITORY=owner/repo python scripts/gen_tasks.py [--out docs]
  python scripts/gen_tasks.py --input issues.json --out docs   # オフライン確認用
  （--input の各 Issue に parent_number と blocked_by を入れると図に反映される）
"""
from __future__ import annotations

import argparse
import math
import json
import os
import re
import sys
import urllib.error
import urllib.request
from collections import defaultdict
from datetime import date, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

PHASES = ["REQ", "BD", "DD", "IMP", "ST"]
RELEASE_RE = re.compile(r"^R(\d+)$")
TITLE_PREFIX_RE = re.compile(r"^\s*\[[A-Za-z?]+\]\s*")
TZ = ZoneInfo(os.environ.get("TASK_TZ", "Asia/Tokyo"))

GENERATED_NOTE = (
    "<!-- このファイルは .github/workflows/sync-tasks.yml が自動生成します。"
    "手で編集せず、GitHub Issue を操作してください。 -->"
)


# ---------- 変換（純粋関数） ----------

UPSTREAM_WAIT = "blocked-by-upstream"
REVIEW_BATCH = "review-batch"          # achieve が作る「まとめレビュー」の Issue
DEFAULT_EFFORT = {"小": 0.5, "中": 1, "大": 2}
SIZE_RE = re.compile(r"規模[ \t]*[:：][ \t]*([小中大])")
CLOSES_RE = re.compile(r"(?i)\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s+#(\d+)")
BRANCH_ID_RE = re.compile(r"^feature/(?:T|R\d+|BL)-(\d{4})")


def phase_of(issue: dict) -> str:
    labels = _labels(issue)
    if REVIEW_BATCH in labels:
        return "REVIEW"
    if "decision" in labels:
        return "DECISION"
    if "ops" in labels:
        return "OPS"
    for label in issue.get("labels", []):
        name = label["name"] if isinstance(label, dict) else label
        if name.lower().startswith("phase:"):
            return name.split(":", 1)[1].strip().upper()
    return "?"


def _labels(issue: dict) -> set[str]:
    return {(l["name"] if isinstance(l, dict) else l) for l in issue.get("labels", [])}


def release_of(issue: dict) -> str | None:
    ms = issue.get("milestone")
    if ms and RELEASE_RE.match(ms.get("title", "")):
        return ms["title"]
    return None


def task_id(issue: dict, style: str = "milestone") -> str:
    """number: T-0003（Milestone に依存しない）／ milestone: R1-0003 か BL-0003（旧方式）。"""
    if style == "number":
        return f"T-{issue['number']:04d}"
    return f"{release_of(issue) or 'BL'}-{issue['number']:04d}"


PLACEHOLDER_RE = re.compile(r"完了後に(?:内容を)?確定")   # plan が作る仮 Issue の本文の印
IMP_PLACEHOLDER_NOTE = "⚠ 実装の仮 Issue：閉じて、詳細設計の finish で起票し直す"


def wait_note(issue: dict, by_num: dict[int, dict] | None = None) -> str | None:
    """Open な Issue の待ちの状態。上流待ち／分け直し待ち（親は完了、本文は仮のまま）／実装の仮 Issue（規則違反）。"""
    if issue["state"] != "open":
        return None
    placeholder = bool(PLACEHOLDER_RE.search(issue.get("body") or ""))
    upstream = UPSTREAM_WAIT in _labels(issue)
    if phase_of(issue) == "IMP" and (upstream or placeholder):
        return IMP_PLACEHOLDER_NOTE
    parent = (by_num or {}).get(issue.get("parent_number"))
    if placeholder and parent and parent["state"] == "closed":
        return "分け直し待ち"
    return "上流待ち" if upstream else None


def task_line(issue: dict, style: str = "milestone", by_num: dict[int, dict] | None = None) -> str:
    box = "x" if issue["state"] == "closed" else " "
    title = TITLE_PREFIX_RE.sub("", issue["title"]).strip()
    line = f"- [{box}] {task_id(issue, style)} [{phase_of(issue)}] {title} (#{issue['number']})"
    mentions = " ".join(f"@{a['login']}" for a in issue.get("assignees", []))
    if mentions:
        line += f" {mentions}"
    note = wait_note(issue, by_num)
    if note:
        line += f" （{note}）"
    return line


def _sort_key(issue: dict):
    phase = phase_of(issue)
    order = PHASES.index(phase) if phase in PHASES else len(PHASES)
    return (order, issue["number"])


def _natural(text: str):
    return [int(t) if t.isdigit() else t for t in re.split(r"(\d+)", text)]


def _local_date(iso: str | None) -> str | None:
    if not iso:
        return None
    return datetime.fromisoformat(iso.replace("Z", "+00:00")).astimezone(TZ).strftime("%Y-%m-%d")


PLAN_HINT = "Issue がありません。`/testfirst-waterfall:plan`（Codex は `$testfirst-plan`）で分解してください。"
BACKLOG_HINT = ("どの目標（Milestone）にも紐付いていない Issue です。"
                "`/testfirst-waterfall:triage`（Codex は `$testfirst-triage`）で付け先を決めてください。")


def _remaining(members: list[dict], effort: dict | None) -> float:
    return sum(_effort(i, effort) for i in members if i["state"] == "open" and REVIEW_BATCH not in _labels(i))


def _section_meta(members: list[dict], ms: dict | None, today: date, velocity: float | None = None,
                  effort: dict | None = None, before: float = 0) -> list[str]:
    """節の見出しの下に置く行（進捗、期限切れ、完了見込み、空のときの案内）。ms が None なら Backlog。

    velocity（人日/日）を渡したときだけ完了見込みを出す（TASK.md 用。None なら出さない）。
    """
    if ms is None:
        return [BACKLOG_HINT, ""]
    if not members:
        return [PLAN_HINT, ""]
    done = sum(1 for i in members if i["state"] == "closed")
    line = f"進捗：{done} / {len(members)} 件完了"
    due = _local_date(ms.get("due_on"))
    if due and date.fromisoformat(due) < today and done < len(members):
        line += " · ⚠ 期限を過ぎています"
    lines = [line]
    work = [i for i in members if i["state"] == "open" and REVIEW_BATCH not in _labels(i)]
    if velocity is not None and work:
        remaining = sum(_effort(i, effort) for i in work)
        if velocity <= 0:
            lines.append(f"完了見込み：実績がまだないため出せません（残り {remaining:g} 人日）")
        else:
            # 同じ人（AI）が期限の近い目標から順に進める前提で、先の目標の残りを積み上げる
            eta = today + timedelta(days=math.ceil((before + remaining) / velocity))
            after = f"、先の目標の残り {before:g} 人日のあと" if before > 0 else ""
            f = (f"完了見込み：{eta}（直近の実績 {velocity:.2f} 人日/日、残り {remaining:g} 人日{after}）")
            if due and eta > date.fromisoformat(due):
                f += " · ⚠ 期限に間に合わない見込み"
            lines.append(f)
    return [*lines, ""]


def _effort(issue: dict, effort: dict | None) -> float:
    m = SIZE_RE.search(issue.get("body") or "")
    table = {**DEFAULT_EFFORT, **(effort or {})}
    return float(table.get(m.group(1) if m else "中", 1))


def _iso_date(iso: str | None) -> date | None:
    d = _local_date(iso)
    return date.fromisoformat(d) if d else None


def velocity_of(issues: list[dict], today: date, effort: dict | None, window: int) -> float:
    """直近 window 日に完了した Issue の規模の合計 ÷ 日数（人日/日）。

    使い始めて window 日たっていないときは、最初の完了日からの日数で割る。
    """
    done = [(d, i) for i in issues if _visible(i) and i["state"] == "closed"
            and REVIEW_BATCH not in _labels(i) and (d := _iso_date(i.get("closed_at")))]
    if not done:
        return 0.0
    first = min(d for d, _ in done)
    span = max(1, min(window, (today - first).days + 1))
    daily: dict[date, float] = defaultdict(float)
    for d, i in done:
        if (today - d).days < span:
            daily[d] += _effort(i, effort)
    values = sorted(daily.values())
    if len(values) >= 3:
        # まとめて閉じた日（一括のクローズや、溜まった PR の一斉マージ）で速度が膨らまないよう、
        # 1日の量を「完了があった日の中央値の2倍」までに抑える
        mid = len(values) // 2
        median = values[mid] if len(values) % 2 else (values[mid - 1] + values[mid]) / 2
        cap = 2 * median
        return sum(min(v, cap) for v in values) / span
    return sum(values) / span


def release_lines(rel: dict | None) -> list[str]:
    """develop が前回のリリース（なければ main）より先行していれば、未リリースの量を出す。"""
    if not rel or not rel.get("ahead_by"):
        return []
    since = f"前回のリリース {rel['last_tag']} 以降" if rel.get("last_tag") else "リリースは一度もない"
    return [f"未リリース：develop は {rel['base']} より {rel['ahead_by']} コミット先行"
            f"（マージした PR {rel['merged_prs']} 件。{since}）。目標のまとめレビューが閉じたら "
            "`/testfirst-waterfall:release` でリリースする。", ""]


def count_merged_prs(pulls: list[dict], since: str | None) -> int:
    """develop へマージした PR の数（since があれば、その日時より後のもの）。"""
    return sum(1 for p in pulls if p.get("merged_at") and (p.get("base") or {}).get("ref") == "develop"
               and (since is None or p["merged_at"] > since))


def release_status_from_compare(cmp: dict, base: str, last_tag: str | None) -> dict:
    merged = sum(1 for c in cmp.get("commits", [])
                 if c["commit"]["message"].startswith("Merge pull request #"))
    return {"ahead_by": cmp.get("ahead_by", 0), "merged_prs": merged, "base": base, "last_tag": last_tag}


def _linked_issue(pr: dict) -> set[int]:
    nums = {int(n) for n in CLOSES_RE.findall(pr.get("body") or "")}
    m = BRANCH_ID_RE.match((pr.get("head") or {}).get("ref", ""))
    if m:
        nums.add(int(m.group(1)))
    return nums


def stale_lines(issues: list[dict], style: str, today: date, ctx: dict) -> list[str]:
    """担当が付いたまま動きのない Issue と、更新のない PR の一覧（TASK.md の先頭に置く）。"""
    days = int(ctx.get("stale_days", 3))
    pulls = ctx.get("pulls") or []
    last: dict[int, date] = {}
    for pr in pulls:
        d = _iso_date(pr.get("updated_at"))
        for n in _linked_issue(pr):
            if d and (n not in last or d > last[n]):
                last[n] = d
    for n, iso in (ctx.get("branches") or {}).items():
        d = _iso_date(iso)
        if d and (n not in last or d > last[n]):
            last[n] = d

    rows = []
    for i in sorted(issues, key=lambda x: x["number"]):
        if not (_visible(i) and i["state"] == "open" and i.get("assignees")) or REVIEW_BATCH in _labels(i):
            continue
        acts = [d for d in (_iso_date(i.get("updated_at")), last.get(i["number"])) if d]
        if not acts:
            continue
        latest = max(acts)
        idle = (today - latest).days
        if idle >= days:
            rows.append(f"{task_line(i, style)[6:]} — {idle} 日動きなし（最後の動き {latest}）")
    for pr in sorted(pulls, key=lambda x: x["number"]):
        d = _iso_date(pr.get("updated_at"))
        if d and (today - d).days >= days:
            state = "Draft" if pr.get("draft") else "レビュー・マージ待ち"
            rows.append(f"PR #{pr['number']} {pr['title']}（{state}）— {(today - d).days} 日更新なし")
    if not rows:
        return []
    return [f"## ⚠ 止まっている作業（{days} 日以上動きなし）", "", *[f"- {r}" for r in rows], ""]


def _section(title: str, issues: list[dict], style: str, meta: list[str],
             by_num: dict[int, dict] | None = None) -> list[str]:
    lines = [task_line(i, style, by_num) for i in sorted(issues, key=_sort_key)]
    return [f"## {title}", "", *meta, *lines, *([""] if lines else [])]


def _visible(issue: dict) -> bool:
    """PR と「not planned」で閉じた Issue は載せない。"""
    if "pull_request" in issue:
        return False
    return not (issue["state"] == "closed" and issue.get("state_reason") == "not_planned")


def _group(issues: list[dict], milestones: list[dict] | None = None):
    """(Open な Milestone 別, 閉じた Milestone 別, Milestone 情報, Backlog, その他) に分ける。

    milestones（API の Milestone 一覧）を渡すと、Issue が1件もない Open な Milestone も節になる。
    """
    active: dict[str, list] = defaultdict(list)
    archived: dict[str, list] = defaultdict(list)
    ms_info: dict[str, dict] = {}
    backlog, other = [], []
    for issue in issues:
        if not _visible(issue):
            continue
        closed = issue["state"] == "closed"
        ms = issue.get("milestone")
        if ms:
            ms_info[ms["title"]] = ms
            if ms.get("state") == "open":
                active[ms["title"]].append(issue)
            elif closed:
                archived[ms["title"]].append(issue)
            else:
                backlog.append(issue)       # 閉じた Milestone に残った未完了 Issue
        elif closed:
            other.append(issue)
        else:
            backlog.append(issue)
    for ms in milestones or []:
        if ms.get("state") == "open":
            ms_info.setdefault(ms["title"], ms)
            active.setdefault(ms["title"], [])
    return active, archived, ms_info, backlog, other


def _active_sections(active: dict, ms_info: dict, backlog: list) -> list[tuple[str, list, dict | None]]:
    """TASK.md と DEPENDENCIES.md の節（見出し, Issue 一覧, Milestone）を期限の近い順に返す。"""
    def due_key(title):
        due = ms_info[title].get("due_on")
        return (due is None, due or "", _natural(title))

    sections = []
    for title in sorted(active, key=due_key):
        due = _local_date(ms_info[title].get("due_on"))
        sections.append((f"{title}（期限 {due}）" if due else title, active[title], ms_info[title]))
    if backlog:
        sections.append(("Backlog（Milestone 未設定）", backlog, None))
    return sections


def _today(today: date | None) -> date:
    return today or datetime.now(TZ).date()


def render(issues: list[dict], style: str = "milestone", milestones: list[dict] | None = None,
           today: date | None = None, ctx: dict | None = None) -> tuple[str, str]:
    """Issue の一覧から (TASK.md, ARCHIVE.md) の本文を返す。

    ctx（任意）: effort_days, stale_days, forecast_days, pulls（Open な PR）, branches（Issue 番号 → 最終コミット日時）。
    ctx を渡したときだけ、完了見込みと「止まっている作業」を出す。
    """
    active, archived, ms_info, backlog, other = _group(issues, milestones)
    today = _today(today)
    by_num = {i["number"]: i for i in issues if _visible(i)}
    effort = (ctx or {}).get("effort_days")
    velocity = velocity_of(issues, today, effort, int(ctx.get("forecast_days", 14))) if ctx else None

    task = [GENERATED_NOTE, "", "# TASK", "", "依存関係の図: [DEPENDENCIES.md](DEPENDENCIES.md)", ""]
    if ctx:
        task += release_lines(ctx.get("release"))
        task += stale_lines(issues, style, today, ctx)
    before = 0.0
    for title, members, ms in _active_sections(active, ms_info, backlog):
        task += _section(title, members, style, _section_meta(members, ms, today, velocity, effort, before), by_num)
        if ms is not None:
            before += _remaining(members, effort)

    archive = [GENERATED_NOTE, "", "# ARCHIVE", ""]
    for title in sorted(archived, key=lambda t: (ms_info[t].get("closed_at") or "", _natural(t)), reverse=True):
        closed = _local_date(ms_info[title].get("closed_at"))
        archive += _section(f"{title} ({closed} 完了)" if closed else title, archived[title], style, [])
    if other:
        archive += _section("その他（Milestone なし）", other, style, [])

    return "\n".join(task).rstrip() + "\n", "\n".join(archive).rstrip() + "\n"


# ---------- 依存関係の図（DEPENDENCIES.md） ----------

DEP_LINE_RE = re.compile(r"^[ \t]*>?[ \t]*依存[ \t]*[:：](.*)$", re.M)
ISSUE_REF_RE = re.compile(r"(?<![\w/&])#(\d+)\b")
LABEL_MAX = 28

MERMAID_CLASSES = [
    "classDef done fill:#dafbe1,stroke:#1a7f37,color:#0f3d1c",
    "classDef doing fill:#fff8c5,stroke:#9a6700,color:#3d2e00",
    "classDef wait fill:#f6f8fa,stroke:#8c959f,stroke-dasharray:4 3,color:#57606a",
    "classDef ready fill:#ddf4ff,stroke:#0969da,color:#0a3069",
    "classDef ext fill:#ffffff,stroke:#8c959f,stroke-dasharray:2 2,color:#57606a",
    "classDef split fill:#fff1e5,stroke:#bc4c00,stroke-dasharray:4 3,color:#762c00",
]

DEPS_LEGEND = [
    "Open な Milestone（目標）ごとの依存関係です。閉じた Milestone は描きません。",
    "",
    "- 実線 `A --> B`：B は A の Sub-Issue（REQ → BD → DD → IMP の親子）",
    "- 点線 `A -.-> B`：B は A の完了待ち（GitHub の「blocked by」、または本文の `依存: #A`）",
    "- 色：緑＝完了（✓）／黄＝作業中（担当者あり）／灰の破線＝待ち（上流待ち、または親か依存先が未完了）"
    "／青＝着手できる／白の点線＝別の Milestone の Issue"
    "／橙の破線＝分け直し待ち（親は完了したが中身が仮のまま。start で確定して分け直す）、または規則に反する実装の仮 Issue",
    "- Sub-Issue と「blocked by」の付け外しだけでは再生成されません。次に Issue が変わったとき"
    "（ラベル・担当・本文など）か、毎日の定期実行で反映されます。",
]


def parent_of(issue: dict) -> int | None:
    return issue.get("parent_number")


def blockers_of(issue: dict) -> list[int]:
    """この Issue が完了を待つ Issue の番号（GitHub の blocked by ＋ 本文の「依存: #N」。親は除く）。"""
    nums = set(issue.get("blocked_by") or [])
    for m in DEP_LINE_RE.finditer(issue.get("body") or ""):
        nums.update(int(n) for n in ISSUE_REF_RE.findall(m.group(1)))
    nums.discard(issue["number"])
    nums.discard(parent_of(issue))
    return sorted(nums)


def merge_relations(issues: list[dict], relations: dict[int, dict]) -> None:
    """API で取った親子と blocked by を Issue に書き込む（parent_number, blocked_by）。"""
    for issue in issues:
        r = relations.get(issue["number"], {})
        issue["parent_number"] = r.get("parent")
        issue["blocked_by"] = list(r.get("blocked_by", []))


def _edges(by_num: dict[int, dict]) -> list[tuple[int, int, str]]:
    """(元, 先, 種類) の一覧。種類は sub（親 → 子）か dep（待たれる側 → 待つ側）。"""
    edges = set()
    for num, issue in by_num.items():
        p = parent_of(issue)
        if p in by_num:
            edges.add((p, num, "sub"))
        for b in blockers_of(issue):
            if b in by_num:
                edges.add((b, num, "dep"))
    return sorted(edges)


def find_cycles(issues: list[dict]) -> list[list[int]]:
    """親子と依存をたどって循環を探す。各循環は最小の番号から始まる番号の列。"""
    by_num = {i["number"]: i for i in issues if _visible(i)}
    succ: dict[int, list[int]] = defaultdict(list)
    for a, b, _ in _edges(by_num):
        succ[a].append(b)
    found: set[tuple[int, ...]] = set()
    color: dict[int, int] = {}       # 0/なし=未訪問, 1=スタック上, 2=完了
    for start in sorted(by_num):
        if color.get(start):
            continue
        stack = [(start, iter(succ[start]))]
        path = [start]
        color[start] = 1
        while stack:
            node, it = stack[-1]
            nxt = next(it, None)
            if nxt is None:
                stack.pop()
                path.pop()
                color[node] = 2
                continue
            if color.get(nxt) == 1:
                cyc = path[path.index(nxt):]
                k = cyc.index(min(cyc))
                found.add(tuple(cyc[k:] + cyc[:k]))
            elif not color.get(nxt):
                color[nxt] = 1
                path.append(nxt)
                stack.append((nxt, iter(succ[nxt])))
    return [list(c) for c in sorted(found)]


def _label_text(text: str) -> str:
    """Mermaid のラベルを壊す文字を置き換え、長いタイトルを切る。"""
    text = " ".join(text.split())
    for a, b in (('"', "'"), ("#", "＃"), ("<", "＜"), (">", "＞"), ("`", "'")):
        text = text.replace(a, b)
    return text if len(text) <= LABEL_MAX else text[:LABEL_MAX - 1] + "…"


def _node_class(issue: dict, by_num: dict[int, dict]) -> str:
    if issue["state"] == "closed":
        return "done"
    if wait_note(issue, by_num) in ("分け直し待ち", IMP_PLACEHOLDER_NOTE):
        return "split"
    waits_for = [parent_of(issue), *blockers_of(issue)]
    waiting = UPSTREAM_WAIT in _labels(issue) or any(
        n in by_num and by_num[n]["state"] == "open" for n in waits_for)
    if waiting:
        return "wait"
    return "doing" if issue.get("assignees") else "ready"


def _node(issue: dict, by_num: dict[int, dict], style: str, external: str | None = None) -> str:
    done = issue["state"] == "closed"
    lines = [f"{'✓ ' if done else ''}{task_id(issue, style)} · {phase_of(issue)}",
             _label_text(TITLE_PREFIX_RE.sub("", issue["title"]).strip())]
    if not done and issue.get("assignees"):
        lines.append(" ".join(f"@{a['login']}" for a in issue["assignees"]))
    note = wait_note(issue, by_num)
    if note == "分け直し待ち":
        lines.append("⚑ 分け直し待ち")
    elif note == IMP_PLACEHOLDER_NOTE:
        lines.append("⚠ 実装の仮 Issue")
    if external is not None:
        lines.append(f"→ {_label_text(external)}")
    cls = "ext" if external is not None else _node_class(issue, by_num)
    return f'  i{issue["number"]}["{"<br/>".join(lines)}"]:::{cls}'


def _mermaid(members: list[dict], by_num: dict[int, dict], edges, style: str) -> list[str]:
    inside = {i["number"] for i in members}
    used = [(a, b, kind) for a, b, kind in edges if a in inside or b in inside]
    outside = sorted({n for a, b, _ in used for n in (a, b)} - inside,
                     key=lambda n: _sort_key(by_num[n]))
    out = ["flowchart LR", *[f"  {c}" for c in MERMAID_CLASSES]]
    out += [_node(i, by_num, style) for i in sorted(members, key=_sort_key)]
    for n in outside:
        ms = by_num[n].get("milestone")
        out.append(_node(by_num[n], by_num, style, external=ms["title"] if ms else "Milestone なし"))
    out += [f"  i{a} {'-->' if kind == 'sub' else '-.->'} i{b}" for a, b, kind in used]
    return out


def render_deps(issues: list[dict], style: str = "milestone", milestones: list[dict] | None = None,
                today: date | None = None) -> str:
    """Issue の一覧（parent_number / blocked_by / body 付き）から DEPENDENCIES.md の本文を返す。"""
    active, _, ms_info, backlog, _ = _group(issues, milestones)
    today = _today(today)
    by_num = {i["number"]: i for i in issues if _visible(i)}
    edges = _edges(by_num)

    out = [GENERATED_NOTE, "", "# 依存関係", "", *DEPS_LEGEND, ""]
    cycles = find_cycles(issues)
    if cycles:
        out += ["## ⚠ 循環している依存", "",
                "次の Issue は互いの完了を待っていて、どれにも着手できません。親子か「依存」を見直してください。", ""]
        for cyc in cycles:
            ids = [task_id(by_num[n], style) for n in cyc]
            out.append(f"- {' → '.join(ids + ids[:1])}")
        out.append("")

    sections = _active_sections(active, ms_info, backlog)
    if not sections:
        out += ["未完了の Issue はありません。", ""]
    for title, members, ms in sections:
        out += [f"## {title}", "", *_section_meta(members, ms, today)]
        if members:
            out += ["```mermaid", *_mermaid(members, by_num, edges, style), "```", ""]
    return "\n".join(out).rstrip() + "\n"


def load_config(path: str = ".testfirst-waterfall.json") -> dict:
    """リポジトリの設定から、生成に使う値を読む（なければ既定値）。"""
    try:
        cfg = json.loads(Path(path).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        cfg = {}
    return {
        "style": "number" if cfg.get("task_id_style") == "number" else "milestone",
        "effort_days": {**DEFAULT_EFFORT, **(cfg.get("effort_days") or {})},
        "stale_days": int(cfg.get("stale_days", 3)),
        "forecast_days": int(cfg.get("forecast_days", 14)),
    }


def load_style(path: str = ".testfirst-waterfall.json") -> str:
    """リポジトリの設定から task_id_style を読む（なければ旧方式 milestone）。"""
    return load_config(path)["style"]


# ---------- 入出力 ----------

def _next_link(header: str) -> str | None:
    m = re.search(r'<([^>]+)>;\s*rel="next"', header or "")
    return m.group(1) if m else None


def _get_page(url: str, token: str) -> tuple[list, str | None]:
    """REST の1ページを取り、(項目, 次のページの URL) を返す。"""
    req = urllib.request.Request(url, headers={
        "Authorization": f"Bearer {token}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
    })
    with urllib.request.urlopen(req) as res:
        return json.load(res), _next_link(res.headers.get("Link"))


def _get_all(path: str, token: str) -> list:
    url: str | None = f"{os.environ.get('GITHUB_API_URL', 'https://api.github.com')}{path}"
    items: list = []
    while url:
        page, url = _get_page(url, token)
        items.extend(page)
    return items


def fetch_issues(repo: str, token: str) -> list[dict]:
    return _get_all(f"/repos/{repo}/issues?state=all&per_page=100", token)


def fetch_pulls(repo: str, token: str) -> list[dict]:
    """Open な PR（止まっている作業の判定に使う）。"""
    return _get_all(f"/repos/{repo}/pulls?state=open&per_page=100", token)


BRANCHES_QUERY = """
query($owner: String!, $name: String!, $after: String) {
  repository(owner: $owner, name: $name) {
    refs(refPrefix: "refs/heads/feature/", first: 100, after: $after) {
      pageInfo { hasNextPage endCursor }
      nodes { name target { ... on Commit { committedDate } } }
    }
  }
}"""


def fetch_branch_activity(repo: str, token: str) -> dict[int, str]:
    """feature ブランチの最終コミット日時を、ブランチ名のタスクIDから Issue 番号ごとにまとめる。"""
    owner, name = repo.split("/", 1)
    found: dict[int, str] = {}
    after = None
    try:
        while True:
            page = _graphql(BRANCHES_QUERY, {"owner": owner, "name": name, "after": after}, token)
            refs = page["repository"]["refs"]
            for node in refs["nodes"]:
                m = BRANCH_ID_RE.match("feature/" + node["name"])
                when = (node.get("target") or {}).get("committedDate")
                if m and when:
                    n = int(m.group(1))
                    found[n] = max(found.get(n, when), when)
            if not refs["pageInfo"]["hasNextPage"]:
                return found
            after = refs["pageInfo"]["endCursor"]
    except Exception as e:   # noqa: BLE001  警告の材料なので、失敗しても生成は止めない
        print(f"::warning::ブランチの最終コミットを取得できませんでした: {e}", file=sys.stderr)
        return {}


def fetch_release_status(repo: str, token: str) -> dict | None:
    """前回のリリースのタグ（なければ main）と develop の差。取れなければ None（警告だけ出す）。"""
    api = os.environ.get("GITHUB_API_URL", "https://api.github.com")
    tag = None
    try:
        try:
            latest, _ = _get_page(f"{api}/repos/{repo}/releases/latest", token)
            tag = latest.get("tag_name")
        except urllib.error.HTTPError as e:
            if e.code != 404:
                raise
        base = tag or "main"
        cmp, _ = _get_page(f"{api}/repos/{repo}/compare/{base}...develop?per_page=1", token)
        status = release_status_from_compare(cmp, base, tag)
        # 比較の API はコミットを250件までしか返さないので、PR の数はマージ済みの PR の一覧から数える
        pulls = _get_all(f"/repos/{repo}/pulls?state=closed&base=develop&per_page=100", token)
        status["merged_prs"] = count_merged_prs(pulls, latest.get("published_at") if tag else None)
        return status
    except Exception as e:   # noqa: BLE001  表示の補助なので、失敗しても生成は止めない
        print(f"::warning::リリースとの差を取得できませんでした: {e}", file=sys.stderr)
        return None


def fetch_milestones(repo: str, token: str) -> list[dict]:
    """Open な Milestone の一覧（Issue が1件もない Milestone も節にするため）。"""
    return _get_all(f"/repos/{repo}/milestones?state=open&per_page=100", token)


RELATIONS_QUERY = """
query($owner: String!, $name: String!, $after: String) {
  repository(owner: $owner, name: $name) {
    issues(first: 100, after: $after, states: [OPEN, CLOSED]) {
      pageInfo { hasNextPage endCursor }
      nodes {
        number
        parent { number repository { nameWithOwner } }
        %s
      }
    }
  }
}"""
BLOCKED_BY_FIELD = "blockedBy(first: 50) { nodes { number repository { nameWithOwner } } }"


def _graphql(query: str, variables: dict, token: str) -> dict:
    api = os.environ.get("GITHUB_API_URL", "https://api.github.com")
    url = os.environ.get("GITHUB_GRAPHQL_URL", f"{api}/graphql")
    req = urllib.request.Request(url, data=json.dumps({"query": query, "variables": variables}).encode(),
                                 headers={"Authorization": f"Bearer {token}",
                                          "Content-Type": "application/json"})
    with urllib.request.urlopen(req) as res:
        data = json.load(res)
    if data.get("errors"):
        raise RuntimeError("; ".join(e.get("message", "?") for e in data["errors"]))
    return data["data"]


def fetch_relations(repo: str, token: str) -> dict[int, dict]:
    """GraphQL で各 Issue の親（Sub-Issue）と blocked by を取る。同じリポジトリの Issue だけを使う。

    取れなかった場合（古い GitHub Enterprise など）は警告を出し、取れた範囲で続ける。
    blocked by が使えなければ親子だけを取り、本文の「依存: #N」で補う。
    """
    owner, name = repo.split("/", 1)
    for field in (BLOCKED_BY_FIELD, ""):
        relations: dict[int, dict] = {}
        after = None
        try:
            while True:
                data = _graphql(RELATIONS_QUERY % field, {"owner": owner, "name": name, "after": after}, token)
                page = data["repository"]["issues"]
                for node in page["nodes"]:
                    parent = node.get("parent")
                    blocked = (node.get("blockedBy") or {}).get("nodes") or []
                    relations[node["number"]] = {
                        "parent": parent["number"] if parent and parent["repository"]["nameWithOwner"] == repo else None,
                        "blocked_by": sorted(b["number"] for b in blocked
                                             if b["repository"]["nameWithOwner"] == repo),
                    }
                if not page["pageInfo"]["hasNextPage"]:
                    return relations
                after = page["pageInfo"]["endCursor"]
        except Exception as e:   # noqa: BLE001  図は補助なので、失敗しても TASK.md の生成は止めない
            what = "blocked by" if field else "親子（Sub-Issue）"
            print(f"::warning::{what} を取得できませんでした: {e}", file=sys.stderr)
    return {}


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--out", default="docs", help="出力先ディレクトリ（既定: docs）")
    p.add_argument("--input", help="Issue 一覧の JSON ファイル（API を呼ばずに生成）")
    args = p.parse_args(argv)

    cfg = load_config()
    ctx = {k: cfg[k] for k in ("effort_days", "stale_days", "forecast_days")}
    ctx.update(pulls=[], branches={})
    milestones: list[dict] = []
    if args.input:
        issues = json.loads(Path(args.input).read_text(encoding="utf-8"))
    else:
        repo, token = os.environ.get("GITHUB_REPOSITORY"), os.environ.get("GITHUB_TOKEN")
        if not repo or not token:
            print("GITHUB_REPOSITORY と GITHUB_TOKEN を設定してください", file=sys.stderr)
            return 2
        issues = fetch_issues(repo, token)
        milestones = fetch_milestones(repo, token)
        merge_relations(issues, fetch_relations(repo, token))
        ctx["pulls"] = fetch_pulls(repo, token)
        ctx["branches"] = fetch_branch_activity(repo, token)
        ctx["release"] = fetch_release_status(repo, token)

    style = cfg["style"]
    task, archive = render(issues, style, milestones, ctx=ctx)
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    (out / "TASK.md").write_text(task, encoding="utf-8")
    (out / "ARCHIVE.md").write_text(archive, encoding="utf-8")
    (out / "DEPENDENCIES.md").write_text(render_deps(issues, style, milestones), encoding="utf-8")
    print(f"wrote TASK.md, ARCHIVE.md and DEPENDENCIES.md in {out} from {len(issues)} items")
    return 0


if __name__ == "__main__":
    sys.exit(main())
