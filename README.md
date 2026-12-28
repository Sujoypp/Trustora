# TRUSTORA

**Non-custodial USDC payments and cross-chain liquidity on Arc Mainnet**

TRUSTORA is a payment app built for **Arc Mainnet** (chain ID 5042) and the **Circle USDC** ecosystem. It focuses on speed, transparency and self-custody: send USDC, create shareable payment requests, swap Circle-supported assets and bridge native USDC across chains from one interface.

Built with [Arc Studio](https://studio.arc.io)

## Look and feel

- **Dark and light mode:** a toggle in the top bar (and in Settings under Appearance) switches themes. The choice is saved on this device and the app starts in dark mode. All colors come from theme variables in `src/index.css`.
- `bun run test:contrast` checks every text and background pair of both themes against WCAG AA.

## What is live and what is coming

Every feature carries one honest status in the app (Live, Setup needed or Coming Soon), kept in `src/lib/featureStatus.ts`. Features that are built but have no confirmed real transaction yet are listed as Beta on the landing status board only, not as badges on screens.

**Live**
- **Wallet:** USDC balance, available and locked-in-escrow amounts, Send, Receive with QR codes and payment requests.
- **Transaction History:** sent and received payments with receipts, PDF receipts and exports.
- **Circle Swap** and the **CCTP V2 Bridge**, through Circle App Kit.
- **Trust Score and Trust Passport:** a reputation calculated only from real onchain records.

**Beta** (quotes and safety checks are tested against the live services; a first real transaction has not been confirmed yet)
- **Uniswap** swaps between USDC and EURC across every live v3 and v4 pool, with price-impact warnings, a 1% slippage cap, Permit2 and a simulation before sending.
- **LI.FI Bridge** between Arc and Ethereum, Base, Arbitrum, Optimism, Polygon and Avalanche. A route is refused if it calls an unexpected contract, targets the wrong chain or promises more than you send.
- **Lending:** Morpho vaults for USDC and EURC on Arc through Circle Earn, with live yields, liquidity and risk notes.

**Setup needed**
- **Smart Escrow V1** (create a milestone deal, seller accepts and delivers, the buyer releases payment, refund requests and an overdue reclaim) and **My Deals**: live only after you deploy the escrow contract, see below.
- **Across:** its API now needs a secret key, which a browser-only app cannot keep private. Nothing sends a transaction through Across. LI.FI already includes Across routes.

**Coming Soon** (labeled in the app and not available): Smart Escrow V2 (advanced milestone automation, improved dispute resolution, enhanced payment protection) and the Circle Gateway integration. The Gateway code is kept in the repository but is not routed.

- **Payment contract:** `0x2cfE548823cD4e0dDaA69bAFD15f5bc1F32d6dDa`. Open it on the Arc Explorer from the Smart Contract Inspector. The contract has no owner and no fees. Whether its source is published as verified depends on the deployer submitting it on the explorer; the app only shows "verified" when the explorer reports it.

## Key features

- **Unified USDC balance:** your Arc Mainnet USDC with a USD, EUR or GBP display, a "Circle Native USDC" check, and a "USDC by chain" breakdown for Arc Mainnet, Ethereum, Base and Arbitrum.
- **Send, Receive and Payment Requests:** USDC transfers with quick amounts (10, 50, 100, MAX), saved contacts, a live USDC network fee estimate and a total cost preview. Receive with a QR code and one-click address copy, or create a payment request (amount plus memo) as a shareable link and message.
- **Circle Swap:** swap USDC, EURC and cirBTC on Arc Mainnet with a live rate, quick amounts and a fee preview, using Circle's App Kit.
- **CCTP Native USDC Bridge:** move native USDC between Arc Mainnet and other chains with Circle's Cross-Chain Transfer Protocol, tracked as Initiate, Attestation and Complete, with amount validation against your real source-chain balance.
- **Smart Contract Inspector:** the contract address with one-click copy, network, asset and custody metadata read from the chain, and an Arc Explorer link.
- **Transaction History and Receipts:** a chronological ledger that opens each payment as a slide-over digital receipt (status, amount, time, contract reference, transaction hash), with PDF receipts that carry a QR code and a link to the transaction on the Arc Explorer.
- **Settings:** RPC status, wallet and local data, balance privacy and the large-payment warning.

## Security principles

- **100% non-custodial:** you keep your keys and sign every transaction in your own wallet. The payment contract never holds funds.
- **USDC-first fee transparency:** fees on Arc Mainnet are paid in USDC and are dynamic, so every estimate says so.
- **Real data only:** balances, history and receipts are read from Arc Mainnet and Circle services. There are no mock balances or simulated transactions.
- **Review before you trust:** the contracts in `contracts/` were reviewed with automated and AI-assisted tools and have unit tests, but that is not an independent audit. Get one before they hold meaningful funds.
- **Lightweight interface:** CSS and SVG only, no 3D canvases, tuned for mobile browsers.

## Tech stack

React, TypeScript, Vite, Tailwind CSS, wagmi, viem, ConnectKit, Circle App Kit, Solidity (Foundry).

## Getting started locally

Prerequisites: [Bun](https://bun.sh) and, for the contracts, [Foundry](https://getfoundry.sh). The project uses Bun, so use it instead of npm.

```bash
git clone <your-github-repo-url>
cd <your-repo-folder>
bun install
bun run dev      # start the app on port 5173
bun run check    # lint and typecheck
bun run build    # production build
forge build      # compile the contracts in contracts/
forge test       # run the contract tests
```

## Environment variables

Copy `.env.example` to `.env` and fill in what you have deployed. Restart the dev server after changing `.env`, and add the same variables to your hosting provider before the next build.

- `VITE_TRUSTORA_PAY_ADDRESS_MAINNET`: your TrustoraPay contract on Arc Mainnet. Sending and history stay paused until it is set.
- `VITE_TRUSTORA_PAY_DEPLOY_BLOCK_MAINNET`: the block it was deployed at. History scans start here.
- `VITE_TRUSTORA_ESCROW_ADDRESS_MAINNET`: your Smart Escrow V1 contract on Arc Mainnet. Escrow, My Deals, locked balance, Trust Score deals and Trust Passport history stay empty until it is set and passes the app's checks.
- `VITE_WALLETCONNECT_PROJECT_ID` (recommended): a free WalletConnect project id from https://dashboard.reown.com. With it, phone wallets and wallets without a browser extension can connect by QR code or deep link. Without it, only browser wallets connect (including wallet apps' built-in browsers). It is a public id, safe to ship in the browser.
- `VITE_LIFI_API_KEY` (optional): a LI.FI API key for higher rate limits. LI.FI works without one. It is visible in the browser, so never use a key that needs to stay secret.
- `RPC_PROXY_BASE_URL`, `RPC_PROXY_TOKEN`, `RPC_PROXY_CHAINS`: provisioned by Arc Studio. Optional outside Arc Studio.

## Scripts

- `bun run test:logic`: checks the PDF receipt writer, the deal next-step rules and the reputation score.
- `bun run test:ui`: clicks every button, checks navigation, and runs the Send flow, the forms and the full escrow flow through the app on a local test node with a test token (needs `anvil` and `forge build`; it never touches Arc Mainnet).
- `bun run test:trade`: read-only checks of the Uniswap pools and calldata (simulated with state overrides), the LI.FI quotes and safety rules, and the Circle Earn vault list, all against live services. No transaction is sent.
- `bun run test:contrast`: WCAG contrast checks for both themes.
- `bun run test:chain`: read-only checks against the real Arc Mainnet (chain id, Circle USDC, Multicall3, the payment router, cross-chain USDC reads, the history scan and the index file).
- `bun run index:router`: rebuilds `public/router-index.json`, every payment the router has emitted so far. The app loads it first and scans only the blocks since. Arc Mainnet's public RPC rejects log ranges above 10,000 blocks and allows about 3 requests per second, so run this before each deploy to keep first loads fast.

## Notes on data and privacy

- Saved contacts are kept in this browser only, one list per connected wallet.

## Performance and tests

- The wallet window (ConnectKit) loads on demand and is warmed when the browser is idle, and every tool screen loads as its own chunk, so the first load is about half of what it was.
- Reads are cached for 15 seconds by default, and static assets are served with long-lived cache headers (`vercel.json`).
- `bun run test:ui` clicks every button, checks navigation, and runs the Send flow and the forms against a local test node. It does not touch Arc Mainnet. It needs `anvil` and compiled contracts (`forge build`).
