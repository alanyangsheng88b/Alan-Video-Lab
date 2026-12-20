## ADDED Requirements
### Requirement: Verified default Alan model
The enabled packaged candidate SHALL choose the original Alan V11.3 Medium for a new Alan project without a prior model choice.
#### Scenario: New project with an available original
- **WHEN** an enabled candidate creates an Alan project without explicit model preferences
- **THEN** it loads the digest-validated original Medium file and exposes its actual supported capabilities.

### Requirement: Explicit model preference and truthful failure
The candidate SHALL honor an existing project's explicit asset and SHALL NOT apply an unapproved fallback on a missing or invalid packaged default.
#### Scenario: Original missing or explicit tier saved
- **WHEN** the original cannot be loaded or the selected project already has a model
- **THEN** it shows a truthful error and deliberate alternative in the former case, or preserves the explicit choice in the latter case.
