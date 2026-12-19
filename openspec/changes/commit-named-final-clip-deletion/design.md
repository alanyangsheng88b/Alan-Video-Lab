## Context

UI-ED-07; EDIT-02 and PROJECT persistence. Baseline: PR #28 `fa27a8b0d1512319ddc1ffa1938dfb7ca68305b6`. Prior editor commits 600ms after edits and skips the visibility flush when both clips and assets are empty. IndexedDB itself correctly acknowledges only on transaction completion.

## Goals / Non-Goals

- Confirm a last-delete only after a real store commit; handle quick refresh and distinct project keys without guessing whether that commit happened.
- Preserve successful explicit save, undo/redo, asset/file storage, portable format, native projects, packaged samples and older views.
- Do not add a tombstone journal, rewrite general multi-tab saving or claim a hard crash must preserve an uncommitted edit.

## Decisions

- Queue a protected snapshot of the existing named or plain local slot immediately. Protect it with a native beforeunload warning until confirmed; browser policy may suppress this warning outside an active user gesture.
- Capture the write key/title source when queuing, compare only on this critical path within the same native readwrite transaction, and update the local storage revision on an ordinary eligible local commit. A token is trusted only when the corresponding document passes actual hydration. Existing records with no revision are explicitly protected until a normal intentional Save establishes one. An unread or mismatched record fails closed. Avoid a redundant visibility save from a clean local tab; ordinary dirty autosave remains on the existing writer.
- New edits in the protected window supersede the pending receipt and are written in order immediately; an older completion cannot clear the warning for Undo/Redo.
- Test a native delete → durable receipt → reload without adding a waiting delay, canceled refresh while write is deliberately delayed, same-origin later write from another page, previous generic slot, successful Save, retained media/refs and Undo/Redo.
