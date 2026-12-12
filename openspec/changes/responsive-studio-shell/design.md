## Context
The editor constructs controls and binds their handlers before installing its responsive shell. Replacing those controls would break editor state. Existing narrow landscape rules also force two sidebars alongside the monitor.

## Goals / Non-Goals
Keep the screen usable through rotation, put the first desktop track in reach and preserve all advanced tools. Do not alter clip serialization, rendering, model assets or preview resolution policy.

## Decisions
- Reorder existing nodes in document order so keyboard and visual order agree. Keep starter cards in balanced rows; reserve compact labels for secondary details.
- Use one compact breakpoint in CSS and the menu event handlers. Open panels on demand instead of squeezing the monitor between sidebars. In short landscape reserve a single transport row and keep its controls inside it.
- Synchronize disclosure state with the real panel classes, including openings from the primary navigation. Escape restores focus to the opener. Native buttons keep their original handlers.

## Risks / Trade-offs
The professional sidebar view now requires a wider window; the same tools remain one tap away on tablets. Test responsive resizing on an already populated project and test keyboard access, not only initial mobile display. Revert the isolated shell change to restore previous ordering.

## Reference adaptation

The compact shell uses a navy palette with cyan active states on five actions: character, scene, timeline, science and AI. Export stays directly accessible in the header. Move the original select, orbit, reset, transform, bone and IK controls to hideable rails, leaving advanced options behind 高级 on the smallest screens. Preserve the original desktop toolbar order via DOM anchors. Only expose camera operations supported by the current renderer, never simulated point-of-view modes or sample timeline tracks. The timeline sits directly below the monitor and is followed by five character actions, recording and four starter examples. These shortcuts invoke the existing motion library and history rather than a separate animation engine.
