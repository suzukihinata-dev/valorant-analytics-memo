#!/usr/bin/env python3
"""testfirst-waterfall の運用ルールを強制する Claude Code フック。

使い方（hooks.json から呼ばれる）:
  guard.py bash     PreToolUse(Bash)            git 操作・生成ファイルへの書き込みを検査
  guard.py file     PreToolUse(Edit|Write|...)  生成ファイル（TASK.md など）の編集を検査
  guard.py patch    PreToolUse(apply_patch)     Codex のファイル編集（パッチ）を検査
  guard.py session [codex]  SessionStart        常駐ルールを文脈に追加（codex なら Codex 用のスキル名で）

リポジトリ直下に `.testfirst-waterfall.json` があるときだけ動く（オプトイン）。
違反時は exit 2 + stderr で理由を返す。フック自体の不具合では決してブロックしない。
"""
from __future__ import annotations

import json
import os
import re
import shlex
import subprocess
import sys
from pathlib import Path
from typing import Callable, Optional

CONFIG_NAME = ".testfirst-waterfall.json"
PLUGIN_ROOT = Path(__file__).resolve().parents[2]

DEFAULTS = {
    "agents": ["claude-code"],
    "test_command": None,
    "review": "approve",
    "protected_branches": ["main", "develop"],
    "feature_prefix": "feature/",
    "generated_files": ["docs/TASK.md", "docs/ARCHIVE.md", "docs/DEPENDENCIES.md"],
    "commit_types": ["test", "feat", "refactor", "fix", "docs", "chore", "revert"],
    "task_id_pattern": r"(?:T|R\d+|BL)-\d{4}",
}

HISTORY_CMDS = {"merge", "cherry-pick", "revert", "am", "rebase"}
WRAPPERS = {"sudo", "command", "time", "nohup", "exec", "env"}
FILE_WRITERS = {"rm", "mv", "truncate", "tee", "touch", "unlink"}


# ---------- 設定 ----------

def find_root(start: str) -> Optional[Path]:
    p = Path(start)
    while not p.exists() and p != p.parent:
        p = p.parent
    p = p.resolve()
    if p.is_file():
        p = p.parent
    for d in (p, *p.parents):
        if (d / CONFIG_NAME).is_file():
            return d
    return None


def load_config(root: Path) -> dict:
    cfg = dict(DEFAULTS)
    try:
        cfg.update(json.loads((root / CONFIG_NAME).read_text(encoding="utf-8")) or {})
    except (OSError, ValueError):
        pass
    return cfg


def current_branch(cwd: str) -> Optional[str]:
    try:
        r = subprocess.run(["git", "rev-parse", "--abbrev-ref", "HEAD"], cwd=cwd,
                           capture_output=True, text=True, timeout=5)
        return r.stdout.strip() if r.returncode == 0 else None
    except (OSError, subprocess.SubprocessError):
        return None


# ---------- シェルコマンドの分解 ----------

HEREDOC_RE = re.compile(r"<<-?[ \t]*(['\"]?)([A-Za-z_][A-Za-z0-9_]*)\1")


def extract_heredocs(cmd: str) -> tuple[str, list[str]]:
    """ヒアドキュメント本体を取り出し、`__HEREDOC_i__` に置き換える。"""
    bodies: list[str] = []
    out = cmd
    while True:
        m = HEREDOC_RE.search(out)
        if not m:
            return out, bodies
        delim = m.group(2)
        line_end = out.find("\n", m.end())
        if line_end == -1:
            return out, bodies
        lines = out[line_end + 1:].split("\n")
        body, consumed = [], line_end + 1
        for line in lines:
            if line.strip() == delim:
                end = consumed + len(line)
                break
            body.append(line)
            consumed += len(line) + 1
        else:
            return out, bodies
        token = f"__HEREDOC_{len(bodies)}__"
        bodies.append("\n".join(body))
        out = out[:m.start()] + token + out[m.end():line_end] + out[end:]


def split_segments(cmd: str) -> list[str]:
    """クォートと $( ) の外にある ; && || | & 改行 でコマンドを分ける。"""
    segs, buf = [], []
    i, quote, depth = 0, None, 0
    while i < len(cmd):
        c = cmd[i]
        if quote:
            buf.append(c)
            if c == "\\" and quote == '"' and i + 1 < len(cmd):
                buf.append(cmd[i + 1]); i += 2; continue
            if c == quote:
                quote = None
            i += 1; continue
        if c == "\\" and i + 1 < len(cmd):
            buf.append(cmd[i:i + 2]); i += 2; continue
        if c in ("'", '"'):
            quote = c
        elif cmd.startswith("$(", i):
            depth += 1
        elif c == ")" and depth:
            depth -= 1
        elif depth == 0:
            two = cmd[i:i + 2]
            if two in ("&&", "||"):
                segs.append("".join(buf)); buf = []; i += 2; continue
            prev = cmd[i - 1] if i else ""
            nxt = cmd[i + 1] if i + 1 < len(cmd) else ""
            if c in ";\n|" or (c == "&" and prev != ">" and nxt != ">"):
                segs.append("".join(buf)); buf = []; i += 1; continue
        buf.append(c)
        i += 1
    segs.append("".join(buf))
    return [s.strip() for s in segs if s.strip()]


EXPANSION = "\x01"   # 実行時に展開される `$...` / バッククォートの目印


def mark_expansions(seg: str) -> str:
    """シングルクォートの外にある `$変数` `$(...)` `${...}` とバッククォートに目印を付ける。"""
    out, quote = [], None
    for i, c in enumerate(seg):
        if quote == "'":
            quote = None if c == "'" else quote
            out.append(c)
            continue
        if c == "'" and quote is None:
            quote = "'"
        elif c == '"':
            quote = None if quote == '"' else '"'
        elif c == "`" or (c == "$" and i + 1 < len(seg) and re.match(r"[A-Za-z0-9_{(@*#?!-]", seg[i + 1])):
            out.append(EXPANSION)
            continue
        out.append(c)
    return "".join(out)


def to_argv(seg: str) -> list[str]:
    try:
        argv = shlex.split(seg)
    except ValueError:
        argv = seg.split()
    while argv and (re.match(r"^[A-Za-z_]\w*=", argv[0]) or argv[0] in WRAPPERS):
        argv = argv[1:]
    return argv


def parse_git(argv: list[str]) -> tuple[Optional[str], list[str], Optional[str]]:
    i, chdir = 1, None
    while i < len(argv):
        a = argv[i]
        if a in ("-C", "-c", "--git-dir", "--work-tree", "--namespace", "--exec-path"):
            if a == "-C" and i + 1 < len(argv):
                chdir = argv[i + 1]
            i += 2
            continue
        if a.startswith("-"):
            i += 1
            continue
        return a, argv[i + 1:], chdir
    return None, [], chdir


# ---------- 規則 ----------

UNVERIFIABLE = object()   # 実行時まで中身が分からないメッセージ


def _resolve(text: str, heredocs: list[str]):
    m = re.search(r"__HEREDOC_(\d+)__", text)
    if m:
        return heredocs[int(m.group(1))]
    if EXPANSION in text:
        return UNVERIFIABLE
    return text


def commit_message(args: list[str], heredocs: list[str]) -> tuple[Optional[str], bool]:
    """(メッセージ, --no-verify 相当があるか) を返す。"""
    msg, no_verify, i = None, False, 0
    while i < len(args):
        a = args[i]
        if a == "--no-verify":
            no_verify = True
        elif a in ("-m", "--message") and i + 1 < len(args):
            msg = msg if msg is not None else args[i + 1]
            i += 1
        elif a.startswith("--message="):
            msg = msg if msg is not None else a.split("=", 1)[1]
        elif a.startswith("-") and not a.startswith("--"):
            for j, ch in enumerate(a[1:], start=1):
                if ch == "n":
                    no_verify = True
                if ch in "mFcCt":
                    if ch == "m":
                        rest = a[j + 1:]
                        if rest:
                            msg = msg if msg is not None else rest
                        elif i + 1 < len(args):
                            msg = msg if msg is not None else args[i + 1]
                            i += 1
                    break
        i += 1
    return (_resolve(msg, heredocs) if msg is not None else None), no_verify


def check_commit(args, branch, cfg, heredocs) -> Optional[str]:
    if branch in cfg["protected_branches"]:
        return (f"`{branch}` ブランチ上でのコミットは禁止です。"
                f"`git switch -c {cfg['feature_prefix']}<タスクID>-<名前> develop` で feature ブランチを切ってください。")
    msg, no_verify = commit_message(args, heredocs)
    if no_verify:
        return "`--no-verify`（`-n`）でのコミットは禁止です。フックや検査を通してください。"
    if msg is None:
        return None
    if msg is UNVERIFIABLE:
        return ("コミットメッセージが変数やコマンド置換（$1、$VAR、$(...) など）で渡されているため、形式を検査できません。"
                "`-m \"<type>(<タスクID>): <内容>\"` のように直接書くか、ヒアドキュメント（$(cat <<'EOF' ... EOF)）で渡してください。")
    subject = msg.strip().splitlines()[0] if msg.strip() else ""
    if subject.startswith(("Merge ", 'Revert "')):
        return None
    pattern = rf"^(?:{'|'.join(map(re.escape, cfg['commit_types']))})\({cfg['task_id_pattern']}\)!?: \S"
    if not re.match(pattern, subject):
        return (f"コミットメッセージの形式が違います: {subject!r}\n"
                f"形式: <type>(<タスクID>): <内容>  type は {', '.join(cfg['commit_types'])}\n"
                "例: test(T-0018): 正しいパスワードで true [red]")
    return None


def check_push(args, branch, cfg) -> Optional[str]:
    protected, prefix = cfg["protected_branches"], cfg["feature_prefix"]
    positional, force, lease, delete, everything = [], False, False, False, False
    skip = False
    for a in args:
        if skip:
            skip = False; continue
        if a in ("-o", "--push-option", "--repo", "--receive-pack", "--exec"):
            skip = True; continue
        if a == "--no-verify":
            return "`--no-verify` での push は禁止です。"
        if a.startswith("--force-with-lease"):
            lease = True
        elif a == "--force":
            force = True
        elif a in ("--all", "--mirror", "--branches"):
            everything = True
        elif a == "--delete":
            delete = True
        elif a.startswith("-") and not a.startswith("--"):
            force |= "f" in a[1:]
            delete |= "d" in a[1:]
        elif not a.startswith("-"):
            positional.append(a)

    if everything:
        return "`--all` / `--mirror` での push は保護ブランチを含むため禁止です。ブランチ名を指定してください。"

    targets = []
    for ref in positional[1:]:
        if ref.startswith("+"):
            force, ref = True, ref[1:]
        if ":" in ref:
            src, dst = ref.split(":", 1)
            ref = dst or src
            delete |= src == ""
        ref = branch if ref == "HEAD" else ref
        targets.append(ref.removeprefix("refs/heads/"))
    if not positional[1:]:
        targets.append(branch)

    if force:
        return "force push（`--force` / `-f` / `+refspec`）は禁止です。feature ブランチで必要なら `--force-with-lease` を使ってください。"
    hit = [t for t in targets if t in protected]
    if hit:
        verb = "削除" if delete else "push"
        return (f"保護ブランチ `{hit[0]}` への直接の{verb}は禁止です。"
                f"feature ブランチを push し、`gh pr create --base develop` で PR を作ってください"
                "（release / hotfix は `--base main` の PR）。")
    if lease and not all(t and t.startswith(prefix) for t in targets):
        return f"`--force-with-lease` は `{prefix}*` ブランチでのみ許可されています。"
    return None


def _is_generated(arg: str, cfg) -> bool:
    a = arg.strip("'\"").removeprefix("./")
    return any(a == g or a.endswith("/" + g) for g in cfg["generated_files"])


def check_generated_write(seg: str, argv: list[str], cfg) -> Optional[str]:
    if not any(Path(g).name in seg for g in cfg["generated_files"]):
        return None
    hit = None
    for m in re.finditer(r">>?\s*(\S+)", seg):
        if _is_generated(m.group(1), cfg):
            hit = m.group(1)
    if argv and hit is None:
        prog = Path(argv[0]).name
        args = argv[1:]
        if prog in FILE_WRITERS:
            hit = next((a for a in args if _is_generated(a, cfg)), None)
        elif prog == "cp" and args and _is_generated(args[-1], cfg):
            hit = args[-1]
        elif prog in ("sed", "perl") and any(a.startswith("-i") or a == "-pi" for a in args):
            hit = next((a for a in args if _is_generated(a, cfg)), None)
    if hit:
        return (f"`{hit.strip(chr(39) + chr(34))}` は GitHub Issue から自動生成されるファイルです。"
                "手で書き換えず、Issue（起票・Assignee・ラベル・Milestone・クローズ）を操作してください。")
    return None


IMP_PLACEHOLDER_MSG = (
    "実装（phase:imp）の Issue は、上流待ち（blocked-by-upstream）の仮 Issue として作れません。"
    "実装の Issue は、詳細設計のテストリストが確定してから、詳細設計の finish で"
    "テストリスト10項目以内ごとに起票します（plan が先に作るのは詳細設計まで）。")


def _issue_labels(argv: list[str]) -> set[str]:
    labels: set[str] = set()
    i = 0
    while i < len(argv):
        a = argv[i]
        val = None
        if a in ("--label", "-l", "--add-label") and i + 1 < len(argv):
            val, i = argv[i + 1], i + 1
        elif a.startswith("--label=") or a.startswith("--add-label="):
            val = a.split("=", 1)[1]
        if val:
            labels.update(x.strip().lower() for x in val.split(",") if x.strip())
        i += 1
    return labels


def check_gh(argv: list[str]) -> Optional[str]:
    """gh issue create / edit で、実装の仮 Issue（phase:imp ＋ blocked-by-upstream）を作るのを止める。"""
    if len(argv) < 3 or argv[1] != "issue" or argv[2] not in ("create", "edit"):
        return None
    labels = _issue_labels(argv[3:])
    if "phase:imp" in labels and "blocked-by-upstream" in labels:
        return IMP_PLACEHOLDER_MSG
    return None


def config_at(path: str) -> Optional[dict]:
    root = find_root(path)
    return load_config(root) if root else None


def check_bash(command: str, cwd: str, cfg: Optional[dict] = None,
               branch_of: Callable[[str], Optional[str]] = current_branch) -> Optional[str]:
    """cfg を省略すると、`cd` や `git -C` で移動した先ごとに設定を探す。"""
    cfg_of = (lambda _d: cfg) if cfg is not None else config_at
    if "*** " in command and patch_paths(command):
        msg = check_patch(command, cwd)
        if msg:
            return msg
    body, heredocs = extract_heredocs(command)
    for seg in split_segments(body):
        argv = to_argv(mark_expansions(seg))
        if argv and argv[0] == "cd" and len(argv) > 1:
            cwd = os.path.join(cwd, os.path.expanduser(argv[1]))
            continue
        here_cfg = cfg_of(cwd)
        if here_cfg:
            msg = check_generated_write(seg, argv, here_cfg)
            if msg:
                return msg
        if argv and Path(argv[0]).name == "gh" and here_cfg:
            msg = check_gh(argv)
            if msg:
                return msg
        if not argv or Path(argv[0]).name != "git":
            continue
        sub, args, chdir = parse_git(argv)
        here = os.path.join(cwd, chdir) if chdir else cwd
        cfg_here = cfg_of(here)
        if not cfg_here:
            continue
        msg = None
        if sub == "commit":
            msg = check_commit(args, branch_of(here), cfg_here, heredocs)
        elif sub == "push":
            msg = check_push(args, branch_of(here), cfg_here)
        elif sub in HISTORY_CMDS and "--abort" not in args:
            branch = branch_of(here)
            if branch in cfg_here["protected_branches"]:
                msg = (f"`{branch}` ブランチ上での `git {sub}` は禁止です。"
                       "保護ブランチへの取り込みは GitHub の PR で行ってください。")
        if msg:
            return msg
    return None


PATCH_FILE_RE = re.compile(r"^\*\*\* (?:Add|Update|Delete) File: (.+?)\s*$|^\*\*\* Move to: (.+?)\s*$", re.M)


def patch_paths(text: str) -> list[str]:
    """apply_patch 形式のパッチが触るファイルのパスを、出てくる順に返す。"""
    return [m.group(1) or m.group(2) for m in PATCH_FILE_RE.finditer(text or "")]


def check_patch(text: str, cwd: str) -> Optional[str]:
    for path in patch_paths(text):
        msg = check_file(path, cwd)
        if msg:
            return msg
    return None


def check_file(path: str, cwd: str) -> Optional[str]:
    if not path:
        return None
    full = Path(path) if os.path.isabs(path) else Path(cwd) / path
    root = find_root(str(full.parent))
    if root is None:
        return None
    cfg = load_config(root)
    try:
        rel = full.resolve().relative_to(root).as_posix()
    except ValueError:
        return None
    if rel in cfg["generated_files"]:
        return (f"`{rel}` は GitHub Issue から自動生成されるファイルです。"
                "手で編集せず、Issue（起票・Assignee・ラベル・Milestone・クローズ）を操作してください。")
    return None


# ---------- エントリポイント ----------

def rules_text() -> str:
    """常駐ルール。スクリプトの隣（リポジトリにコピーした Codex 用）を優先し、なければプラグインの context/ を使う。"""
    for candidate in (Path(__file__).with_name("always-rules.md"), PLUGIN_ROOT / "context" / "always-rules.md"):
        if candidate.is_file():
            return candidate.read_text(encoding="utf-8")
    return ""


def for_codex(text: str) -> str:
    """Claude Code のコマンド名を Codex のスキル名に置き換える（setup は Claude Code 専用）。"""
    text = text.replace("/testfirst-waterfall:setup", "Claude Code の `/testfirst-waterfall:setup`")
    text = re.sub(r"/testfirst-waterfall:([a-z-]+)", r"$testfirst-\1", text)
    return text.replace("`testfirst-waterfall` スキル", "`testfirst-workflow` スキル")


def session_context(cwd: str, agent: str = "claude") -> str:
    root = find_root(cwd)
    if root is None:
        return ""
    cfg = load_config(root)
    rules = rules_text()
    if agent == "codex":
        rules = for_codex(rules)
    branch = current_branch(cwd) or "不明"
    return (f"{rules.rstrip()}\n\n"
            f"- このリポジトリ: {root}（現在のブランチ: {branch}）\n"
            f"- レビューの方式: {cfg.get('review', 'approve')}（approve: 他のメンバーの Approve / self: セルフレビュー）\n"
            f"- テストの実行コマンド: {cfg.get('test_command') or '未設定（.testfirst-waterfall.json の test_command）'}\n"
            f"- 保護ブランチ: {', '.join(cfg['protected_branches'])}\n"
            f"- 自動生成ファイル: {', '.join(cfg['generated_files'])}\n")


def main() -> int:
    mode = sys.argv[1] if len(sys.argv) > 1 else ""
    try:
        payload = json.load(sys.stdin)
        cwd = payload.get("cwd") or os.getcwd()
        if mode == "session":
            agent = sys.argv[2] if len(sys.argv) > 2 else "claude"
            sys.stdout.write(session_context(cwd, agent))
            return 0
        tool_input = payload.get("tool_input") or {}
        if mode == "bash":
            msg = check_bash(tool_input.get("command", ""), cwd)
        elif mode == "patch":
            msg = check_patch(tool_input.get("command", ""), cwd)
        elif mode == "file":
            msg = check_file(tool_input.get("file_path") or tool_input.get("notebook_path") or "", cwd)
        else:
            return 0
    except Exception as e:  # フックの不具合で作業を止めない
        print(f"[testfirst-waterfall] guard error: {e}", file=sys.stderr)
        return 0
    if msg:
        print(f"[testfirst-waterfall] {msg}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
