# Tornado Cash Governance Proposal — Decentralized Sources

Decentralized source code hosting for Tornado Cash core repositories (`classic-ui`, `tornado-cli`, `tornado-relayer`, `decentralized-sources`, `tornado-ipfs-ui`) and their 10 `@tornado/*` dependency repositories under `sources.tornadocash.eth`.

- **Tech stack:** Hardhat 3 + TypeScript + Node 24 + Yarn 1.22.22 + `@nomicfoundation/hardhat-keystore`
- **TORN Expenditure:** `0 TORN`
- **Mainnet Safety:** Does **not** touch `tornadocash.eth` (live frontend) or unrelated Proposal #30 subdomains; 100% ENS ownership remains with Tornado Cash Governance (`0x5efda50f22d34F262c29268506C5Fa42cB56A1Ce`).

## 1. Setup

```bash
nvm use 24
yarn install
```

## 2. Configure Encrypted Keystore (Zero Plaintext `.env` Secrets)

Private keys and API keys are stored encrypted via Hardhat 3's built-in password-protected keystore:

```bash
yarn hardhat keystore set MAINNET_RPC_URL
yarn hardhat keystore set DEPLOYER_PRIVATE_KEY
yarn hardhat keystore set ETHERSCAN_API_KEY
```

*(Note: Use a temporary hot wallet for `DEPLOYER_PRIVATE_KEY`. Keep your cold wallet holding ≥ 1,000 locked TORN offline, and delegate proposal power via `Governance.delegate(<hotWallet>)` to submit with `PROPOSE_MODE=delegate`.)*

## 3. Generate Contract, Compile, and Run Mainnet Fork Simulation

```bash
yarn generate:contract
yarn compile
yarn test
```

The test suite forks Ethereum Mainnet and simulates **both**:
1. Direct proposal submission (`Governance.propose`)
2. Delegated proposal submission (`Governance.delegate` + `Governance.proposeByDelegate`)

Both tests simulate quorum voting (≥ 100,000 TORN), 5-day voting period, 2-day timelock, execution, and assert all 16 ENS records, unchanged `tornadocash.eth`, unchanged legacy Proposal #30 records, and 0 TORN balance delta.

## 4. Deploy, Verify, and Propose on Mainnet

```bash
# Step 1: Deploy SourcesProposal contract (prompts for keystore password)
yarn deploy

# Step 2: Verify contract source on Etherscan
yarn hardhat verify --network mainnet <PROPOSAL_ADDRESS>

# Step 3: Cross-check deployed bytecode & live ENS diff
PROPOSAL_ADDRESS=<PROPOSAL_ADDRESS> yarn verify:proposal

# Step 4A (Recommended — Delegated hot wallet):
# First call Governance.delegate(<hotWallet>) from your cold wallet holding >= 1,000 locked TORN
PROPOSE_MODE=delegate DELEGATOR_ADDRESS=<COLD_WALLET> DRY_RUN=1 yarn propose
PROPOSE_MODE=delegate DELEGATOR_ADDRESS=<COLD_WALLET> yarn propose

# Step 4B (Direct wallet):
PROPOSE_MODE=direct DRY_RUN=1 yarn propose
PROPOSE_MODE=direct yarn propose
```
