#!/usr/bin/env python3
"""Issue と Milestone（目標）の状態を読み、紐付けの点検と「次に着手する Issue」の判定を行う。

読み取り専用。GitHub は gh CLI で読む（リポジトリ内で実行する）。何も書き換えない。

サブコマンド:
  scan                    紐付けの点検（triage 用）
      - Milestone のない Open な Issue / 閉じた Milestone に残った Open な Issue /
        Milestone の「対象の工程」に合わない Issue を見つけ、付け先の候補を出す
      - Issue のない Milestone、「対象の工程」が未記入の Milestone、期限切れ、全件完了を報告する
  scope <Milestone>       Milestone の範囲の点検（plan 用）
      - 迷いのない付け替え（工程がこの目標の範囲にだけ入る Issue）
      - 範囲の重複（要判断）：工程がこの目標とほかの目標の両方の範囲に入る Open な Issue
      - ほかの目標で完了済みの Issue（起票し直さない根拠）と、この目標の Issue
  split-check <番号>      分け直しの検査（REQ / BD / DD の finish のゲート）。問題があれば exit 1
      - 子（次の工程の Sub-Issue）があり、どれも仮のまま（本文に「完了後に確定」）でない
      - DD の子の実装は、テストリストか外側のテストを持つ。10項目を超えるもの、順序（依存）がないものは警告
  next <Milestone>        Milestone を進めるための状況（achieve 用）
      - 着手できる Issue（既定は要件の木ごとに縦に。設定 achieve_order が phase なら工程の上流から横に）、
        作業中、PR の判断待ち、人の判断（decision）、人の作業（ops）、待ち（上流・依存）、
        完了条件と Issue の対応、完了数、残りの見積もり

  共通オプション: --json（機械向けの出力）

<Milestone> は番号・名前・URL（…/milestone/7）のどれでもよい。
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
from datetime import date, datetime
from pathlib import Path
from zoneinfo import ZoneInfo

PHASES = ["REQ", "BD", "DD", "IMP", "ST"]
TZ = ZoneInfo("Asia/Tokyo")
UPSTREAM_WAIT = "blocked-by-upstream"
REVIEW_BATCH = "review-batch"   # achieve の自律実行のあとに人が行う「まとめレビュー」の Issue
OPS = "ops"                     # 人が行う作業（AI は着手しない）
DECISION = "decision"           # 人の判断待ち（AI は着手しない。待つ Issue の依存にする）
PLACEHOLDER_RE = re.compile(r"完了後に(?:内容を)?確定")   # plan が作る仮 Issue の本文の印
TEST_ITEM_RE = re.compile(r"^\s*[-*]\s*\[[ xX]\]\s*\S", re.M)
MAX_TEST_ITEMS = 10
NEXT_PHASE = {"REQ": "BD", "BD": "DD", "DD": "IMP"}
DEFAULT_EFFORT = {"小": 0.5, "中": 1, "大": 2}

PHASE_WORDS = [  # 長い語から先に照合する
    ("基本設計", ["BD"]), ("詳細設計", ["DD"]), ("要件定義", ["REQ"]), ("要件", ["REQ"]),
    ("総合テスト", ["ST"]), ("システムテスト", ["ST"]), ("リリース", ["ST"]),
    ("実装", ["IMP"]), ("設計", ["BD", "DD"]),
]
PHASE_CODE_RE = re.compile(r"(?<![A-Za-z])(REQ|BD|DD|IMP|ST)(?![A-Za-z])")
RANGE_RE = re.compile(r"[〜～~→]|から")
DEP_LINE_RE = re.compile(r"^[ \t]*>?[ \t]*依存[ \t]*[:：](.*)$", re.M)
SIZE_RE = re.compile(r"規模[ \t]*[:：][ \t]*([小中大])")
ISSUE_REF_RE = re.compile(r"(?<![\w/&])#(\d+)\b")
CLOSES_RE = re.compile(r"(?i)\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s+#(\d+)")
BRANCH_ID_RE = re.compile(r"^feature/(?:T|R\d+|BL)-(\d{4})")


# ---------- 解析（純粋な関数。テストの対象） ----------

def phase_of(issue: dict) -> str | None:
    for label in issue.get("labels", []):
        name = label["name"] if isinstance(label, dict) else label
        if name.startswith("phase:"):
            code = name.split(":", 1)[1].upper()
            if code in PHASES:
                return code
    return None


def _mentions(text: str) -> list[tuple[int, int, list[str]]]:
    """文中の工程の言及を (始まり, 終わり, 工程) の列で返す。"""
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


def _phases_in(text: str) -> list[str]:
    """工程の言及を集める。「要件定義〜詳細設計」のような範囲は間の工程も含める。"""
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
    """Milestone の「対象の工程」。(工程の一覧, 根拠)。決められなければ (None, 理由)。"""
    desc = ms.get("description") or ""
    m = re.search(r"^#+\s*対象の工程\s*$(.*?)(?=^#+\s|\Z)", desc, re.M | re.S)
    if m:
        body = re.sub(r"<!--.*?-->", "", m.group(1), flags=re.S)
        phases = _phases_in(body)
        if phases:
            return phases, "説明の「対象の工程」"
    title = ms.get("title", "")
    phases = _phases_in(title)
    if phases:
        if "完了" in title:   # 「設計を完了させる」= 設計までの工程をすべて終える
            phases = PHASES[:max(PHASES.index(p) for p in phases) + 1]
        return phases, "タイトルからの推定（説明に「対象の工程」を書くと確定する）"
    return None, "「対象の工程」が未記入"


def blockers_of(issue: dict) -> list[int]:
    nums = set(issue.get("blocked_by") or [])
    for m in DEP_LINE_RE.finditer(issue.get("body") or ""):
        nums.update(int(n) for n in ISSUE_REF_RE.findall(m.group(1)))
    nums.discard(issue["number"])
    nums.discard(issue.get("parent_number"))
    return sorted(nums)


def size_of(issue: dict) -> str:
    m = SIZE_RE.search(issue.get("body") or "")
    return m.group(1) if m else "中"


def task_id(issue: dict, style: str) -> str:
    if style == "number":
        return f"T-{issue['number']:04d}"
    ms = issue.get("milestone")
    rel = ms["title"] if ms and re.fullmatch(r"R\d+", ms["title"]) else "BL"
    return f"{rel}-{issue['number']:04d}"


def _local_date(iso: str | None) -> date | None:
    if not iso:
        return None
    return datetime.fromisoformat(iso.replace("Z", "+00:00")).astimezone(TZ).date()


def _labels(issue: dict) -> set[str]:
    return {(x["name"] if isinstance(x, dict) else x) for x in issue.get("labels", [])}


def _is_open_issue(i: dict) -> bool:
    return "pull_request" not in i and i["state"] == "open"


def _root_of(issue: dict, by_num: dict[int, dict]) -> int:
    seen = set()
    cur = issue
    while cur.get("parent_number") in by_num and cur["number"] not in seen:
        seen.add(cur["number"])
        cur = by_num[cur["parent_number"]]
    return cur["number"]


def scan(data: dict, today: date) -> dict:
    """紐付けの点検。proposals（Issue ごとの付け先の候補）と milestones（Milestone ごとの所見）を返す。"""
    style = data.get("style", "milestone")
    milestones = data["milestones"]
    issues = [i for i in data["issues"] if "pull_request" not in i and REVIEW_BATCH not in _labels(i)]
    by_num = {i["number"]: i for i in issues}
    ms_by_title = {m["title"]: m for m in milestones}
    open_ms = [m for m in milestones if m["state"] == "open"]
    scopes = {m["title"]: scope_of(m) for m in milestones}

    def covers(title: str, phase: str | None) -> bool | None:
        sc = scopes[title][0]
        if sc is None or phase is None:
            return None          # 判定できない
        return phase in sc

    # 木（根の REQ）ごとに、その木の Issue が入っている Open な Milestone
    tree_ms: dict[int, set[str]] = {}
    for i in issues:
        if i.get("milestone") and i["milestone"]["title"] in ms_by_title \
                and ms_by_title[i["milestone"]["title"]]["state"] == "open":
            tree_ms.setdefault(_root_of(i, by_num), set()).add(i["milestone"]["title"])

    proposals = []
    for i in sorted((i for i in issues if i["state"] == "open"), key=lambda x: x["number"]):
        phase = phase_of(i)
        cur = i.get("milestone")
        cur_title = cur["title"] if cur else None
        cur_ms = ms_by_title.get(cur_title) if cur_title else None
        human = {OPS: "人の作業（ops）", DECISION: "人の判断（decision）"}
        kind = next((human[k] for k in (OPS, DECISION) if k in _labels(i)), None)
        if kind:
            if cur_ms is None or cur_ms["state"] != "open":
                proposals.append({
                    "number": i["number"], "task_id": task_id(i, style), "phase": None, "title": i["title"],
                    "current": cur_title, "problem": "Milestone なし" if cur_title is None else "閉じた Milestone に残っている",
                    "target": None, "alternatives": [],
                    "reason": f"{kind}は工程を持たないので、付け先を規則で決められない。待っている Issue と同じ目標を手で選ぶ",
                    "warning": ""})
            continue
        if cur_title is None:
            problem = "Milestone なし"
        elif cur_ms is None or cur_ms["state"] != "open":
            problem = "閉じた Milestone に残っている"
        elif covers(cur_title, phase) is False:
            problem = f"「{cur_title}」の対象の工程（{'・'.join(scopes[cur_title][0])}）に {phase} が含まれない"
        elif scopes[cur_title][0] is None and any(covers(m["title"], phase) for m in open_ms):
            problem = f"「{cur_title}」に対象の工程がなく、{phase} を対象にする目標がほかにある"
        else:
            continue

        candidates = [m for m in open_ms if covers(m["title"], phase) and m["title"] != cur_title]
        target, reason, alternatives = None, "", []
        parent = by_num.get(i.get("parent_number"))
        parent_ms = parent.get("milestone", {}) if parent else None
        parent_title = parent_ms["title"] if parent_ms else None
        tree = tree_ms.get(_root_of(i, by_num), set()) - {cur_title}
        in_tree = [m for m in candidates if m["title"] in tree]
        if parent_title and any(m["title"] == parent_title for m in candidates):
            target, reason = parent_title, f"親 #{parent['number']} の目標で、{phase} を対象にしている"
        elif len(in_tree) == 1:
            target, reason = in_tree[0]["title"], f"同じ要件の木の Issue が入っていて、{phase} を対象にしている"
        elif len(candidates) == 1:
            target, reason = candidates[0]["title"], f"{phase} を対象にする Open な目標はこれだけ"
        elif candidates:
            ranked = sorted(in_tree or candidates,
                            key=lambda m: (m.get("due_on") is None, m.get("due_on") or "", m["title"]))
            target = ranked[0]["title"]
            reason = f"{phase} を対象にする目標が複数あり、期限の近いものを仮に選んだ（要確認）"
            alternatives = [m["title"] for m in candidates if m["title"] != target]
        elif phase is None:
            reason = "ラベル phase:* がないため判定できない（先にラベルを付ける）"
        else:
            reason = f"{phase} を対象にする Open な目標がない（目標を作るか、既存の目標の「対象の工程」に追記する）"

        warn = ""
        if style != "number" and target and (i.get("assignees") or [])[:1]:
            warn = "旧方式のタスクIDのため、着手済みの Issue を付け替えると ID が変わる"
        proposals.append({
            "number": i["number"], "task_id": task_id(i, style), "phase": phase, "title": i["title"],
            "current": cur_title, "problem": problem, "target": target, "reason": reason,
            "alternatives": alternatives, "warning": warn,
        })

    imp_placeholders = []
    for i in sorted(issues, key=lambda x: x["number"]):
        if i["state"] == "open" and phase_of(i) == "IMP" and (
                UPSTREAM_WAIT in _labels(i) or PLACEHOLDER_RE.search(i.get("body") or "")):
            imp_placeholders.append({"number": i["number"], "task_id": task_id(i, style), "title": i["title"],
                                     "parent": i.get("parent_number"),
                                     "milestone": (i.get("milestone") or {}).get("title")})

    findings = []
    for m in sorted(open_ms, key=lambda m: (m.get("due_on") is None, m.get("due_on") or "", m["title"])):
        members = [i for i in issues if i.get("milestone") and i["milestone"]["title"] == m["title"]
                   and i.get("state_reason") != "not_planned"]
        open_n = sum(1 for i in members if i["state"] == "open")
        notes = []
        sc, why = scopes[m["title"]]
        if any(p["milestone"] == m["title"] for p in imp_placeholders):
            notes.append("実装の仮 Issue がある（規則違反。not planned で閉じる）")
        if sc is None:
            notes.append("対象の工程が未記入（plan の手順1で、テンプレートに沿って説明を書く）")
        elif "推定" in why:
            notes.append(f"対象の工程を {'・'.join(sc)} と推定（説明に書いて確定させる）")
        if not members:
            notes.append("Issue がない（plan で分解する）")
        elif open_n == 0:
            notes.append("すべて完了（完了条件を確かめてクローズ。リリースを伴うなら release）")
        due = _local_date(m.get("due_on"))
        if due and due < today and open_n:
            notes.append(f"期限 {due} を過ぎている（未完了 {open_n} 件）")
        if sc:
            for other in open_ms:
                osc = scopes[other["title"]][0]
                common = [p for p in PHASES if osc and p in sc and p in osc]
                if other["title"] != m["title"] and common:
                    notes.append(f"「{other['title']}」と対象の工程（{'・'.join(common)}）が重なる"
                                 "（plan で範囲の重複を確認する）")
        findings.append({"title": m["title"], "number": m.get("number"), "due": str(due) if due else None,
                         "scope": sc, "scope_source": why, "issues": len(members), "open": open_n,
                         "notes": notes})
    kinds = {OPS, DECISION, REVIEW_BATCH, "maintenance"}
    no_kind = [{"number": i["number"], "task_id": task_id(i, style), "title": i["title"],
                "milestone": (i.get("milestone") or {}).get("title")}
               for i in sorted(data["issues"], key=lambda x: x["number"])
               if "pull_request" not in i and i["state"] == "open" and phase_of(i) is None
               and not (kinds & _labels(i))]
    return {"proposals": proposals, "milestones": findings, "imp_placeholders": imp_placeholders,
            "no_kind": no_kind}


CRITERIA_ITEM_RE = re.compile(r"^\s*[-*]\s+(?:\[[ xX]\]\s*)?(.+?)\s*$", re.M)


def criteria_of(ms: dict, by_num: dict[int, dict]) -> list[dict]:
    """Milestone の説明の「完了条件」の各項目と、対応する Issue（項目の「→ #N, #M」）。

    status: 対応なし（どの Issue にも落ちていない）／未完了／満たした見込み（対応する Issue がすべて完了）
    """
    desc = re.sub(r"<!--.*?-->", "", ms.get("description") or "", flags=re.S)
    m = re.search(r"^(#+)\s*完了条件[^\n]*$", desc, re.M)
    if not m:
        return []
    rest = desc[m.end():]
    end = re.search(rf"^#{{1,{len(m.group(1))}}}\s", rest, re.M)
    body = rest[:end.start()] if end else rest
    items = CRITERIA_ITEM_RE.findall(body)
    if not items:   # 箇条書きでなく文で書かれていれば、空でない行をそれぞれ1項目とする
        items = [ln.strip() for ln in body.splitlines() if ln.strip() and not ln.strip().startswith("<!--")]
    out = []
    for item in items:
        text, _, refs = item.partition("→")
        nums = [int(n) for n in ISSUE_REF_RE.findall(refs)]
        live = [n for n in nums if n in by_num and by_num[n].get("state_reason") != "not_planned"]
        if not live:
            status = "対応なし"
        elif all(by_num[n]["state"] == "closed" for n in live):
            status = "満たした見込み"
        else:
            status = "未完了"
        out.append({"text": text.strip(), "issues": nums, "status": status})
    return out


def _format_criteria(criteria: list[dict]) -> list[str]:
    if not criteria:
        return ["- 完了条件が説明に書かれていません（plan の手順1で書く）。", ""]
    out = [f"- [{'x' if c['status'] == '満たした見込み' else ' '}] {c['text']}"
           + (f" → {', '.join('#' + str(n) for n in c['issues'])}" if c["issues"] else "")
           + f"（{c['status']}）" for c in criteria]
    missing = [c["text"] for c in criteria if c["status"] == "対応なし"]
    if missing:
        out += ["", "対応のない完了条件：" + "".join(f"「{m}」" for m in missing)
                + "。plan で、開発の Issue・人の作業（ops）・人の判断（decision）のどれかに落とし、"
                "説明の項目の末尾に「→ #番号」を書く。"]
    return out + [""]


def scope_check(data: dict, spec: str, today: date) -> dict:
    """目標 spec の範囲の点検。plan が起票の前に使う。

    moves:          工程がこの目標の範囲にだけ入る Open な Issue（迷わず付け替えてよい）
    overlaps:       工程がこの目標とほかの目標の両方の範囲に入る Open な Issue（移すか残すかを決める）
    done_elsewhere: ほかの目標（または Milestone なし）で完了した、この目標の工程の Issue（起票し直さない）
    members:        この目標の Issue
    """
    style = data.get("style", "milestone")
    ms = resolve_milestone(spec, data["milestones"])
    title = ms["title"]
    scope, why = scope_of(ms)
    issues = [i for i in data["issues"] if "pull_request" not in i and REVIEW_BATCH not in _labels(i)
              and i.get("state_reason") != "not_planned"]
    proposals = {p["number"]: p for p in scan(data, today)["proposals"]}

    def row(i, **extra):
        cur = i.get("milestone")
        return {"number": i["number"], "task_id": task_id(i, style), "phase": phase_of(i), "title": i["title"],
                "state": i["state"], "current": cur["title"] if cur else None,
                "parent": i.get("parent_number"), **extra}

    members = [row(i) for i in sorted(issues, key=lambda x: x["number"])
               if i.get("milestone") and i["milestone"]["title"] == title]
    moves, overlaps, done_elsewhere = [], [], []
    for i in sorted(issues, key=lambda x: x["number"]):
        cur = i.get("milestone")
        if cur and cur["title"] == title:
            continue
        phase = phase_of(i)
        if scope is None or phase not in scope:
            continue
        if i["state"] != "open":
            done_elsewhere.append(row(i))
            continue
        p = proposals.get(i["number"])
        if p and p["target"] == title and not p["alternatives"]:
            moves.append(row(i, reason=p["reason"]))
        elif p:
            others = [t for t in [p["target"], *p["alternatives"]] if t and t != title]
            if others or p["target"] is None:
                overlaps.append(row(i, other=others, reason=p["problem"]))
        elif cur:
            overlaps.append(row(i, other=[cur["title"]], reason=f"「{cur['title']}」の範囲にも入っている"))
    all_by_num = {i["number"]: i for i in data["issues"] if "pull_request" not in i}
    return {"milestone": {"number": ms.get("number"), "title": title, "scope": scope, "scope_source": why},
            "moves": moves, "overlaps": overlaps, "done_elsewhere": done_elsewhere, "members": members,
            "criteria": criteria_of(ms, all_by_num)}


BULLET_RE = re.compile(r"^\s*[-*]\s+\S", re.M)


def _test_items(body: str, heading: str = "テストリスト", pattern: re.Pattern = TEST_ITEM_RE) -> int:
    """見出し heading の下（同じか上の階層の次の見出しまで。小見出しは含む）の項目の数。"""
    m = re.search(rf"^(#+)\s*{heading}[^\n]*$", body or "", re.M)
    if not m:
        return 0
    rest = body[m.end():]
    end = re.search(rf"^#{{1,{len(m.group(1))}}}\s", rest, re.M)
    return len(pattern.findall(rest[:end.start()] if end else rest))


def split_check(data: dict, number: int) -> dict:
    """REQ / BD / DD の Issue について、子（次の工程）が分け直し済みかを確かめる。"""
    style = data.get("style", "milestone")
    issues = [i for i in data["issues"] if "pull_request" not in i]
    by_num = {i["number"]: i for i in issues}
    if number not in by_num:
        raise SystemExit(f"Issue #{number} が見つかりません。")
    parent = by_num[number]
    phase = phase_of(parent)
    want = NEXT_PHASE.get(phase or "")
    res = {"number": number, "task_id": task_id(parent, style), "phase": phase, "child_phase": want,
           "children": [], "errors": [], "warnings": []}
    if not want:
        res["errors"].append(f"#{number}（{phase or '工程なし'}）は子を持たない工程です。split-check は REQ / BD / DD に使います。")
        return res
    kids = [i for i in issues if i.get("parent_number") == number and i.get("state_reason") != "not_planned"]
    res["children"] = [{"number": k["number"], "task_id": task_id(k, style), "phase": phase_of(k),
                        "title": k["title"], "tests": _test_items(k.get("body") or "")} for k in kids]
    if not any(phase_of(k) == want for k in kids):
        res["errors"].append(f"子の {want} Issue がありません。この {phase} の成果物の単位ごとに起票してください。")
    for k in sorted(kids, key=lambda x: x["number"]):
        kp = phase_of(k)
        if kp != want:
            res["warnings"].append(f"#{k['number']} の工程が {kp or '未設定'} です（{phase} の子は {want}）。")
            continue
        if PLACEHOLDER_RE.search(k.get("body") or ""):
            res["errors"].append(
                f"#{k['number']} は仮のままです（本文に「完了後に確定」が残っている）。この {phase} の成果物から"
                f"中身を書き、単位ごとに分けてください（1つ目の単位に書き直し、残りは新しく起票）。")
            continue
        if want == "IMP":
            n = _test_items(k.get("body") or "")
            outer = _test_items(k.get("body") or "", "外側のテスト", BULLET_RE)
            if n == 0 and outer == 0:
                res["errors"].append(f"#{k['number']} にテストリストも外側のテストもありません。"
                                     "詳細設計のテストリストから書き写すか、pending を外す外側のテストを挙げてください。")
            elif n > MAX_TEST_ITEMS:
                res["warnings"].append(f"#{k['number']} のテストリストが {n} 項目あります（目安は {MAX_TEST_ITEMS} 項目以内）。"
                                       "半日〜1日で終わらないなら分けてください。")
    imps = [k for k in kids if phase_of(k) == "IMP"]
    if want == "IMP" and len(imps) > 1:
        nums = {k["number"] for k in imps}
        ordered = any(set(blockers_of(k)) & nums for k in imps)
        if not ordered:
            res["warnings"].append("実装の Issue どうしに順序（依存）が1つもありません。順序があるなら、"
                                   "blocked by と本文の「依存: #N」に書いてください（なければこのままでよい）。")
    return res


def resolve_milestone(spec: str, milestones: list[dict]) -> dict:
    spec = spec.strip()
    m = re.search(r"/milestone/(\d+)", spec) or re.fullmatch(r"#?(\d+)", spec)
    if m:
        hits = [x for x in milestones if x.get("number") == int(m.group(1))]
    else:
        hits = [x for x in milestones if x["title"] == spec] or \
               [x for x in milestones if spec in x["title"]]
    if len(hits) != 1:
        names = ", ".join(f"#{x.get('number')} {x['title']}" for x in milestones if x["state"] == "open")
        raise SystemExit(f"Milestone「{spec}」を1つに決められません。Open な Milestone: {names}")
    return hits[0]


def _pr_index(prs: list[dict]) -> dict[int, dict]:
    idx: dict[int, dict] = {}
    for pr in prs:
        nums = {int(n) for n in CLOSES_RE.findall(pr.get("body") or "")}
        b = BRANCH_ID_RE.match(pr.get("headRefName") or "")
        if b:
            nums.add(int(b.group(1)))
        for n in nums:
            idx.setdefault(n, pr)
    return idx


def next_status(data: dict, spec: str, today: date) -> dict:
    """Milestone を進めるための状況。ready は着手できる順（工程の上流 → 番号）。"""
    style = data.get("style", "milestone")
    ms = resolve_milestone(spec, data["milestones"])
    issues = [i for i in data["issues"] if "pull_request" not in i]
    by_num = {i["number"]: i for i in issues}
    members = [i for i in issues if i.get("milestone") and i["milestone"]["title"] == ms["title"]
               and i.get("state_reason") != "not_planned"]
    prs = _pr_index(data.get("prs", []))
    me = data.get("me")
    effort = {**DEFAULT_EFFORT, **(data.get("effort_days") or {})}

    def item(i, why=""):
        return {"number": i["number"], "task_id": task_id(i, style), "phase": phase_of(i),
                "title": i["title"], "why": why}

    ready, doing, human, waiting, others, review, ops, decisions = [], [], [], [], [], [], [], []
    for i in sorted(members, key=lambda x: (PHASES.index(phase_of(x)) if phase_of(x) else 9, x["number"])):
        if i["state"] != "open":
            continue
        if REVIEW_BATCH in _labels(i):
            review.append(item(i, "まとめレビュー（人が行う）"))
            continue
        if DECISION in _labels(i):
            decisions.append(item(i, "人の判断を待つ（決まったら Issue を閉じる）"))
            continue
        if OPS in _labels(i):
            ops.append(item(i, "人が行う作業（AI は着手しない）"))
            continue
        pr = prs.get(i["number"])
        assignees = [a["login"] for a in i.get("assignees", [])]
        parent = by_num.get(i.get("parent_number"))
        open_blockers = [b for b in blockers_of(i) if b in by_num and by_num[b]["state"] == "open"]
        if pr:
            gate = "レビュー（DD のゲート）とマージ" if phase_of(i) == "DD" else "マージ"
            human.append({**item(i, f"PR #{pr['number']} の{gate}待ち"), "pr": pr["number"],
                          "url": pr.get("url"), "draft": pr.get("isDraft", False)})
        elif assignees and me not in assignees:
            others.append(item(i, f"@{', @'.join(assignees)} が担当"))
        elif parent and parent["state"] == "open":
            waiting.append(item(i, f"親 #{parent['number']}（{phase_of(parent) or '?'}）が未完了"))
        elif open_blockers:
            waiting.append(item(i, "依存先 " + ", ".join(f"#{b}" for b in open_blockers) + " が未完了"))
        elif assignees:
            doing.append(item(i, "自分が担当（作業の続き）"))
        else:
            why = "上流が完了した。start で中身を確定し、必要なら分け直してラベルを外す" if UPSTREAM_WAIT in \
                {(lbl["name"] if isinstance(lbl, dict) else lbl) for lbl in i.get("labels", [])} else ""
            ready.append(item(i, why))

    if data.get("order", "tree") == "tree":
        # 要件の木ごとに縦に通す：着手済みの木（完了か担当ありの Issue を含む）を先に、木の中は工程の順
        def started(root):
            return any(_root_of(j, by_num) == root and (j["state"] == "closed" or j.get("assignees"))
                       for j in issues)
        roots = {x["number"]: _root_of(by_num[x["number"]], by_num) for x in ready}
        flag = {r: 0 if started(r) else 1 for r in set(roots.values())}
        ready.sort(key=lambda x: (flag[roots[x["number"]]], roots[x["number"]],
                                  PHASES.index(x["phase"]) if x["phase"] else 9, x["number"]))

    open_members = [i for i in members if i["state"] == "open"]
    open_work = [i for i in open_members if REVIEW_BATCH not in _labels(i)]
    remaining = sum(effort.get(size_of(i), 1) for i in open_work)
    due = _local_date(ms.get("due_on"))
    sc, why = scope_of(ms)
    return {
        "milestone": {"number": ms.get("number"), "title": ms["title"], "due": str(due) if due else None,
                      "days_left": (due - today).days if due else None, "scope": sc, "scope_source": why,
                      "state": ms["state"]},
        "done": len(members) - len(open_members), "total": len(members), "remaining_days": remaining,
        "complete": bool(members) and not open_members,
        "work_complete": bool(members) and not open_work,
        "ready": ready, "doing": doing, "human": human, "waiting": waiting, "others": others, "review": review,
        "ops": ops, "decisions": decisions, "criteria": criteria_of(ms, by_num), "order": data.get("order", "tree"),
    }


# ---------- 出力 ----------

def format_scan(r: dict) -> str:
    out = ["# Issue と Milestone の紐付けの点検", ""]
    if r["proposals"]:
        out += ["## 付け替えの候補", "",
                "| # | タスクID | 工程 | 今の Milestone | 問題 | 付け先の候補 | 理由 |",
                "|---|---|---|---|---|---|---|"]
        for p in r["proposals"]:
            target = p["target"] or "（なし）"
            if p["alternatives"]:
                target += "（ほか: " + "、".join(p["alternatives"]) + "）"
            reason = p["reason"] + (f"。⚠ {p['warning']}" if p["warning"] else "")
            out.append(f"| #{p['number']} | {p['task_id']} | {p['phase'] or '?'} | {p['current'] or '—'} "
                       f"| {p['problem']} | {target} | {reason} |")
        out.append("")
    else:
        out += ["付け替えが必要な Open な Issue はありません。", ""]
    if r.get("imp_placeholders"):
        out += ["## 規則に反する実装の仮 Issue", "",
                "実装の Issue は、詳細設計のテストリストが確定してから詳細設計の finish で起票する。"
                "先に作られた仮の実装 Issue は、`gh issue close <番号> --reason \"not planned\"` で閉じる"
                "（中身は詳細設計の finish で、テストリスト10項目以内ごとに起票し直す）。", "",
                "| # | タスクID | タイトル | 親 | Milestone |", "|---|---|---|---|---|"]
        out += [f"| #{v['number']} | {v['task_id']} | {v['title']} | "
                f"{('#' + str(v['parent'])) if v['parent'] else '—'} | {v['milestone'] or '—'} |"
                for v in r["imp_placeholders"]]
        out.append("")
    if r.get("no_kind"):
        out += ["## 種類のない Issue", "",
                "工程ラベル（`phase:*`）も、`ops`（人の作業）・`decision`（人の判断）もない Open な Issue。"
                "どれかを付ける（人が行う作業や判断を工程なしで置くと、AI が着手しようとしてしまう）。", "",
                "| # | タスクID | タイトル | Milestone |", "|---|---|---|---|"]
        out += [f"| #{x['number']} | {x['task_id']} | {x['title']} | {x['milestone'] or '—'} |" for x in r["no_kind"]]
        out.append("")
    out += ["## Milestone（目標）ごとの所見", "",
            "| Milestone | 期限 | 対象の工程 | Issue（未完了） | 所見 |", "|---|---|---|---|---|"]
    for m in r["milestones"]:
        scope = "・".join(m["scope"]) if m["scope"] else "—"
        out.append(f"| {m['title']} | {m['due'] or '—'} | {scope} | {m['issues']}（{m['open']}） "
                   f"| {'／'.join(m['notes']) or '問題なし'} |")
    return "\n".join(out) + "\n"


def format_scope(r: dict) -> str:
    m = r["milestone"]
    out = [f"# {m['title']} の範囲の点検", ""]
    if not m["scope"]:
        out += ["対象の工程が未記入のため、範囲の重複は判定できません。"
                "plan の手順1で、説明に「対象の工程」を書いてから実行し直してください。", ""]
    else:
        out += [f"- 対象の工程：{'・'.join(m['scope'])}（{m['scope_source']}）", ""]

    def table(rows, extra_head, extra):
        if not rows:
            return ["- なし", ""]
        lines = [f"| # | タスクID | 工程 | 状態 | 今の Milestone | 親 | {extra_head} |", "|---|---|---|---|---|---|---|"]
        for x in rows:
            lines.append(f"| #{x['number']} | {x['task_id']} | {x['phase'] or '?'} | {x['state']} "
                         f"| {x['current'] or '—'} | {('#' + str(x['parent'])) if x['parent'] else '—'} | {extra(x)} |")
        return lines + [""]

    out += ["## 付け替え（迷いなし）", "", *table(r["moves"], "理由", lambda x: x["reason"])]
    out += ["## 範囲の重複（要判断）", "",
            "移すか（この目標へ）、残すか（この目標のスコープの「含まない」に書く）を決める。決まるまで、"
            "これと同じ内容の Issue は起票しない。", "",
            *table(r["overlaps"], "ほかの候補", lambda x: "、".join(x["other"]) or "—")]
    out += ["## ほかの目標で完了済み（起票し直さない）", "",
            *table(r["done_elsewhere"], "タイトル", lambda x: x["title"])]
    out += ["## この目標の Issue", "", *table(r["members"], "タイトル", lambda x: x["title"])]
    out += ["## 完了条件と Issue の対応", "", *_format_criteria(r.get("criteria", []))]
    return "\n".join(out)


def format_split(r: dict) -> str:
    out = [f"# 分け直しの検査：#{r['number']} {r['task_id']}（{r['phase'] or '?'}）", ""]
    if r["children"]:
        out += ["| 子 | タスクID | 工程 | テストリスト | タイトル |", "|---|---|---|---|---|"]
        out += [f"| #{c['number']} | {c['task_id']} | {c['phase'] or '?'} | "
                f"{c['tests'] if c['phase'] == 'IMP' else '—'} | {c['title']} |" for c in r["children"]]
        out.append("")
    out += [f"- ❌ {e}" for e in r["errors"]] + [f"- ⚠ {w}" for w in r["warnings"]]
    if not r["errors"] and not r["warnings"]:
        out.append("- ✅ 問題ありません")
    return "\n".join(out) + "\n"


def format_next(r: dict) -> str:
    m = r["milestone"]
    head = f"# {m['title']}：{r['done']} / {r['total']} 件完了"
    out = [head, ""]
    if m["due"]:
        left = m["days_left"]
        when = f"あと {left} 日" if left >= 0 else f"⚠ 期限を {-left} 日過ぎています"
        out.append(f"- 期限 {m['due']}（{when}）、残りの見積もり {r['remaining_days']:g} 人日")
    out.append(f"- 対象の工程：{'・'.join(m['scope']) if m['scope'] else '未記入'}（{m['scope_source']}）")
    if not r["total"]:
        out.append("- Issue がありません。紐付け（triage）と分解（plan）で範囲を整えてください。")
    if r["complete"]:
        out.append("- すべての Issue が完了しています。完了条件を確かめてください。")
    elif r["work_complete"]:
        out.append("- 作業の Issue はすべて完了しました。残りはまとめレビューです。")
    out.append("")
    for key, title in (("ready", "着手できる（この順に進める）"), ("doing", "作業中（自分）"),
                       ("human", "PR の判断待ち"), ("decisions", "人の判断（decision）"),
                       ("ops", "人の作業（ops）"), ("waiting", "待ち"), ("others", "ほかの人が担当"),
                       ("review", "まとめレビュー")):
        rows = r[key]
        out.append(f"## {title}（{len(rows)}）")
        out += [f"- #{x['number']} {x['task_id']} [{x['phase'] or '?'}] {x['title']}"
                + (f" — {x['why']}" if x["why"] else "") for x in rows] or ["- なし"]
        out.append("")
    out += ["## 完了条件", "", *_format_criteria(r.get("criteria", []))]
    return "\n".join(out)


# ---------- GitHub から読む ----------

def _gh(*args: str) -> str:
    res = subprocess.run(["gh", *args], capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError(res.stderr.strip() or f"gh {' '.join(args)} が失敗しました")
    return res.stdout


def _json_stream(text: str) -> list:
    """gh --paginate の出力（JSON が連続する）を読み、配列は展開して1つの列にする。"""
    dec, pos, items = json.JSONDecoder(), 0, []
    while True:
        while pos < len(text) and text[pos].isspace():
            pos += 1
        if pos >= len(text):
            return items
        obj, pos = dec.raw_decode(text, pos)
        items.extend(obj if isinstance(obj, list) else [obj])


RELATIONS = """query($owner: String!, $name: String!, $endCursor: String) {
  repository(owner: $owner, name: $name) {
    issues(first: 100, after: $endCursor, states: [OPEN, CLOSED]) {
      pageInfo { hasNextPage endCursor }
      nodes { number parent { number } %s }
    }
  }
}"""


def load() -> dict:
    repo = _gh("repo", "view", "--json", "nameWithOwner", "--jq", ".nameWithOwner").strip()
    owner, name = repo.split("/", 1)
    issues = _json_stream(_gh("api", "--paginate", f"repos/{repo}/issues?state=all&per_page=100"))
    milestones = _json_stream(_gh("api", "--paginate", f"repos/{repo}/milestones?state=all&per_page=100"))
    relations: dict[int, dict] = {}
    for field in ("blockedBy(first: 50) { nodes { number } }", ""):
        try:
            pages = _json_stream(_gh("api", "graphql", "--paginate", "-F", f"owner={owner}", "-F", f"name={name}",
                                     "-f", f"query={RELATIONS % field}"))
            for page in pages:
                for n in page["data"]["repository"]["issues"]["nodes"]:
                    relations[n["number"]] = {
                        "parent": (n.get("parent") or {}).get("number"),
                        "blocked_by": [b["number"] for b in (n.get("blockedBy") or {}).get("nodes", [])]}
            break
        except RuntimeError as e:
            print(f"注意: 親子・依存の取得に失敗しました（{e}）。", file=sys.stderr)
    for i in issues:
        r = relations.get(i["number"], {})
        i["parent_number"] = r.get("parent")
        i["blocked_by"] = r.get("blocked_by", [])
    prs = _json_stream(_gh("pr", "list", "--state", "open", "--limit", "200",
                           "--json", "number,headRefName,body,isDraft,url"))
    me = _gh("api", "user", "--jq", ".login").strip()
    cfg = {}
    root = Path(_gh_git_root())
    if (root / ".testfirst-waterfall.json").exists():
        cfg = json.loads((root / ".testfirst-waterfall.json").read_text(encoding="utf-8"))
    return {"repo": repo, "issues": issues, "milestones": milestones, "prs": prs, "me": me,
            "style": cfg.get("task_id_style", "milestone"), "effort_days": cfg.get("effort_days"),
            "order": cfg.get("achieve_order", "tree")}


def _gh_git_root() -> str:
    res = subprocess.run(["git", "rev-parse", "--show-toplevel"], capture_output=True, text=True)
    return res.stdout.strip() or "."


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    sub = ap.add_subparsers(dest="cmd", required=True)
    s1 = sub.add_parser("scan", help="紐付けの点検")
    s1.add_argument("--json", action="store_true")
    s3 = sub.add_parser("scope", help="Milestone の範囲の点検（範囲の重複）")
    s3.add_argument("milestone")
    s3.add_argument("--json", action="store_true")
    s4 = sub.add_parser("split-check", help="分け直しの検査（REQ / BD / DD の finish のゲート）")
    s4.add_argument("number", type=lambda x: int(x.lstrip("#")))
    s4.add_argument("--json", action="store_true")
    s2 = sub.add_parser("next", help="Milestone を進めるための状況")
    s2.add_argument("milestone")
    s2.add_argument("--json", action="store_true")
    args = ap.parse_args(argv)

    data = load()
    today = datetime.now(TZ).date()
    if args.cmd == "scan":
        r = scan(data, today)
        print(json.dumps(r, ensure_ascii=False, indent=2) if args.json else format_scan(r))
    elif args.cmd == "split-check":
        r = split_check(data, args.number)
        print(json.dumps(r, ensure_ascii=False, indent=2) if args.json else format_split(r))
        return 1 if r["errors"] else 0
    elif args.cmd == "scope":
        r = scope_check(data, args.milestone, today)
        print(json.dumps(r, ensure_ascii=False, indent=2) if args.json else format_scope(r))
    else:
        r = next_status(data, args.milestone, today)
        print(json.dumps(r, ensure_ascii=False, indent=2) if args.json else format_next(r))
    return 0


if __name__ == "__main__":
    sys.exit(main())
