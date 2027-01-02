---
name: bank-reconciliation
description: Matches the acquirer's settlement file against our captures and explains each difference. Use it when a settlement does not add up or before closing the day.
metadata:
  title: Bank reconciliation
  icon: 🏦
  tags: payments, reconciliation
  audience: dev, ops
  targets: copilot, any
  status: draft
  version: "1.0.0"
  author: Payments squad
  updated: 2027-01-01
---

# Bank reconciliation

> Fictional example.

1. Ask for the settlement file and the captures of the same dates. Stop if either is missing.
2. Match by provider reference. Use amount and date only to suggest a match, never to confirm it.
3. Classify each difference:

| Difference | Usual cause |
|---|---|
| Capture without settlement | Settled the next day, or rejected |
| Settlement without capture | Lost event in payments-api |
| Different amount | Fee, partial refund or currency conversion |

4. Return a table with reference, both amounts, difference, cause and next step, and check that the differences add up to the total gap.

Do not correct the ledger: propose the reversing entry for a person to approve.
