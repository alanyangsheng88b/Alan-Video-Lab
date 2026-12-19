## ADDED Requirements
### Requirement: Initial landscape access to native timeline tools
The standard Claude editing workspace MUST display its original timeline
toolbar within the initial 844×390 landscape viewport without shrinking the
subtitle control below a 44×44 CSS-pixel touch target.

#### Scenario: Add and undo a subtitle without scrolling to the toolbar
- **WHEN** a user opens the main editor at 844×390 and taps the visible add-subtitle control
- **THEN** the native subtitle track gains one clip with no automatic scroll required
- **AND** undo restores the original clip count
- **AND** eight physical tracks plus the background display proxy remain present in their established order
