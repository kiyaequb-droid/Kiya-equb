# Kiya Equb

A community savings-circle platform prototype, beginning with the needs of Equb groups in Bule Hora, Ethiopia.

## Current milestone

This repository contains the first responsive web foundation:
- React + TypeScript + Vite
- Dark, gold-accented Kiya Equb visual system
- Responsive dashboard shell and navigation
- Sample Equb circles, contribution and payout overview
- Local-only create-circle interaction for UI testing

**Important:** all figures and activity shown in the interface are sample data. This prototype does not collect deposits, transfer money, verify payments, or store real member information.

## Development

Requirements: Node.js 20+ and npm.

```bash
npm install
npm run dev
```

Build and type-check:

```bash
npm run build
npm run typecheck
```

## Planned architecture

- Web: React, TypeScript, Vite
- Mobile: React Native (planned)
- Backend: Supabase Auth, Postgres and Storage (planned; shared by web and mobile)
- Hosting: Vercel
- Source control: GitHub

## Product principles

1. Make contribution schedules, turns, and group rules understandable.
2. Support configurable daily, weekly, and monthly circles.
3. Treat payout order (fixed or draw-based) as a group-level rule, not an assumption.
4. Keep a clear audit trail for membership, contributions, and payout events.
5. Enforce access with explicit database Row Level Security policies.
6. Never expose Supabase service-role credentials in a browser or mobile client.

## Before handling real funds

Confirm applicable Ethiopian regulatory requirements, payment-provider arrangements, group bylaws, dispute handling, member consent, and operational responsibilities. Payment evidence must be independently verified; a screenshot alone is not proof of settlement.
