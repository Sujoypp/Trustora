## Implementation Plan: TRUSTORA Escrow Workspace (Phase 1, Arc Testnet)

### Summary
A milestone escrow workspace on Arc Testnet (chain 5042002, test USDC with no real value): an escrow contract plus a dashboard that reads that contract live. Phase 1 = escrow with milestones, work submission, payer-approved release and disputes. AI evaluation and Agent Payments are Phase 2. The current Mainnet app stays unchanged until the user approves.

### Mainnet app: what happens
- trustora.top stays exactly as deployed (a snapshot of the last build).
- The Vercel deploy tool publishes to the same project address: deploying a testnet build from THIS project would replace the live Mainnet site. Nothing is deployed from this project during Phase 1.
- Recommended: build Phase 1 in a NEW Arc Studio project (own address); copy the design system (palette, fonts, logo) and testnet-safe wallet plumbing. This project and contract 0x2cfE...6dDa stay frozen.
- Alternative (not recommended): same project behind a build flag; risky because chain constants are fixed to Mainnet across many files.

### Architecture
- Blockchain: Arc Testnet only (chain 5042002), registry testnet USDC 0x3600...0000 (6 decimals), registry RPC and explorer. Test USDC from Circle's public faucet (link only). The app refuses other chains.
- Contract: new self-contained TrustoraEscrow (one contract, no imports, Remix-friendly).
  - Payer creates an agreement with payee, optional arbiter, 1-20 milestones (amount, due date, description) and funds the total in one transaction (exact-deposit check).
  - Payee submits work per milestone: deliverable link + hash stored, event emitted (no file upload).
  - Only the payer approves and releases a milestone; payer can also request changes or dispute.
  - Disputes: either party can dispute a submitted milestone; payee can dispute after a review window with no payer response. Arbiter resolves with a payout split (0..amount). 30-day arbiter timeout -> either party settles 50/50. Payer approve / payee refund still allowed during a dispute.
  - Exits: payee can decline or refund anytime; payer can reclaim a never-submitted milestone after due date + grace.
  - Safety: non-reverting payouts with pull-claim fallback (blocked address cannot lock funds), reentrancy guard, checks-effects-interactions, custom errors, per-user id lists, no owner, no fees, no upgrade path.
- Backend: none in Phase 1.
- Frontend: same dark design system on the new project. Sidebar / phone bottom bar: Overview, Agreements, Submissions, Disputes (Agent Payments and AI hidden until Phase 2).
  - Overview: real totals from the contract for the connected wallet, split by payer / payee role: Escrowed (locked), Pending approval (submitted milestones), Released (paid out).
  - Agreements: milestone timeline per agreement (Funded, Submitted, Approved or Disputed, Released) with ONE next action per role; create-agreement form (approve USDC, then create).
  - Submissions: payee submit queue and payer review queue.
  - Disputes: open disputes with arbiter resolve, mutual exits, 30-day settle, claim.
  - Every transaction: progress window, clear failure messages, testnet explorer link. If the contract is not deployed or the chain is wrong: setup / error state, never invented numbers.
- Wallet: ConnectKit, wagmi locked to 5042002.

### What needs what
| Item | New contract | Backend / external | Audit |
|---|---|---|---|
| Phase 1 escrow, submit, release, disputes | Yes | No | AI-assisted review + tests now; independent audit before any Mainnet use |
| Dashboard with real data | No | No | No |
| Phase 2 AI evaluation (advice only; human approval for every release) | No | Yes: server calling a model, API key never in browser | Review of prompt and data exposure |
| Phase 2 Agent Payments | Likely (Arc agent standards) | Probably | Yes |

### Files to Create
1. contracts/TrustoraEscrow.sol - Phase 1 escrow contract.
2. contracts/test/*.t.sol - Foundry tests: every function and revert, access control, every milestone state, timing edges, blocked-payout fallbacks, reentrancy, invariants (balance equals owed, no double payout).
3. src/lib/abi/escrow.ts - generated from the compiled artifact.
4. src/lib/network.ts, src/config.ts - Arc Testnet only, chain-mismatch guard.
5. src/hooks/useAgreements.ts - batched reads (Multicall3 if present, else plain reads).
6. src/hooks/useEscrowTx.ts - allowance, simulate, sign, confirm, decoded revert messages.
7. src/pages/OverviewPage.tsx, AgreementsPage.tsx, SubmissionsPage.tsx, DisputesPage.tsx.
8. src/components/MilestoneTimeline.tsx, NextActionButton.tsx, AgreementForm.tsx, SubmitWorkForm.tsx, DisputePanel.tsx.
9. Shell: sidebar, bottom bar, header, landing, README adapted from the current design system.
10. scripts/test-onchain.ts - local integration test of the app's ABI against the compiled contract.

### Build Sequence
1. User approves the plan and creates the new project.
2. Write TrustoraEscrow.sol; security review, functional review, Slither; fix findings (max two review rounds); write and run Foundry tests.
3. Generate the app's contract interface from the compiled artifact.
4. Build the testnet-only shell, wallet and network guard.
5. Build contract reads and the transaction helper.
6. Build Overview, Agreements, Submissions, Disputes and the creation form.
7. Run the local integration test (create, submit, approve, dispute, resolve, claim through the app ABI); lint, typecheck, simulated-browser render of every screen, production build.
8. Deploy to Arc Testnet only when the user says "deploy"; never touch Mainnet.

### Done When
- [ ] Contract compiles, all tests pass, reviews clean or leftovers disclosed.
- [ ] Local integration test passes through the app's real contract interface.
- [ ] After a testnet deployment, a user can create, fund, submit, approve, dispute and resolve from the dashboard with test USDC.
- [ ] Every number on screen comes from the contract; no placeholder data.
- [ ] No AI or Agent Payments UI; current Mainnet app unchanged.

### Decisions needed from the user
1. New project (recommended) or this one?
2. Arbiter: payer names the arbiter, payee sees it first and can decline. OK?
3. Windows: 7-day review, 7-day grace for unsubmitted milestones, 30-day dispute fallback. Different values?
4. Deliverables: links + file hashes only, no storage. OK for Phase 1?

## Ready to build?
