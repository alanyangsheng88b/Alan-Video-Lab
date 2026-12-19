# Browser preview: first-frame diagnosis

Use Playwright's documented browser install for this repository's normal test:
`npx playwright install --with-deps chromium webkit`. Prefer the installed
browser and the repository launch options over a manually unpacked binary.

For optional, independently managed serverless Chromium, the executable
alone is not the browser graphics runtime. Use the installed vendor
package's `executablePath()` extraction in a clean, isolated temporary
directory, then confirm its matching SwiftShader EGL/GLES/Vulkan files
are present. Invoke only the repository's explicit graphics flags for
controlled local testing. Do not copy broad convenience flags that lower
isolation or disable web security. Do not use the @sparticuz package in
the product runtime or replace the normal CI browser.

Before editing the renderer, record:

1. Exact Git build SHA and browser version; viewport and graphics args.
2. WebGL2 context support and unmasked renderer when available.
3. The actual canvas's opaque varied pixels and its committed frame marker;
   a marker, DOM visibility, or a successful browser launch alone is not a
   painted scene. Avoid continuous Canvas2D readbacks when measuring timing.
4. Browser logs and screenshot for blank and usable cases; independently
   compare another browser engine. Do not raise the timeout or lower image
   quality in response to missing software graphics capabilities.

If WebGL2 is unavailable or rendering fails, users can still access the
editor and their project; the viewport reports failure and offers preview-only
retry. An actual successful frame, not a click or a mock marker, removes
this message. There is no promise to render a 3D scene on a browser whose
graphics stack cannot initialize.
