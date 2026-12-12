## 1. Scope and regression
- [x] 1.1 Record baseline desktop, tablet and phone layouts and control bounds.
- [x] 1.2 Verify new first-edit, rotation and keyboard tests fail before implementation.
## 2. Implementation
- [x] 2.1 Reuse existing controls and timeline in a responsive first-edit layout.
- [x] 2.2 Fix compact transport clipping, tap targets, drawer semantics and menu focus.
## 3. Validation
- [x] 3.1 Verify Chromium and WebKit layout tests against the production build.
- [x] 3.2 Typecheck, build, validate specs and record remaining limitations.

Test evidence (alpha 11 • baseline 4c98fdb7): the three added layout cases failed on the original Chromium build. The production build then passed all five mobile cases in both Chromium and Playwright WebKit (10/10), TypeScript and strict OpenSpec validation (4/4). At 1440×900 the timeline moved from y=1534 to y=655, at 820×1180 preview width grew from 457 to 806 CSS pixels and the 844×390 transport grew from 23 to 56px, fitting 44px frame buttons. Browser viewports only, not physical devices or a GPU performance claim.

## 4. Reference-guided controls
- [x] 4.1 Reproduce missing compact transform controls using a new browser case before implementation.
- [x] 4.2 Add the five-tab compact bar, real transform/camera rails, action insertion, direct recording and AI prompt access.
- [x] 4.3 Verify all six layout cases in both Chromium and WebKit against the production build (12/12), plus typecheck and strict OpenSpec (4/4). Tested: sidebar mode changes, hiding both rails, timeline extra disclosure, AI prompt focus, point action insertion, actual 2 s timeline and undo, and returning to desktop. Not tested: physical iPhone/iPad or Safari hardware performance.
