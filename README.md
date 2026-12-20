# YOYA Delivery

YOYA is a local delivery platform with one website and three protected workspaces: customer, administrator, and delivery agent.

## Current implementation

- React + TypeScript + Vite frontend
- Supabase Auth for existing login and signup
- Supabase Postgres with row-level security for delivery records
- Supabase Storage for private payment receipts
- Supabase Edge Function for road-route lookup and server-side price quotes
- Vercel preview deployment from `feat/yoya-delivery-redesign`

## Workspaces

- **Customer:** create delivery requests, share pickup and recipient GPS coordinates, view price and bank details, upload payment receipts, and follow order status.
- **Admin:** review payment receipts, manage agents, manually assign paid deliveries, monitor active agent/customer GPS, and configure pricing and bank details.
- **Agent:** see only assigned jobs, open pickup/destination navigation, share GPS during active work, and update delivery progress.

## Important configuration

Before customers can request a delivery, an admin must configure:
- Base fee (ETB)
- Price per kilometre (ETB)
- Bank name
- Account holder name
- Account number

The current road-distance quote function uses the public OSRM demo routing service. It is suitable for prototyping only; production use needs a contracted routing provider or a self-hosted routing service with an agreed usage policy.

## Development

Requirements: Node.js 20+ and npm.

```bash
npm install
npm run dev
npm run build
```

## Safety and operational notes

- Public signup creates customer accounts only.
- Admin and agent privileges are assigned in the database, never from editable profile metadata.
- Agents cannot browse or self-assign jobs; admins assign them.
- Payment screenshots are evidence for review, not proof of settlement. Admins must verify the bank transaction independently.
- Browser GPS requires permission and an active page. Mobile operating systems may suspend browser location updates in the background; a dedicated agent app or supported background-location service will be needed for dependable always-on field tracking.
- Destination coordinates must be shared by the recipient or selected at the recipient's actual location. GPS cannot infer a person's house or office address from the sender's phone.
- Do not deploy the preview branch to production without explicit approval.
