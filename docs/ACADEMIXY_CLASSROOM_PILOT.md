# Academixy classroom pilot

The Classroom page combines live sessions with a class video and document library. Videos are curated YouTube or Vimeo links. PDFs up to 5 MB download through a school- and class-authorized API. Assignments support a written response, a PDF or both. Existing grade and feedback controls record the teacher's decision. The marking rubric is plain text on the assignment.

## JaaS setup and acceptance

The pilot is limited to the exact IEOSUIA test-school code `cdb8e45382e08`. Authorized staff use their own IEOSUIA sign-in. Learners must be active in the class. Each meeting gives every account a fresh random provider identity that stays stable for that meeting. The ban endpoint has application-wide scope for that random identity. Keep the app isolated from unrelated TAA rooms or document why the provider settings and tenant boundary allow this pilot.

Configure these names through protected server settings.

- `ACADEMIXY_JAAS_APP_ID` and `ACADEMIXY_JAAS_KEY_ID` refer to the registered provider application and key.
- `ACADEMIXY_JAAS_PRIVATE_KEY_PATH` points to the protected PEM outside the repository and document root.
- `ACADEMIXY_JAAS_WEBHOOK_SECRET` authenticates signed participant-joined and participant-left deliveries to `POST /api/learning/jaas-events`.
- `ACADEMIXY_JAAS_PILOT_ENABLED` and `ACADEMIXY_JAAS_PRIVATE_ROOM_VERIFIED` both default off. Enable them on a restricted synthetic installation once authenticated room settings and guest denial have been checked there.

In the JaaS console, verify the registered key for the pilot AppID and configure an HTTPS webhook for `PARTICIPANT_JOINED` and `PARTICIPANT_LEFT` on the isolated Academixy host. Use that endpoint's own signing secret. The receiver validates the raw request body, accepts any matching `v1` signature in a multi-signature header, and rejects duplicate timestamps and signatures outside a five-minute window. Check that a genuine signed event reaches Academixy before interpreting the absence of a learner from the roster.

The removal action commits the local block before requesting the provider ban and kick. A failed provider operation leaves the local block in place and gives the facilitator a retry. Signed events bind provider endpoints to Academixy-issued meeting identities. A command acknowledgement means the provider accepted the request. Confirm disconnection from signed presence and the second browser.

For live acceptance, provision a protected synthetic facilitator and learner. Join from separate browser profiles, capture one valid learner ticket privately, then use **Remove and block re-entry**. Confirm disconnection, rejection of a fresh portal join, rejection of the old still-unexpired ticket at the provider and rejection of the bare room URL without a token in an anonymous browser. Confirm that a different learner can join and that the removed learner can join a different eligible room. Repeat with the provider unavailable and confirm that the UI reports pending provider enforcement. Redact tokens, keys and identifiers from evidence.

## Assessment drafts

The optional tool is restricted to test-school facilitators and a fixed set of curriculum topics. It sends only the chosen topic, grade and assessment type. A draft contains questions, a marking key and a rubric for review. Grade entry remains a separate teacher action. Provider transport is disabled unless `ACADEMIXY_AI_DRAFTS_ENABLED=true`, with a protected `ACADEMIXY_OPENAI_API_KEY` and an allowed `ACADEMIXY_OPENAI_MODEL` configured on the server. The school has a shared budget of 20 attempts per UTC day. No automatic retries or grade changes occur.

## Repeat the isolated checks

With Docker and the local `mariadb:10.6.28` image available, run `python scripts/local/run-learning-test.py`. The fixture owns a fresh loopback database and synthetic school/users. PHP runs with outbound provider transport disabled. Pass `--browser-build` and the path to a local frontend build to add Chrome checks with a simulated Jitsi frame. Run the live browser acceptance above separately for provider behavior.
