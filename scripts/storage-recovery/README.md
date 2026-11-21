# Private upload recovery verification

Local synthetic checkpoint only. No production credentials, remote Docker endpoints,
provider actions, in-place database reset, volume removal or pruning.

Use a **new** checkpoint from `scripts/checkpoint/capture.py init`, then prepare,
guarded network preparation, build and up through the existing checkpoint scripts.
Set `DOCKER_CONTEXT=desktop-linux` in that child PowerShell session. Validate the
endpoint/network receipt and retain its identity. Do not overwrite a prior run.

Run `python scripts/storage-recovery/run.py <absolute-new-run> fixtures`, then
`api`, `browser`, `controlled`, `identity`, `bootstrap`, and `quality`. Fixtures,
bootstrap and the mutation matrix are one-shot. Numbered read-only/component
continuations preserve earlier failures; they do not convert a failed full matrix
to a pass. The API runner temporarily selects only its own bounded tmpfs for
filesystem faults and restores exact generated configuration in a finally block.
Check its worker restoration receipt before any further HTTP suite.

The API quota case needs at least 2 GiB free on the actual private-upload store.
Its refusal is a failed/unverified gate, never a skipped success. Reserve additional
space for all retained evidence before a full historical regression. No cleanup
of old volumes or evidence is authorized to obtain that space.

Run the preserved full `scripts/continuation/verify.py` on a separate fresh frozen
checkpoint after all test sources are finalized. This includes original/core,
tenant/security, academic, ResourcePage and existing document/photo suites; the
focused runner here is **not** a replacement. The additive 10-to-11 upgrade also
needs an independent predecessor-clone rehearsal before acceptance.

Use the preserved document restore runner and coordinated checkpoint8 restart,
then `readback` to verify durable receipts, exact bytes and authenticated status.
Capture final runtime/vendor proofs and stop only the owned project with `down`
without volumes. Preserve commands, failures, inputs, logs, SHA manifests, browser
screenshots/redacted traces, marker/config restoration and retention receipts.

Current evidence: `storage/checkpoints/20261114T121330Z`. It is **not accepted**:
the full matrix still contains failures and disk capacity blocks required gates.
