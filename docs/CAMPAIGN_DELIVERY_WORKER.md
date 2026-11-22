# Campaign delivery worker

Campaign creation and recipient preparation are browser operations. External delivery is performed only by the explicit CLI worker:

```powershell
php scripts/communications/run-campaign-worker.php 100
```

The numeric argument is the maximum number of recipients processed in one run (1–500). No scheduler is installed by the application. Production operations must configure and monitor the scheduler separately after provider acceptance.

The worker refuses to run unless `MESSAGING_MODULE_ENABLED=1`. It also requires the configured channel for every selected campaign type: Twilio for SMS, and SendGrid or SMTP for email. Credentials are read from the private environment and are never returned by the worker.

Before contacting a provider, each recipient is durably reserved as `OUTCOME_UNKNOWN_PROVIDER_ATTEMPT`. A confirmed result changes that row to `sent` or `failed`. If the worker or database stops after provider contact, the reserved row remains failed/unknown and is never automatically replayed. An operator must reconcile the provider record before preparing a replacement campaign.

The worker holds a non-blocking database advisory lock, processes due scheduled campaigns and already queued campaigns, records provider acceptance per recipient, and derives campaign totals from those persisted outcomes. Provider configuration, MariaDB integration, scheduling, monitoring, reconciliation and actual delivery still require staging acceptance before production activation.
