## Context
A native disclosure may insert a browser-owned wrapper between the details and its visible children. The inspector also shares one scrolling container across AI creation, scenes and clip controls.

## Goals / Non-Goals
Make first edits reachable without hunting through long panels. Do not duplicate the inspector or register a second set of editing commands.

## Decisions
Group only real recording controls into a nested grid. Reuse existing input nodes and keep the three timing fields together on selection refresh. Make section navigation sticky inside the inspector, retaining its resize handle, close action and keyboard order.

## Risks / Trade-offs
A sticky bar consumes vertical space; verify it remains usable on compact and desktop layouts, and verify edits survive viewport transitions. A single revert restores the prior shell.

## Layout safeguards
Keep inspector flex children at their content height instead of compressing the properties container beneath the next disclosure. Use a theme-aware select background and chevron so WebKit does not draw dark-theme labels on white native controls. Preserve the existing DOM listeners, option values, sticky handle and panel scroll; only the shell controls navigation.
