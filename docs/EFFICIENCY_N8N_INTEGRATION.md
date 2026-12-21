# Connect Efficiency to n8n

Current-state note, 21 December 2026: this guide remains the Email Assistant integration procedure. Some status sentences below are older than the current app. Confirm what is implemented in `docs/PROJECT_STATUS.md` before treating a sentence here as current. Dead Lead and Acquisitions contracts are in `docs/AUTOMATION_REGISTRY.md`. This audit did not import, activate, or deploy anything.

This guide is for the person clicking the buttons. Nothing in this file is a password or a key. The live n8n workflow has not been changed, imported, or switched on.

Efficiency still does not send email. The new workflow file also does not send the HTML dashboard. Gmail draft creation is still in the workflow, and a draft is not a sent message.

## What is already on this computer

- The current production export is saved unchanged at `docs/n8n/AI_Email_Sorter_V3_1_5_Dashboard_Mode_Fixed.json`. Do not import this file over the live workflow.
- A new file, `docs/n8n/AI_Email_Sorter_V4_0_Efficiency_Integration.json`, is ready to import later as a separate workflow. It has not been imported.
- The mailbox tables are already in the Supabase project. Do not run the SQL file again and do not drop those tables. Personal task status is stored in `task_states`.
- The server functions are in `supabase/functions`. They are not deployed yet. The Supabase CLI on this computer is not logged in, so deployment was not attempted against the live project.
- There is no n8n address and no integration secret in the app. Until you add those in Supabase, the screen says **Integration not configured**.

## Test address and production address

n8n gives every webhook two addresses.

- Test address, used only while you are in the n8n editor with the workflow listening: `https://YOUR-N8N-DOMAIN/webhook-test/efficiency-inbox-sync`
- Production address, used after you deliberately activate the workflow: `https://YOUR-N8N-DOMAIN/webhook/efficiency-inbox-sync`

Do not activate or publish the new workflow until you have decided it is ready. Leave the current production workflow alone.

## 1. Tables

The tables are already in the project. Do not drop them and do not run the SQL file again.

## 2. Add the server secrets

These are typed into Supabase, not into the Efficiency folder and not into any `VITE_` name.

1. In Supabase, open **Edge Functions**, then **Secrets** (sometimes listed under **Project Settings**).
2. Add these names. You choose the secret values. Do not paste them into chat or into this repository.

| Name | What to put |
| --- | --- |
| `N8N_WEBHOOK_URL` | The n8n address from the section above. Use the test address only while you are listening in the editor. Use the production address only after you activate the workflow. |
| `N8N_TRIGGER_SECRET` | A long random string. The same string goes in the n8n header credential below. |
| `EFFICIENCY_INGESTION_SECRET` | A different long random string. n8n sends this one back to Supabase. |
| `EFFICIENCY_APP_URL` | The Supabase host only, such as `your-project.supabase.co`, with no `https://`. |

Supabase already provides the service-role key to Edge Functions. Do not copy that key into the website, into `.env.local`, or into n8n.

## 3. Deploy the functions

The one command to deploy, after `npx supabase login` in your own terminal:

`npx supabase functions deploy sync-start sync-claim ingest-emails reconcile-actions sync-progress sync-complete test-connection --project-ref ufjtxivpjywjoxwlfgin`

`sync-start` and `test-connection` require the signed-in person. The other functions require the ingestion secret stored in Supabase. They do not use the publishable website key to skip database rules.

Until these are deployed, **Sync Inbox** stays clickable and the page reports that the function was not found. It does not pretend a scan finished.

## 4. Import the new n8n workflow later

1. In n8n, choose **Import from file**.
2. Choose `docs/n8n/AI_Email_Sorter_V4_0_Efficiency_Integration.json`.
3. Import it as a new workflow. Do not replace the live one.
4. Do not click **Active**.

Then, inside that new workflow only:

1. Open the credential for **X-Efficiency-Trigger-Key**. Create a Header Auth credential. Header name: `X-Efficiency-Trigger-Key`. Header value: the same string as `N8N_TRIGGER_SECRET`. Attach it to **Efficiency Webhook Trigger**. The value stays in n8n.
2. Create a second Header Auth credential named **Efficiency Ingestion Bearer**. Header name: `Authorization`. Header value: `Bearer ` followed by `EFFICIENCY_INGESTION_SECRET`. Attach it to the HTTP nodes that call Supabase. Do not type that value into a Code node.
3. On every HTTP node whose address contains `{{EFFICIENCY_APP_URL}}`, replace that placeholder with the same host you stored in `EFFICIENCY_APP_URL`. The address should look like `https://your-project.supabase.co/functions/v1/ingest-emails`.

The new path is `efficiency-inbox-sync`. The app calls it with header `X-Efficiency-Trigger-Key`. n8n answers `202` before the inbox scan. The scan then posts progress and completion to the functions above.

A run that sends no heartbeat for 15 minutes is marked failed so the button is not locked forever.

## 5. What the buttons do

- **Sync Inbox** asks the deployed `sync-start` function to start one run. It does not call n8n from the browser.
- **Health check is not deployed yet** is intentional. Calling the n8n webhook would start a scan, so the test button does not pretend the mailbox is connected.
- Closing the sync panel does not cancel the run.
- Counts on the desk stay at zero until real rows exist. Email text is shown as text, not as a web page.

## What you still have to do

The SQL has not been applied. The functions have not been deployed. The V4 file has not been imported. No webhook address is stored yet. Do not activate the new workflow until you approve it.
