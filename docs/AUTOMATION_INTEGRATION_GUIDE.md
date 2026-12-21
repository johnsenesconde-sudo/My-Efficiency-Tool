# Automation integration guide

Real Estate OS reuses the existing Acquisitions Call Analyst and Dead Lead Reactivation consoles.

## Modes

- Mock: local sandbox work does not call n8n.
- Connected Test: the existing authenticated backend routes may call the approved n8n webhooks.

The browser cannot supply a webhook URL. Secrets stay in server-side environment variables.

## Existing workflows

1. AI Acquisitions Call Analyst V2.0
2. AI Dead Lead Reactivation V1.2

A live pass has not been verified for either workflow.

## Placeholders

The remaining Real Estate OS automation cards are marked Not Implemented. They have no registered workflow export.

## Five9

Synthetic event tests do not mean Five9 is connected. Hosted n8n cannot reach localhost. Do not mark Five9 connected from local simulation alone.

## Safety

Sandbox automations must not send email, SMS, calls, contract execution, or CRM updates.
