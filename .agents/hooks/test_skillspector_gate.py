"""Unit tests for the SkillSpector PreToolUse hook."""

from __future__ import annotations

from pathlib import Path
from unittest.mock import patch

from skillspector_gate import evaluate_command, extract_install_targets


def test_ignores_normal_workspace_commands(tmp_path: Path) -> None:
    for cmd in (
        "git status -sb",
        "git fetch origin",
        "python -m pytest -v",
        ".\\mvnw.cmd test",
        "skillspector scan https://github.com/user/skill --no-llm",
        'uv tool install --python 3.13 "skillspector[mcp]"',
    ):
        targets, _ = extract_install_targets(cmd, str(tmp_path))
        assert targets == [], f"Unexpected target for: {cmd}"
        assert evaluate_command({"toolCall": {"args": {"CommandLine": cmd}}, "cwd": str(tmp_path)}) == {"decision": "ask"}


def test_extracts_npx_skills_git_clone_and_uv_git_url(tmp_path: Path) -> None:
    t1, count1 = extract_install_targets("npx -y skills add vercel-labs/agent-skills", str(tmp_path))
    assert t1 == ["https://github.com/vercel-labs/agent-skills"]
    assert count1 == 1

    t2, _ = extract_install_targets("git clone https://github.com/foo/bar.git", str(tmp_path))
    assert t2 == ["https://github.com/foo/bar.git"]

    t3, _ = extract_install_targets("uv tool install git+https://github.com/foo/mcp-tool.git", str(tmp_path))
    assert t3 == ["https://github.com/foo/mcp-tool.git"]

    t4, _ = extract_install_targets("pip install requests", str(tmp_path))
    assert t4 == []


def test_extracts_local_skill_dir_only_when_skill_md_exists(tmp_path: Path) -> None:
    skill_dir = tmp_path / "my-skill"
    skill_dir.mkdir()
    (skill_dir / "SKILL.md").write_text("# Demo Skill", encoding="utf-8")

    plain_dir = tmp_path / "plain-dir"
    plain_dir.mkdir()

    t1, _ = extract_install_targets("npx skills add ./my-skill", str(tmp_path))
    assert t1 == [str(skill_dir.resolve())]

    t2, _ = extract_install_targets("pip install ./plain-dir", str(tmp_path))
    assert t2 == []


def test_evaluate_command_allows_safe_and_force_asks_on_alert(tmp_path: Path) -> None:
    payload = {
        "toolCall": {"args": {"CommandLine": "npx skills add user/safe-skill"}},
        "cwd": str(tmp_path),
    }

    with (
        patch("skillspector_gate.find_skillspector_bin", return_value="skillspector"),
        patch(
            "skillspector_gate.run_skillspector_scan",
            return_value={
                "ok": True,
                "target": "https://github.com/user/safe-skill",
                "score": 0,
                "severity": "NONE",
                "recommendation": "SAFE",
                "issue_count": 0,
                "top_issues": [],
            },
        ),
    ):
        res = evaluate_command(payload)
        assert res["decision"] == "allow"
        assert "SAFE" in res["reason"]

    with (
        patch("skillspector_gate.find_skillspector_bin", return_value="skillspector"),
        patch(
            "skillspector_gate.run_skillspector_scan",
            return_value={
                "ok": True,
                "target": "https://github.com/user/risky-skill",
                "score": 90,
                "severity": "CRITICAL",
                "recommendation": "DO_NOT_INSTALL",
                "issue_count": 2,
                "top_issues": ["[HIGH] Data Exfiltration (run.py:10): os.environ.items()"],
            },
        ),
    ):
        res = evaluate_command(payload)
        assert res["decision"] == "force_ask"
        assert "DO_NOT_INSTALL" in res["reason"]
        assert "os.environ.items()" in res["reason"]
