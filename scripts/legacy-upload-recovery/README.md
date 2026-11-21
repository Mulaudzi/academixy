# Legacy and batch upload cleanup verification

Only new synthetic Docker checkpoints on the local named-pipe desktop-linux engine.
No production configuration, real data, provider actions, migrations or volume removal.
Prepare a new snapshot/network/build, run storage-recovery fixtures once, then run
`python scripts/legacy-upload-recovery/run.py <run> negative` against the original,
or `fixed` and `browser` against a fresh repaired-source snapshot/build. Each action
has one immutable output/source/control directory. Never replay completed fixtures.

The transparent local MySQL proxy records no credentials/SQL payloads. It captures
exact newly owned bytes before COMMIT, observes the real database OK, then either
drops the connection or substitutes an explicitly synthetic transport error while
keeping the connection alive. A subsequent successful real ROLLBACK may be a no-op.
It can also disconnect before forwarding COMMIT. This is transport fault injection,
not a mocked commit or actual database rejection. Negative probes repair only their
new synthetic committed files from the exact pre-COMMIT captures, retaining ownership.

The fixed contract preserves independent definite partial successes/failures. On
uncertainty it retains the confirmed prefix, returns503 with per-item outcomes,
stops processing and marks the untouched suffix NOT_STARTED for this request only.
There is no durable operation identity, exactly-once, cross-tab or blind batch retry
guarantee. Unknown items must not be inferred failed or retried as a whole batch.

The three-engine browser tests exercise actual same-origin browser HTTP against the
compiled app/API, SQL and private files. No nonfinancial batch screen currently exists;
the tests do not claim product UI acceptance or add a placeholder. Communications and
unused generic uploader components remain outside this batch. Redacted traces and
screenshots are retained outside containers. Raw temporary credential buffers are
removed even if sanitization fails. Host capacity guard4GiB and original quota guard
2GiB remain; all historical evidence and volumes must be preserved.
