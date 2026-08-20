# Customer Transaction Agent — Design System

## Product context

Customer-facing digital-wallet assistant for reviewing payments, detecting accidental duplicate
transfers, confirming support actions, and checking dispute status. The primary user is a wallet
customer who needs a calm, unambiguous explanation of account activity. The database is the source
of truth; the interface must distinguish verified records from proposed actions.

## Page architecture

Single responsive application page:

- Compact top bar with product name, environment badge, and demo user identity.
- Main two-column desktop layout; single-column mobile layout.
- Left/main: conversation timeline, suggested prompts, message composer, and approval card.
- Right: account snapshot, recent transaction list, possible-duplicate comparison, and support cases.
- Clear loading, empty, error, and success states.

## Visual direction

Trustworthy contemporary fintech UI. Calm rather than corporate. Avoid the dense operations-
dashboard appearance of an internal admin tool. Use generous whitespace and concise, human copy.

## Tokens

- Font: Inter, ui-sans-serif, system-ui, sans-serif.
- Canvas: #F5F7F4.
- Surface: #FFFFFF.
- Primary ink: #18352B.
- Secondary ink: #52665F.
- Muted line: #DCE4DF.
- Brand: #176B4D; hover #11543C; pale #E7F3ED.
- Accent/warning: #B56A16; pale #FFF4E3.
- Danger: #B33A3A; pale #FDECEC.
- Success: #247A52; pale #E9F6EF.
- Radius: 10px controls, 16px cards, 22px major panels.
- Shadow: 0 12px 36px rgba(22, 53, 43, 0.08).
- Spacing: 4, 8, 12, 16, 20, 24, 32px rhythm.

## Components

- Buttons: solid green primary; white outlined secondary; text-only tertiary. Minimum 44px height.
- Inputs: white background, 1px muted border, green focus ring, 12px radius.
- Transaction row: merchant avatar, recipient, timestamp, amount, status badge, transaction ID.
- Chat bubbles: customer uses deep green; assistant uses white with subtle border.
- Approval card: pale amber, explicit transaction ID, impact copy, confirm and cancel actions.
- Status badges: compact rounded pills; never rely on color alone.

## Motion and accessibility

- 150–220ms transitions for hover, focus, and panel appearance.
- Respect reduced-motion preferences.
- Visible keyboard focus, semantic headings, labeled controls, and WCAG AA contrast.
- Responsive breakpoint at 900px; right-side records move below chat on smaller screens.

## Content and data constraints

- Render only values returned by the backend API; do not invent balances, cards, merchants, cases,
  dates, totals, alerts, or transaction IDs.
- A newly created user begins with an empty transaction list and empty support-case list.
- Empty states should explain the exact API or interface action that populates the section.
- Duplicate evidence appears only after the backend returns matching transaction records.
- Never claim a refund was issued. Confirmation creates a support case under review.
- Confirmation must use the same conversation thread.
- Development user selection must be clearly labeled as local development mode, not authentication.
