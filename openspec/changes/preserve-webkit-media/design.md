## Decisions
Only the known Blob/File preparation error permits one binary retry. Limit all media together to 32 MiB; use one ten-second read deadline. Keep native media unlimited by this fallback policy. Never retry a quota error or user-aborted transaction. Keep waiting for commit, not just put success. Reject malformed byte records before replacing a project. Older native-file records stay readable.

## Limits and rollback
The fallback representation is private to local storage. Older readers cannot reconstruct those records and should not overwrite them. Preserve a backup of source recordings. No behavior is inferred for physical iOS devices.
