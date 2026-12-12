# Superpowers — GitHub Native adaptation v1.0
Upstream: https://github.com/obra/superpowers/tree/v7.1.0 ; release https://github.com/obra/superpowers/releases/tag/v7.1.0 ; MIT license https://github.com/obra/superpowers/blob/v7.1.0/LICENSE (Copyright 2025 Jesse Vincent). Checked 2026-12-12. The upstream README lists native integrations including Codex App/CLI; this project is an original documentation adaptation for ChatGPT connected GitHub, not an installed native plugin, not a vendored implementation, and has no automatic skill invocation.

| Upstream skill | GitHub Native procedure | Evidence |
|---|---|---|
| brainstorming | Restate goal, constraints, alternatives and acceptance; ask only material unanswered questions | proposal.md, design.md |
| writing-plans | Ordered small tasks with file paths, test commands and dependencies | tasks.md |
| using-git-worktrees | Replace local worktrees with isolated refs, compare and expected-SHA updates | branch / compare |
| test-driven-development | Write behavior regression, run Actions RED, minimal fix, GREEN, refactor | linked commits and runs |
| systematic-debugging | Reproduce, inspect logs, form one hypothesis, change minimally, verify | issue or task evidence |
| subagent-driven-development / executing-plans | Delegate only if actual agent tooling exists; otherwise execute sequentially | explicit reviewer/worker identity or self-review |
| requesting-code-review / receiving-code-review | Inspect diff, specs, security, tests, regressions; resolve critical findings | PR review or documented self-review |
| verification-before-completion | Read current-head Actions jobs and individual test results; record skipped/failed/unavailable | run links |
| finishing-a-development-branch | Open PR, obtain preview and owner approval, verify merge/deployment, update memory | PR, deploy SHA, state |

No agent impersonation, local tool claims, or invented test output. For documentation-only work use validation checks rather than pretending an application RED test was necessary. If tools cannot execute steps, keep the task open. Upstream skills may be read by tag when relevant; project policy and user authorization govern execution.
