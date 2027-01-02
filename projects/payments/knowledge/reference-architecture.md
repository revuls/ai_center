---
name: Payments architecture
description: "Components, integrations and constraints of the payments system. Use it for technical designs and reviews."
icon: 🏗️
kind: architecture
tags: [architecture, payments]
audience: [all]
targets: [any]
status: draft
version: "1.0.0"
author: Payments squad
updated: 2027-01-01
---

> Fictional example.

## Components
| Component | Responsibility | Technology |
|---|---|---|
| payments-api | Authorizations, captures and refunds | Node.js + TypeScript |
| reconciler | Daily matching of settlements and captures | Node.js batch job |
| ledger | Immutable record of movements | PostgreSQL |

## Constraints
- Card numbers never reach our systems: only the provider's token is stored.
- Every write operation takes an idempotency key.
- Amounts are integers in the minor unit (cents), always with their currency.
- Ledger entries are never updated or deleted: errors are fixed with a reversing entry.
