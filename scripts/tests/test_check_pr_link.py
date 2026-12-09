"""scripts/check_pr_link.py のテスト（GitHub には接続しない）。"""
import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import check_pr_link  # noqa: E402
from check_pr_link import check, issue_number_from_branch  # noqa: E402

DESIGN = {"title": "設計を完了させる", "state": "open",
          "description": "## 対象の工程\n- 要件定義〜詳細設計\n"}


def iss(n=12, phase="bd", ms=DESIGN, state="open", labels=()):
    return {"number": n, "state": state, "milestone": ms,
            "labels": [{"name": x} for x in ([f"phase:{phase}"] if phase else []) + list(labels)]}


def test_valid_pr_passes():
    assert check("feature/T-0012-auth", "変更点\n\nCloses #12", iss()) == ([], [])


@pytest.mark.parametrize("ref,expected", [
    ("feature/T-0012-auth", ("T-0012", 12)),
    ("feature/R1-0007-x", ("R1-0007", 7)),
    ("feature/BL-0100-x", ("BL-0100", 100)),
    ("feature/auth", None),
    ("feature/T-12-auth", None),
])
def test_issue_number_from_branch(ref, expected):
    assert issue_number_from_branch(ref) == expected


def test_branch_without_task_id_fails():
    errors, _ = check("feature/login", "Closes #12", iss())
    assert "feature/<タスクID>-<名前>" in errors[0]


def test_missing_or_mismatched_closes_fails():
    assert "Closes #12" in check("feature/T-0012-a", "Refs #12", iss())[0][0]
    errors, warnings = check("feature/T-0012-a", "Closes #13", iss())
    assert "Closes #12" in errors[0] and "#13" in warnings[0]
    assert check("feature/T-0012-a", "fixes #12", iss())[0] == []


def test_issue_problems_fail():
    assert "見つかりません" in check("feature/T-0012-a", "Closes #12", None)[0][0]
    pr_like = {**iss(), "pull_request": {}}
    assert "PR です" in check("feature/T-0012-a", "Closes #12", pr_like)[0][0]
    assert "閉じています" in check("feature/T-0012-a", "Closes #12", iss(state="closed"))[0][0]
    assert "phase:*" in check("feature/T-0012-a", "Closes #12", iss(phase=None))[0][0]


def test_milestone_is_required_unless_maintenance():
    errors, _ = check("feature/T-0012-a", "Closes #12", iss(ms=None))
    assert "Milestone（目標）が付いていません" in errors[0]
    assert check("feature/T-0012-a", "Closes #12", iss(ms=None, labels=["maintenance"])) == ([], [])
    closed = {**DESIGN, "state": "closed"}
    assert "閉じています" in check("feature/T-0012-a", "Closes #12", iss(ms=closed))[0][0]


def test_phase_outside_goal_scope_fails_only_when_scope_is_written():
    errors, _ = check("feature/T-0012-a", "Closes #12", iss(phase="imp"))
    assert "対象の工程（REQ・BD・DD）に含まれません" in errors[0]
    inferred = {"title": "設計を完了させる", "state": "open", "description": ""}
    errors, warnings = check("feature/T-0012-a", "Closes #12", iss(phase="imp", ms=inferred))
    assert errors == [] and "推定" in warnings[0]
    unscoped = {"title": "R1", "state": "open", "description": ""}
    errors, warnings = check("feature/T-0012-a", "Closes #12", iss(ms=unscoped))
    assert errors == [] and "対象の工程」がありません" in warnings[0]


def test_main_skips_non_feature_branches_and_reports(tmp_path, monkeypatch, capsys):
    ev = tmp_path / "ev.json"
    ev.write_text(json.dumps({"pull_request": {"head": {"ref": "release/v1.0.0"}, "body": ""}}), encoding="utf-8")
    monkeypatch.setenv("GITHUB_EVENT_PATH", str(ev))
    assert check_pr_link.main() == 0 and "検査しません" in capsys.readouterr().out

    ev.write_text(json.dumps({"pull_request": {"head": {"ref": "feature/T-0012-a"}, "body": "x"}}), encoding="utf-8")
    monkeypatch.setenv("GITHUB_REPOSITORY", "o/r")
    monkeypatch.setenv("GITHUB_TOKEN", "t")
    summary = tmp_path / "sum.md"
    monkeypatch.setenv("GITHUB_STEP_SUMMARY", str(summary))
    monkeypatch.chdir(tmp_path)
    monkeypatch.setattr(check_pr_link, "_get",
                        lambda url, token: [child(30, "dd")] if "sub_issues" in url else iss())
    assert check_pr_link.main() == 1
    assert "::error::PR の本文に `Closes #12`" in capsys.readouterr().out
    assert "❌" in summary.read_text(encoding="utf-8")


# ---------- 分け直しの検査、人の作業・判断（v0.8.0） ----------

PH = "上流（#12）の完了後に内容を確定する（上流待ち）。\n- 基本設計書: （上流完了後に確定）\n"


def child(n, phase, body="## 対象\n- 認証\n", state="open", reason=None):
    return {"number": n, "state": state, "state_reason": reason, "body": body,
            "labels": [{"name": f"phase:{phase}"}]}


def test_design_pr_fails_when_a_child_is_still_a_placeholder():
    errors, _ = check("feature/T-0012-a", "Closes #12", iss(phase="bd"),
                      children=[child(30, "dd"), child(31, "dd", body=PH)])
    assert any("#31" in e and "仮のまま" in e for e in errors)


def test_design_pr_fails_without_a_child_of_the_next_phase():
    errors, _ = check("feature/T-0012-a", "Closes #12", iss(phase="req"), children=[])
    assert any("子の BD" in e for e in errors)
    errors, _ = check("feature/T-0012-a", "Closes #12", iss(phase="req"),
                      children=[child(40, "bd", state="closed", reason="not_planned")])
    assert any("子の BD" in e for e in errors)


def test_design_pr_passes_with_concrete_children_and_impl_is_not_checked():
    assert check("feature/T-0012-a", "Closes #12", iss(phase="dd"), children=[child(20, "imp")]) == ([], [])
    impl = {"title": "実装する", "state": "open", "description": "## 対象の工程\n- 実装\n"}
    assert check("feature/T-0012-a", "Closes #12", iss(phase="imp", ms=impl), children=None) == ([], [])


def test_ops_and_decision_issues_need_no_phase_label():
    assert check("feature/T-0012-a", "Closes #12", iss(phase=None, labels=["ops"])) == ([], [])
    assert check("feature/T-0012-a", "Closes #12", iss(phase=None, labels=["decision"])) == ([], [])
