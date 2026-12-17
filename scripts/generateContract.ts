import fs from "fs";
import path from "path";
import {
  ENS_REGISTRY_ADDRESS,
  ENS_RESOLVER_ADDRESS,
  GOVERNANCE_ADDRESS,
  loadManifest,
  ProposalMetadata,
  SOURCES_DOMAIN,
  SOURCES_NODE,
} from "./lib/ens.js";

function main(): void {
  const entries = loadManifest();
  const execLines: string[] = [];
  const repoBlocks: string[] = [];

  for (const entry of entries) {
    const hexBody = entry.contenthash.replace(/^0x/i, "");
    const refSummary = entry.refs
      ? Object.entries(entry.refs)
          .map(([branch, commit]) => `${branch}=${commit}`)
          .join(", ")
      : "static";

    if (entry.label === null) {
      execLines.push(`        // ${entry.domain} (${entry.cid})`);
      execLines.push(`        IENSResolver(ENS_RESOLVER).setContenthash(SOURCES_NODE, hex"${hexBody}");`);
      execLines.push("");
    } else {
      execLines.push(`        // ${entry.domain} (${entry.cid})`);
      execLines.push(`        _setSubdomain("${entry.label}", hex"${hexBody}");`);
    }

    const lines = [
      `- ${entry.domain}`,
      `  Source:  ${entry.source}`,
      ...(entry.refs ? [`  Commits: ${refSummary}`] : []),
      `  Changes: ${entry.changes}`,
      `  CIDv1:   ${entry.cid}`,
    ];
    repoBlocks.push(lines.join("\n"));
  }

  const subdomainCount = entries.filter((e) => e.label !== null).length;

  const solidity = `// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

interface IENSRegistry {
    function setSubnodeRecord(
        bytes32 node,
        bytes32 label,
        address owner,
        address resolver,
        uint64 ttl
    ) external;
}

interface IENSResolver {
    function setContenthash(bytes32 node, bytes calldata hash) external;
}

/**
 * @title SourcesProposal — Tornado Cash Decentralized Source Code Hosting (sources.tornadocash.eth)
 * @notice Stateless proposal contract executed via delegatecall by Tornado Cash Governance.
 *         - Zero TORN expenditure.
 *         - Does NOT modify tornadocash.eth or unrelated legacy Proposal #30 subdomains.
 *         - Registers/updates sources.tornadocash.eth and ${subdomainCount} repository subdomains to IPFS CIDv1s,
 *           retaining 100% ownership under Tornado Cash Governance.
 */
contract SourcesProposal {
    address public constant GOVERNANCE = ${GOVERNANCE_ADDRESS};
    address public constant ENS_REGISTRY = ${ENS_REGISTRY_ADDRESS};
    address public constant ENS_RESOLVER = ${ENS_RESOLVER_ADDRESS};

    // namehash("${SOURCES_DOMAIN}")
    bytes32 public constant SOURCES_NODE = ${SOURCES_NODE};

    function executeProposal() external {
${execLines.join("\n")}
    }

    function _setSubdomain(string memory label, bytes memory contenthash) private {
        bytes32 labelhash = keccak256(bytes(label));
        bytes32 node = keccak256(abi.encodePacked(SOURCES_NODE, labelhash));
        IENSRegistry(ENS_REGISTRY).setSubnodeRecord(SOURCES_NODE, labelhash, GOVERNANCE, ENS_RESOLVER, 0);
        IENSResolver(ENS_RESOLVER).setContenthash(node, contenthash);
    }
}
`;

  const dsCid = entries.find((e) => e.name === "decentralized-sources")?.cid || "<DECENTRALIZED_SOURCES_CID>";
  const uiCid = entries.find((e) => e.name === "classic-ui")?.cid || "<CLASSIC_UI_CID>";

  // Plain-text description formatted for Tornado Cash Classic UI (Proposal.vue uses white-space: pre-wrap
  // and expects JSON.stringify({ title, description }) in Governance.propose()).
  const proposal: ProposalMetadata = {
    title: "Decentralize Core Source Code Hosting on IPFS & ENS (sources.tornadocash.eth)",
    description: [
      "1. BACKGROUND & SCOPE",
      "Tornado Cash's core repositories (classic-ui, tornado-cli, tornado-relayer) and their @tornado/* dependencies no longer have a dedicated maintainer team, leaving community forks scattered across GitHub and Codeberg with no canonical DAO-owned upstream.",
      "",
      "This proposal moves the core repositories (classic-ui, tornado-cli, tornado-relayer), their 10 @tornado/* dependencies, and the build/verification tools (decentralized-sources, tornado-ipfs-ui) onto IPFS + ENS under sources.tornadocash.eth, so anyone can clone via https://<repo>.sources.tornadocash.eth.limo and submit future updates through governance. Non-core repositories (e.g., Nova, subgraphs) are excluded from this proposal.",
      "",
      "2. ENS RECORDS & CHANGES",
      repoBlocks.join("\n\n"),
      "",
      "3. VERIFICATION",
      "Clone decentralized-sources and verify Git diffs and byte-for-byte CIDv1 reproducibility via Docker:",
      "",
      `  git clone https://ipfs.orbitor.dev/ipfs/${dsCid} decentralized-sources`,
      "  cd decentralized-sources",
      "  docker build --platform=linux/amd64 -t tornado-decentralized-sources .",
      `  docker run --rm --platform=linux/amd64 tornado-decentralized-sources verify classic-ui --cid ${uiCid} --no-base`,
    ].join("\n"),
  };

  fs.mkdirSync(path.resolve("contracts"), { recursive: true });
  fs.writeFileSync(path.resolve("contracts/SourcesProposal.sol"), solidity, "utf8");
  fs.writeFileSync(
    path.resolve("manifest/proposal.txt"),
    `${proposal.title}\n\n${proposal.description}\n`,
    "utf8"
  );

  const payload = JSON.stringify(proposal);
  console.log(`Generated contracts/SourcesProposal.sol (${entries.length} ENS entries)`);
  console.log(`Generated manifest/proposal.txt (${Buffer.byteLength(payload, "utf8")} bytes JSON payload)`);
}

main();
