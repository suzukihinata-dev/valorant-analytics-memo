import pytest  # noqa: E402
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from gen_tasks import render  # noqa: E402

HEADER_MARK = "自動生成"


def issue(number, title, state="open", labels=(), milestone=None, assignees=(),
          state_reason=None, pr=False):
    d = {
        "number": number,
        "title": title,
        "state": state,
        "state_reason": state_reason,
        "labels": [{"name": n} for n in labels],
        "milestone": milestone,
        "assignees": [{"login": a} for a in assignees],
    }
    if pr:
        d["pull_request"] = {}
    return d


R1_OPEN = {"title": "R1", "state": "open", "closed_at": None}
R2_OPEN = {"title": "R2", "state": "open", "closed_at": None}
R0_CLOSED = {"title": "R0", "state": "closed", "closed_at": "2026-11-30T16:00:00Z"}


def test_open_issue_in_open_milestone_is_listed_unchecked_with_id_phase_and_assignee():
    task, _ = render([issue(18, "auth: パスワード照合", labels=["phase:imp"],
                            milestone=R1_OPEN, assignees=["suzukihinata-dev"])])
    assert "## R1" in task
    assert "- [ ] R1-0018 [IMP] auth: パスワード照合 (#18) @suzukihinata-dev" in task


def test_closed_issue_in_open_milestone_is_checked_in_task():
    task, archive = render([issue(12, "ログイン要件", state="closed",
                                  state_reason="completed", labels=["phase:req"],
                                  milestone=R1_OPEN)])
    assert "- [x] R1-0012 [REQ] ログイン要件 (#12)" in task
    assert "R1-0012" not in archive


def test_closed_issue_in_closed_milestone_moves_to_archive_with_jst_date():
    task, archive = render([issue(5, "初期設定", state="closed",
                                  state_reason="completed", labels=["phase:bd"],
                                  milestone=R0_CLOSED)])
    assert "R0-0005" not in task
    assert "## R0 (2026-12-01 完了)" in archive
    assert "- [x] R0-0005 [BD] 初期設定 (#5)" in archive


def test_issues_are_sorted_by_v_model_phase_then_number():
    task, _ = render([
        issue(30, "c", labels=["phase:imp"], milestone=R1_OPEN),
        issue(10, "a", labels=["phase:dd"], milestone=R1_OPEN),
        issue(20, "b", labels=["phase:req"], milestone=R1_OPEN),
    ])
    assert task.index("R1-0020") < task.index("R1-0010") < task.index("R1-0030")


def test_releases_are_sorted_numerically():
    task, _ = render([
        issue(1, "x", labels=["phase:req"], milestone={"title": "R10", "state": "open", "closed_at": None}),
        issue(2, "y", labels=["phase:req"], milestone=R2_OPEN),
    ])
    assert task.index("## R2") < task.index("## R10")


def test_issue_without_release_milestone_goes_to_backlog_with_bl_id():
    task, _ = render([issue(7, "調査", labels=["phase:bd"])])
    assert "## Backlog" in task
    assert "- [ ] BL-0007 [BD] 調査 (#7)" in task


def test_pull_requests_and_not_planned_issues_are_excluded():
    task, archive = render([
        issue(40, "PR", pr=True, milestone=R1_OPEN),
        issue(41, "見送り", state="closed", state_reason="not_planned", milestone=R1_OPEN),
    ])
    assert "#40" not in task + archive
    assert "#41" not in task + archive


def test_phase_prefix_in_title_is_not_duplicated_and_missing_phase_is_marked():
    task, _ = render([
        issue(50, "[IMP] auth: 照合", labels=["phase:imp"], milestone=R1_OPEN),
        issue(51, "ラベルなし", milestone=R1_OPEN),
    ])
    assert "- [ ] R1-0050 [IMP] auth: 照合 (#50)" in task
    assert "- [ ] R1-0051 [?] ラベルなし (#51)" in task


def test_output_is_deterministic_and_marked_as_generated():
    issues = [issue(1, "a", labels=["phase:req"], milestone=R1_OPEN)]
    assert render(issues) == render(list(reversed(issues)))
    task, archive = render(issues)
    assert HEADER_MARK in task and HEADER_MARK in archive


# ---------- v0.3.0: 番号方式のタスクID・目標の Milestone ----------

DESIGN = {"title": "設計を完了させる", "state": "open", "closed_at": None, "due_on": "2026-12-06T00:00:00Z"}
OCR = {"title": "申請書類のOCR", "state": "open", "closed_at": None, "due_on": "2027-01-31T00:00:00Z"}
NODUE = {"title": "いつか", "state": "open", "closed_at": None, "due_on": None}


def test_number_style_ids_do_not_depend_on_milestone():
    task, _ = render([issue(3, "対象自治体の管理", labels=["phase:req"], milestone=DESIGN),
                      issue(20, "調査", labels=["phase:bd"])], style="number")
    assert "- [ ] T-0003 [REQ] 対象自治体の管理 (#3)" in task
    assert "- [ ] T-0020 [BD] 調査 (#20)" in task


def test_any_open_milestone_gets_its_own_section_with_due_date():
    task, _ = render([issue(3, "a", labels=["phase:req"], milestone=DESIGN)], style="number")
    assert "## 設計を完了させる（期限 2026-12-06）" in task
    assert "Backlog" not in task


def test_sections_are_ordered_by_due_date_then_name():
    task, _ = render([
        issue(1, "a", labels=["phase:req"], milestone=NODUE),
        issue(2, "b", labels=["phase:req"], milestone=OCR),
        issue(3, "c", labels=["phase:req"], milestone=DESIGN),
    ], style="number")
    assert task.index("設計を完了させる") < task.index("申請書類のOCR") < task.index("## いつか")


def test_closed_goal_milestone_is_archived_by_name():
    closed = dict(DESIGN, state="closed", closed_at="2026-12-05T15:00:00Z")
    task, archive = render([issue(3, "a", state="closed", state_reason="completed",
                                  labels=["phase:req"], milestone=closed)], style="number")
    assert "## 設計を完了させる (2026-12-06 完了)" in archive
    assert "T-0003" not in task


def test_upstream_wait_issues_are_marked():
    task, _ = render([issue(12, "基本設計", labels=["phase:bd", "blocked-by-upstream"], milestone=DESIGN)],
                     style="number")
    assert "- [ ] T-0012 [BD] 基本設計 (#12) （上流待ち）" in task


def test_legacy_style_is_the_default_and_keeps_release_ids():
    task, _ = render([issue(18, "x", labels=["phase:imp"], milestone=R1_OPEN)])
    assert "R1-0018" in task


def test_style_is_read_from_repo_config(tmp_path, monkeypatch):
    import json as _json
    import gen_tasks
    (tmp_path / ".testfirst-waterfall.json").write_text(_json.dumps({"task_id_style": "number"}))
    monkeypatch.chdir(tmp_path)
    assert gen_tasks.load_style() == "number"
    (tmp_path / ".testfirst-waterfall.json").write_text("{}")
    assert gen_tasks.load_style() == "milestone"


# ---------- 依存関係の図（DEPENDENCIES.md） ----------

from gen_tasks import blockers_of, find_cycles, merge_relations, render_deps  # noqa: E402

GOAL = {"title": "設計を完了させる", "state": "open", "closed_at": None, "due_on": "2026-12-20T00:00:00Z"}
NEXT = {"title": "実装する", "state": "open", "closed_at": None, "due_on": "2027-01-31T00:00:00Z"}


def rel(d, parent=None, blocked_by=(), body=""):
    d["parent_number"] = parent
    d["blocked_by"] = list(blocked_by)
    d["body"] = body
    return d


def mermaid_of(text, heading):
    """見出し heading の直後の mermaid ブロックの中身を返す。"""
    part = text.split(f"## {heading}", 1)[1]
    return part.split("```mermaid", 1)[1].split("```", 1)[0]


def test_sub_issue_edges_are_solid_and_dependency_edges_are_dashed():
    deps = render_deps([
        rel(issue(3, "ログイン要件", labels=["phase:req"], milestone=GOAL)),
        rel(issue(12, "認証の基本設計", labels=["phase:bd"], milestone=GOAL), parent=3),
        rel(issue(13, "DB の基本設計", labels=["phase:bd"], milestone=GOAL), parent=3, blocked_by=[12]),
    ], "number")
    m = mermaid_of(deps, "設計を完了させる（期限 2026-12-20）")
    assert "flowchart LR" in m
    assert "i3 --> i12" in m
    assert "i3 --> i13" in m
    assert "i12 -.-> i13" in m
    assert 'i12["T-0012 · BD<br/>認証の基本設計"]' in m


def test_dependency_written_in_body_is_drawn_and_parent_is_not_duplicated():
    deps = render_deps([
        rel(issue(3, "要件", labels=["phase:req"], milestone=GOAL)),
        rel(issue(5, "別の要件", labels=["phase:req"], milestone=GOAL)),
        rel(issue(12, "設計", labels=["phase:bd"], milestone=GOAL), parent=3,
            body="> 起票元: plan\n> 依存: #3, #5\n> 規模: 中"),
    ], "number")
    m = mermaid_of(deps, "設計を完了させる（期限 2026-12-20）")
    assert "i3 --> i12" in m
    assert "i5 -.-> i12" in m
    assert "i3 -.-> i12" not in m


def test_blockers_of_reads_api_and_body_and_ignores_none():
    i = rel(issue(9, "x"), parent=1, blocked_by=[4], body="> 依存: なし")
    assert blockers_of(i) == [4]
    j = rel(issue(9, "x"), body="依存： #7（DB）と #8")
    assert blockers_of(j) == [7, 8]


def test_node_classes_show_done_doing_waiting_and_ready():
    deps = render_deps([
        rel(issue(1, "済み", state="closed", state_reason="completed", labels=["phase:req"], milestone=GOAL)),
        rel(issue(2, "作業中", labels=["phase:bd"], milestone=GOAL, assignees=["pi"]), parent=1),
        rel(issue(3, "上流待ち", labels=["phase:dd", "blocked-by-upstream"], milestone=GOAL), parent=2),
        rel(issue(4, "依存待ち", labels=["phase:bd"], milestone=GOAL), blocked_by=[2]),
        rel(issue(5, "着手可", labels=["phase:bd"], milestone=GOAL), blocked_by=[1]),
    ], "number")
    m = mermaid_of(deps, "設計を完了させる（期限 2026-12-20）")
    assert 'i1["✓ T-0001 · REQ<br/>済み"]:::done' in m
    assert 'i2["T-0002 · BD<br/>作業中<br/>@pi"]:::doing' in m
    assert ":::wait" in m.split("i3[", 1)[1].split("\n", 1)[0]
    assert ":::wait" in m.split("i4[", 1)[1].split("\n", 1)[0]
    assert ":::ready" in m.split("i5[", 1)[1].split("\n", 1)[0]


def test_issue_in_another_goal_is_shown_as_external_node():
    deps = render_deps([
        rel(issue(20, "DD", labels=["phase:dd"], milestone=GOAL)),
        rel(issue(30, "実装", labels=["phase:imp"], milestone=NEXT), parent=20),
    ], "number")
    m = mermaid_of(deps, "設計を完了させる（期限 2026-12-20）")
    assert "i20 --> i30" in m
    assert ":::ext" in m.split("i30[", 1)[1].split("\n", 1)[0]
    assert "実装する" in m.split("i30[", 1)[1].split("\n", 1)[0]
    # 実装の目標の側にも同じ辺が出る（DD は外部ノード）
    m2 = mermaid_of(deps, "実装する（期限 2027-01-31）")
    assert "i20 --> i30" in m2


def test_closed_goals_prs_and_not_planned_are_not_drawn():
    deps = render_deps([
        rel(issue(1, "昔の", state="closed", state_reason="completed", milestone=R0_CLOSED)),
        rel(issue(2, "PR", pr=True, milestone=GOAL)),
        rel(issue(3, "やめた", state="closed", state_reason="not_planned", milestone=GOAL)),
        rel(issue(4, "残り", labels=["phase:req"], milestone=GOAL), blocked_by=[3]),
    ], "number")
    assert "## R0" not in deps
    assert "i2" not in deps and "i3" not in deps
    assert ":::ready" in deps.split("i4[", 1)[1].split("\n", 1)[0]


def test_backlog_section_and_empty_state():
    deps = render_deps([rel(issue(7, "調査", labels=["phase:bd"]))], "number")
    assert "## Backlog（Milestone 未設定）" in deps
    empty = render_deps([], "number")
    assert "未完了の Issue はありません" in empty
    assert "```mermaid" not in empty


def test_label_text_is_escaped_and_long_titles_are_cut():
    deps = render_deps([rel(issue(8, '"引用" と #タグ <b> ' + "あ" * 40, labels=["phase:req"], milestone=GOAL))],
                       "number")
    line = deps.split("i8[", 1)[1].split("\n", 1)[0]
    assert '"引用"' not in line and "#タグ" not in line and "<b>" not in line
    assert "…" in line


def test_cycles_are_reported():
    issues = [
        rel(issue(1, "a", milestone=GOAL), blocked_by=[3]),
        rel(issue(2, "b", milestone=GOAL), parent=1),
        rel(issue(3, "c", milestone=GOAL), blocked_by=[2]),
        rel(issue(4, "d", milestone=GOAL), blocked_by=[1]),
    ]
    assert find_cycles(issues) == [[1, 2, 3]]
    deps = render_deps(issues, "number")
    assert "循環" in deps and "T-0001 → T-0002 → T-0003 → T-0001" in deps


def test_merge_relations_fills_parent_and_blockers():
    issues = [issue(1, "a"), issue(2, "b")]
    merge_relations(issues, {2: {"parent": 1, "blocked_by": [1]}})
    assert issues[0]["parent_number"] is None and issues[0]["blocked_by"] == []
    assert issues[1]["parent_number"] == 1 and issues[1]["blocked_by"] == [1]


def test_task_md_links_to_dependency_diagram():
    task, _ = render([issue(1, "a", milestone=GOAL)], "number")
    assert "[DEPENDENCIES.md](DEPENDENCIES.md)" in task


def test_dependency_output_is_deterministic_and_marked_as_generated():
    issues = [rel(issue(3, "要件", labels=["phase:req"], milestone=GOAL)),
              rel(issue(12, "設計", labels=["phase:bd"], milestone=GOAL), parent=3)]
    a = render_deps(issues, "number")
    assert a == render_deps(list(reversed(issues)), "number")
    assert HEADER_MARK in a.splitlines()[0]


def test_fetch_relations_pages_and_keeps_same_repo_only(monkeypatch):
    import gen_tasks

    def node(n, parent=None, blocked=(), repo="o/r"):
        return {"number": n,
                "parent": {"number": parent, "repository": {"nameWithOwner": repo}} if parent else None,
                "blockedBy": {"nodes": [{"number": b, "repository": {"nameWithOwner": r}} for b, r in blocked]}}

    pages = {
        None: {"nodes": [node(1), node(2, parent=1, blocked=[(1, "o/r"), (9, "other/x")])],
               "pageInfo": {"hasNextPage": True, "endCursor": "c1"}},
        "c1": {"nodes": [node(3, parent=7, repo="other/x")],
               "pageInfo": {"hasNextPage": False, "endCursor": None}},
    }
    monkeypatch.setattr(gen_tasks, "_graphql",
                        lambda q, v, t: {"repository": {"issues": pages[v["after"]]}})
    rel_ = gen_tasks.fetch_relations("o/r", "tok")
    assert rel_ == {1: {"parent": None, "blocked_by": []},
                    2: {"parent": 1, "blocked_by": [1]},
                    3: {"parent": None, "blocked_by": []}}


def test_fetch_relations_falls_back_to_parents_only(monkeypatch, capsys):
    import gen_tasks

    def fake(q, v, t):
        if "blockedBy" in q:
            raise RuntimeError("Field 'blockedBy' doesn't exist on type 'Issue'")
        return {"repository": {"issues": {
            "nodes": [{"number": 2, "parent": {"number": 1, "repository": {"nameWithOwner": "o/r"}}}],
            "pageInfo": {"hasNextPage": False, "endCursor": None}}}}

    monkeypatch.setattr(gen_tasks, "_graphql", fake)
    assert gen_tasks.fetch_relations("o/r", "tok") == {2: {"parent": 1, "blocked_by": []}}
    assert "blocked by を取得できませんでした" in capsys.readouterr().err


def test_main_writes_three_files_from_input(tmp_path, monkeypatch):
    import json as _json
    import gen_tasks
    monkeypatch.chdir(tmp_path)
    src = tmp_path / "issues.json"
    src.write_text(_json.dumps([rel(issue(3, "要件", labels=["phase:req"], milestone=GOAL)),
                                rel(issue(12, "設計", labels=["phase:bd"], milestone=GOAL), parent=3)]),
                   encoding="utf-8")
    assert gen_tasks.main(["--input", str(src), "--out", "docs"]) == 0
    assert (tmp_path / "docs" / "TASK.md").exists() and (tmp_path / "docs" / "ARCHIVE.md").exists()
    assert "i3 --> i12" in (tmp_path / "docs" / "DEPENDENCIES.md").read_text(encoding="utf-8")


def test_child_of_open_parent_is_waiting():
    deps = render_deps([
        rel(issue(20, "DD", labels=["phase:dd"], milestone=GOAL)),
        rel(issue(30, "実装", labels=["phase:imp"], milestone=GOAL), parent=20),
    ], "number")
    assert ":::wait" in deps.split("i30[", 1)[1].split("\n", 1)[0]


# ---------- 空の Milestone・進捗・期限切れ（v0.5.0） ----------

import datetime as _dt  # noqa: E402

EMPTY_GOAL = {"title": "Sonovade への接続", "state": "open", "closed_at": None, "due_on": "2027-02-01T00:00:00Z"}
TODAY = _dt.date(2026, 12, 8)


def test_open_milestone_without_issues_gets_a_section_that_asks_for_plan():
    task, _ = render([issue(1, "a", milestone=GOAL)], "number", milestones=[GOAL, EMPTY_GOAL], today=TODAY)
    part = task.split("## Sonovade への接続（期限 2027-02-01）", 1)[1]
    assert "Issue がありません" in part.split("##", 1)[0]
    assert "plan" in part.split("##", 1)[0]
    deps = render_deps([], "number", milestones=[EMPTY_GOAL], today=TODAY)
    assert "## Sonovade への接続（期限 2027-02-01）" in deps
    assert "未完了の Issue はありません" not in deps
    assert "```mermaid" not in deps


def test_closed_milestone_passed_in_is_not_listed_as_section():
    task, _ = render([], "number", milestones=[R0_CLOSED], today=TODAY)
    assert "## R0" not in task


def test_progress_line_counts_done_and_all_issues_of_the_goal():
    issues = [issue(1, "a", state="closed", state_reason="completed", milestone=GOAL),
              issue(2, "b", milestone=GOAL), issue(3, "c", milestone=GOAL),
              issue(4, "x", state="closed", state_reason="not_planned", milestone=GOAL)]
    task, _ = render(issues, "number", today=TODAY)
    assert "進捗：1 / 3 件完了" in task
    assert "進捗：1 / 3 件完了" in render_deps(issues, "number", today=TODAY)


def test_overdue_goal_is_marked_only_after_its_due_date():
    late = {"title": "設計を完了させる", "state": "open", "closed_at": None, "due_on": "2026-12-06T00:00:00Z"}
    task, _ = render([issue(1, "a", milestone=late)], "number", today=TODAY)
    assert "⚠ 期限を過ぎています" in task
    task2, _ = render([issue(1, "a", milestone=late)], "number", today=_dt.date(2026, 12, 6))
    assert "⚠ 期限を過ぎています" not in task2


def test_backlog_explains_that_issues_are_not_linked_to_a_goal():
    task, _ = render([issue(7, "調査", labels=["phase:bd"])], "number", today=TODAY)
    part = task.split("## Backlog（Milestone 未設定）", 1)[1]
    assert "triage" in part


def test_fetch_milestones_reads_open_milestones_with_paging(monkeypatch):
    import gen_tasks
    pages = {"https://api.github.com/repos/o/r/milestones?state=open&per_page=100":
             ([{"title": "A", "state": "open"}], "https://api.github.com/next"),
             "https://api.github.com/next": ([{"title": "B", "state": "open"}], None)}
    monkeypatch.delenv("GITHUB_API_URL", raising=False)
    monkeypatch.setattr(gen_tasks, "_get_page", lambda url, token: pages[url])
    assert [m["title"] for m in gen_tasks.fetch_milestones("o/r", "tok")] == ["A", "B"]


def test_no_double_blank_lines():
    task, _ = render([issue(1, "a", milestone=GOAL)], "number", milestones=[GOAL, EMPTY_GOAL], today=TODAY)
    assert "\n\n\n" not in task
    assert "\n\n\n" not in render_deps([], "number", milestones=[EMPTY_GOAL], today=TODAY)


# ---------- 完了日の予測と、止まっている作業（v0.6.0） ----------

def done(n, closed_day, size="中", ms=GOAL):
    d = issue(n, f"done{n}", state="closed", state_reason="completed", milestone=ms)
    d["closed_at"] = f"2026-12-{closed_day:02d}T03:00:00Z"
    d["body"] = f"> 規模: {size}"
    return d


def todo(n, size="中", ms=GOAL, assignees=(), updated="2026-12-07T03:00:00Z", labels=("phase:bd",)):
    d = issue(n, f"todo{n}", milestone=ms, assignees=assignees, labels=labels)
    d["body"] = f"> 規模: {size}"
    d["updated_at"] = updated
    return d


def ctx(**kw):
    base = {"effort_days": {"小": 0.5, "中": 1, "大": 2}, "stale_days": 3, "forecast_days": 14,
            "pulls": [], "branches": {}}
    base.update(kw)
    return base


def test_forecast_uses_recent_completed_effort():
    # 直近14日で 中×4 + 大×1 = 6 人日 → 0.43 人日/日。残り 大+中 = 3 人日 → 7日後
    issues = [done(1, 1), done(2, 2), done(3, 3), done(4, 4), done(5, 5, "大"), todo(6, "大"), todo(7)]
    first = done(9, 1)          # 最初の完了は 12/1 → 期間は 8日（12/1〜12/8）で割る
    task, _ = render(issues + [first], "number", today=TODAY, ctx=ctx())
    # 7件 = 中×5 + 大×1 = 7 人日 / 8日 = 0.875 人日/日。残り 3 人日 → 4日後（切り上げ）
    assert "完了見込み：2026-12-12（直近の実績 0.88 人日/日、残り 3 人日）" in task


def test_forecast_warns_when_it_misses_the_due_date():
    late = {"title": "設計", "state": "open", "closed_at": None, "due_on": "2026-12-09T00:00:00Z"}
    issues = [done(1, 8, ms=late), todo(2, "大", ms=late), todo(3, "大", ms=late)]
    task, _ = render(issues, "number", today=TODAY, ctx=ctx())
    assert "⚠ 期限に間に合わない見込み" in task


def test_forecast_without_history_says_so_and_deps_has_no_forecast():
    issues = [todo(2)]
    task, _ = render(issues, "number", today=TODAY, ctx=ctx())
    assert "完了見込み：実績がまだないため出せません（残り 1 人日）" in task
    assert "完了見込み" not in render_deps(issues, "number", today=TODAY)


def test_completed_goal_has_no_forecast_line():
    task, _ = render([done(1, 7)], "number", today=TODAY, ctx=ctx())
    assert "完了見込み" not in task


def test_stale_assigned_issue_is_listed_at_the_top():
    issues = [todo(5, assignees=["pi"], updated="2026-12-02T03:00:00Z"),       # 6日
              todo(6, assignees=["pi"], updated="2026-12-06T03:00:00Z"),       # 2日 → 対象外
              todo(7, updated="2026-11-01T03:00:00Z")]                         # 担当なし → 対象外
    task, _ = render(issues, "number", today=TODAY, ctx=ctx())
    head = task.split("## 設計を完了させる", 1)[0]
    assert "## ⚠ 止まっている作業（3 日以上動きなし）" in head
    assert "- T-0005 [BD] todo5 (#5) @pi — 6 日動きなし（最後の動き 2026-12-02）" in head
    assert "#6" not in head and "#7" not in head


def test_branch_commit_and_pr_update_count_as_activity():
    issues = [todo(5, assignees=["pi"], updated="2026-12-01T03:00:00Z"),
              todo(6, assignees=["pi"], updated="2026-12-01T03:00:00Z")]
    pulls = [{"number": 40, "title": "x", "draft": False, "updated_at": "2026-12-07T03:00:00Z",
              "head": {"ref": "feature/T-0006-x"}, "body": ""}]
    task, _ = render(issues, "number", today=TODAY,
                     ctx=ctx(branches={5: "2026-12-07T10:00:00Z"}, pulls=pulls))
    assert "止まっている作業" not in task


def test_stale_pull_requests_are_listed_with_their_state():
    pulls = [{"number": 41, "title": "WIP", "draft": True, "updated_at": "2026-12-01T03:00:00Z",
              "head": {"ref": "feature/T-0009-x"}, "body": "Closes #9"},
             {"number": 42, "title": "ready", "draft": False, "updated_at": "2026-12-03T03:00:00Z",
              "head": {"ref": "feature/T-0010-y"}, "body": "Closes #10"},
             {"number": 43, "title": "new", "draft": True, "updated_at": "2026-12-07T03:00:00Z",
              "head": {"ref": "feature/T-0011-z"}, "body": ""}]
    task, _ = render([], "number", today=TODAY, ctx=ctx(pulls=pulls))
    assert "- PR #41 WIP（Draft）— 7 日更新なし" in task
    assert "- PR #42 ready（レビュー・マージ待ち）— 5 日更新なし" in task
    assert "#43" not in task


def test_review_batch_issue_is_shown_as_review_and_not_counted_as_effort():
    rb = issue(50, "まとめレビュー: 設計を完了させる", labels=["review-batch"], milestone=GOAL)
    rb["body"] = ""
    task, _ = render([done(1, 7), rb], "number", today=TODAY, ctx=ctx())
    assert "[REVIEW] まとめレビュー" in task
    assert "残り 0 人日" in task or "完了見込み" not in task.split("REVIEW")[0]


def test_load_config_reads_effort_and_thresholds(tmp_path):
    from gen_tasks import load_config
    p = tmp_path / "c.json"
    p.write_text('{"task_id_style":"number","effort_days":{"小":1},"stale_days":5}', encoding="utf-8")
    c = load_config(str(p))
    assert c["style"] == "number" and c["effort_days"]["小"] == 1 and c["effort_days"]["大"] == 2
    assert c["stale_days"] == 5 and c["forecast_days"] == 14
    assert load_config(str(tmp_path / "none.json"))["style"] == "milestone"


def test_fetch_branch_activity_maps_feature_branches_to_issues(monkeypatch):
    import gen_tasks
    page = {"repository": {"refs": {"pageInfo": {"hasNextPage": False, "endCursor": None}, "nodes": [
        {"name": "T-0012-auth", "target": {"committedDate": "2026-12-07T01:00:00Z"}},
        {"name": "T-0012-auth-retry", "target": {"committedDate": "2026-12-08T01:00:00Z"}},
        {"name": "R1-0003-old", "target": {"committedDate": "2026-11-01T01:00:00Z"}},
        {"name": "misc", "target": {"committedDate": "2026-12-01T01:00:00Z"}},
        {"name": "T-0013-tag", "target": {}}]}}}
    monkeypatch.setattr(gen_tasks, "_graphql", lambda q, v, t: page)
    assert gen_tasks.fetch_branch_activity("o/r", "tok") == {12: "2026-12-08T01:00:00Z", 3: "2026-11-01T01:00:00Z"}


def test_fetch_branch_activity_failure_is_a_warning(monkeypatch, capsys):
    import gen_tasks

    def boom(q, v, t):
        raise RuntimeError("nope")
    monkeypatch.setattr(gen_tasks, "_graphql", boom)
    assert gen_tasks.fetch_branch_activity("o/r", "tok") == {}
    assert "ブランチ" in capsys.readouterr().err


# ---------- 分け直し待ちと速度の補正（v0.7.0） ----------

PH = "上流（#{p}）の完了後に内容を確定する（上流待ち）。"


def test_placeholder_whose_parent_is_done_is_marked_for_splitting():
    issues = [rel(done(4, 7, ms=GOAL)),
              rel(issue(70, "収集の基本設計", labels=["phase:bd", "blocked-by-upstream"], milestone=GOAL),
                  parent=4, body=PH.format(p=4)),
              rel(issue(78, "収集の詳細設計", labels=["phase:dd", "blocked-by-upstream"], milestone=GOAL),
                  parent=70, body=PH.format(p=70))]
    task, _ = render(issues, "number", today=TODAY)
    assert "T-0070 [BD] 収集の基本設計 (#70) （分け直し待ち）" in task
    assert "T-0078 [DD] 収集の詳細設計 (#78) （上流待ち）" in task
    deps = render_deps(issues, "number", today=TODAY)
    line70 = deps.split("i70[", 1)[1].split("\n", 1)[0]
    assert "分け直し待ち" in line70 and line70.endswith(":::split")
    assert deps.split("i78[", 1)[1].split("\n", 1)[0].endswith(":::wait")
    assert "classDef split" in deps


def test_implementation_placeholder_is_flagged_as_rule_violation():
    issues = [rel(issue(97, "DD", labels=["phase:dd"], milestone=GOAL)),
              rel(issue(98, "収集の実装", labels=["phase:imp", "blocked-by-upstream"], milestone=GOAL),
                  parent=97, body=PH.format(p=97))]
    task, _ = render(issues, "number", today=TODAY)
    assert "(#98) （⚠ 実装の仮 Issue：閉じて、詳細設計の finish で起票し直す）" in task
    line = render_deps(issues, "number", today=TODAY).split("i98[", 1)[1].split("\n", 1)[0]
    assert "実装の仮 Issue" in line and line.endswith(":::split")


def test_velocity_counts_a_burst_day_conservatively():
    from gen_tasks import velocity_of
    issues = [done(1, 1), done(2, 2), done(3, 3)] + [done(10 + k, 4) for k in range(10)]
    # 12/1〜12/4 の4日（今日 12/4）: 1, 1, 1, 10 → 中央値 1 の2倍 = 2 までに抑えて 5 / 4日
    assert velocity_of(issues, _dt.date(2026, 12, 4), None, 14) == pytest.approx(5 / 4)
    few = [done(1, 3)] + [done(10 + k, 4) for k in range(10)]     # 完了した日が3日未満なら抑えない
    assert velocity_of(few, _dt.date(2026, 12, 4), None, 14) == pytest.approx(11 / 2)


# ---------- OPS / DECISION、完了見込みの積み上げ、未リリース（v0.8.0） ----------

def test_ops_and_decision_are_shown_with_their_kind():
    ops = issue(134, "提示リストの取り込み", labels=["ops"], milestone=GOAL)
    dec = issue(140, "取得処理を作るか", labels=["decision"], milestone=GOAL)
    task, _ = render([ops, dec], "number", today=TODAY)
    assert "T-0134 [OPS] 提示リストの取り込み (#134)" in task
    assert "T-0140 [DECISION] 取得処理を作るか (#140)" in task


def test_forecast_stacks_remaining_work_in_due_order():
    first = {"title": "A", "state": "open", "closed_at": None, "due_on": "2026-12-10T00:00:00Z"}
    second = {"title": "B", "state": "open", "closed_at": None, "due_on": "2026-12-31T00:00:00Z"}
    issues = [done(1, 8, ms=first)]                     # 速度 1 人日/日（12/8 に中1件、期間1日）
    issues += [todo(2, "大", ms=first), todo(3, "大", ms=second), todo(4, "中", ms=second)]
    task, _ = render(issues, "number", today=TODAY, ctx=ctx())
    a = task.split("## A", 1)[1].split("## B", 1)[0]
    b = task.split("## B", 1)[1]
    assert "完了見込み：2026-12-10（直近の実績 1.00 人日/日、残り 2 人日）" in a
    # B は A の残り 2 人日のあとに積む → 2 + 3 = 5 日後
    assert "完了見込み：2026-12-13（直近の実績 1.00 人日/日、残り 3 人日、先の目標の残り 2 人日のあと）" in b


def test_unreleased_changes_are_shown_at_the_top():
    rel = {"ahead_by": 120, "merged_prs": 37, "base": "main", "last_tag": None}
    task, _ = render([issue(1, "a", milestone=GOAL)], "number", today=TODAY, ctx=ctx(release=rel))
    head = task.split("## 設計を完了させる", 1)[0]
    assert "未リリース：develop は main より 120 コミット先行（マージした PR 37 件。リリースは一度もない）" in head
    rel2 = {"ahead_by": 0, "merged_prs": 0, "base": "v0.1.0", "last_tag": "v0.1.0"}
    task2, _ = render([issue(1, "a", milestone=GOAL)], "number", today=TODAY, ctx=ctx(release=rel2))
    assert "未リリース" not in task2


def test_count_merged_prs_in_compare():
    from gen_tasks import release_status_from_compare
    cmp = {"ahead_by": 5, "commits": [{"commit": {"message": "Merge pull request #12 from a/b\n\nx"}},
                                      {"commit": {"message": "feat(T-0001): x"}},
                                      {"commit": {"message": "Merge pull request #13 from a/c"}}]}
    assert release_status_from_compare(cmp, "main", None) == {"ahead_by": 5, "merged_prs": 2, "base": "main",
                                                               "last_tag": None}


def test_merged_prs_are_counted_from_the_pull_list_since_the_last_release():
    from gen_tasks import count_merged_prs
    pulls = [{"number": 1, "merged_at": "2026-12-05T00:00:00Z", "base": {"ref": "develop"}},
             {"number": 2, "merged_at": "2026-12-08T00:00:00Z", "base": {"ref": "develop"}},
             {"number": 3, "merged_at": None, "base": {"ref": "develop"}},
             {"number": 4, "merged_at": "2026-12-08T00:00:00Z", "base": {"ref": "main"}}]
    assert count_merged_prs(pulls, None) == 2
    assert count_merged_prs(pulls, "2026-12-06T00:00:00Z") == 1
