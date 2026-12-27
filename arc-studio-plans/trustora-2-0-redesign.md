## Implementation Plan: TRUSTORA 2.0

### Summary
A full redesign of TRUSTORA with a new logo, brand, landing page and app shell, on Arc Mainnet (chain 5042). The working wallet, send, receive, swap, bridge, escrow, trust and history code stays. Uniswap, LI.FI, Across and a Lending page are added only where they can be made to genuinely work. Every feature carries an honest status in the UI: Live, Beta or Coming Soon. A feature only reaches Live after its tests pass.

### Before starting
- Reference image has not arrived; re-upload requested. Until then: quiet, high-contrast, generous-space direction.
- The live site (trustora.top) stays unchanged until deploy is requested; a deploy replaces it.

### What each requested feature needs
| Feature | State today | New work | User must provide | Needs audit |
|---|---|---|---|---|
| Premium USDC Wallet | Works | Restyle | Nothing | No |
| Send & Receive, QR, payment requests | Works | Restyle | Nothing | No |
| Transaction History (Sent / Received) | Works | Sent and Received tabs, restyle | Nothing | No |
| Circle Swap | Works | Move into Swap hub | Nothing | No |
| Uniswap | Not built | Live quotes across v3 and v4, price-impact warnings, 1% slippage cap, Permit2, simulation, Universal Router 2.1.2 | Nothing | No new contract |
| CCTP V2 Bridge | Works | Move into Bridge hub | Nothing | No |
| LI.FI Bridge | Not built | Quote, send route transaction from wallet, status tracking, destination checks, simulation | Optional LI.FI API key | No new contract |
| Across | Not built | Public fee quotes plus deposit into Across contract on Arc (Swap API needs a secret key and a server) | Nothing to start; key plus proxy for the Swap API variant | No new contract |
| Lending page | Not built | App Kit Earn for Morpho vaults: vault list, deposit, withdraw, position | Optional Circle API key (server-side only), so keyless | No new contract |
| Smart Escrow V1 | Contract written, 168 tests, two review rounds | Restyle | User deploys and sets address | Yes, independent audit |
| Trust Score and Passport | Works from real records | Restyle | Escrow contract for deal history | No |
| Escrow V2, Circle Gateway | Not live | Coming Soon cards only | Nothing | No |

### Decisions needed
1. Lending scope: Earn only, or also Borrow (cirBTC collateral, liquidation risk). Recommendation: Earn only first.
2. Across route: public quotes and deposit now, or key plus proxy later.
3. Brand direction: from the reference image, or choose color and mood.
4. New integrations show Beta until the user confirms a real small transaction.

### Architecture
- Blockchain: Arc Mainnet only, Circle USDC (6 decimals), fees shown in USDC.
- Contracts: no new contracts besides the user-deployed escrow.
- Frontend: new design system and shell; tokens drive dark and light themes; Dark/Light toggle in the top bar; mobile-first with bottom bar on phones and sidebar on larger screens.
- Navigation: Overview, Wallet (Send, Receive, Activity), Trade (Swap hub: Circle and Uniswap; Bridge hub: CCTP V2, LI.FI, Across), Earn (Lending), Trust (Escrow, My Deals, Trust Score, Trust Passport), Settings.
- Landing: new hero, product groups, how-it-works, live-status panel from real feature states, Coming Soon cards.
- Integration safety: outside quotes are untrusted; verify destination contract and chain, set deadlines, bound slippage, simulate from the user's address, refuse to send on failed simulation, decode errors, link every transaction to the explorer.
- Backend: none; anything needing a secret key is marked "needs a server" and not shipped.

### Files to Create/Modify
1. src/index.css, tailwind.config.js, index.html: tokens, themes, fonts.
2. src/components/Logo.tsx, public/favicon.svg: new logo.
3. src/components/shell/*: top bar, sidebar, phone bar, theme toggle, status chips.
4. src/pages/Landing.tsx and src/components/landing/*.
5. src/pages/*: Overview, Wallet, Activity, Escrow, Deals, TrustScore, Passport, Settings restyled.
6. src/pages/trade/SwapHub.tsx, UniswapPanel.tsx, src/lib/uniswap/*.
7. src/pages/trade/BridgeHub.tsx, LifiPanel.tsx, AcrossPanel.tsx, src/lib/lifi.ts, src/lib/across.ts.
8. src/pages/Lending.tsx, src/lib/earn.ts.
9. src/lib/featureStatus.ts: single table of Live, Beta, Coming Soon states read by the UI.
10. scripts/test-*.ts: updated flow and render tests plus quote and simulation checks.
11. README.md, .env.example.

### Build Sequence
1. Confirm direction and decisions; re-upload image.
2. Design system, logo, landing, shell; port Wallet, Send, Receive, Activity; run existing tests.
3. Move Circle Swap and CCTP V2 into hubs.
4. Uniswap: quotes, price-impact limits, Permit2, simulation, revert decoding; test against live pools and state-override simulations.
5. LI.FI then Across: test quote and status against live APIs; simulate transactions.
6. Lending page with Earn; live vault data and risk notes.
7. Restyle Escrow, My Deals, Trust Score, Trust Passport.
8. Lint, typecheck, contrast in both themes, click, navigation and flow tests, production build, simulated-browser render of every screen.
9. Deploy only on request.

### Done When
- [ ] New landing, logo and shell work in both themes and on phones.
- [ ] Every existing integration still works with its tests passing.
- [ ] Uniswap, LI.FI, Across and Earn pass quote tests and simulation; each shows Beta until the user confirms a real small transaction.
- [ ] Escrow shows "not set up" until deployed and configured; never invented data.
- [ ] Escrow V2 and Circle Gateway appear only as Coming Soon.

## Ready to build?
