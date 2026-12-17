import hre from "hardhat";
import {
  ENS_REGISTRY_ABI,
  ENS_REGISTRY_ADDRESS,
  ENS_RESOLVER_ABI,
  ENS_RESOLVER_ADDRESS,
  GOVERNANCE_ABI,
  GOVERNANCE_ADDRESS,
  loadManifest,
  resolveProposalAddress,
} from "./lib/ens.js";

async function main(): Promise<void> {
  const connection = await hre.network.create();
  const { ethers } = connection;

  const proposalAddress = resolveProposalAddress();
  const manifest = loadManifest();

  console.log(`Verifying deployed SourcesProposal at ${proposalAddress} ...`);

  const artifact = await hre.artifacts.readArtifact("SourcesProposal");
  const onChainCode = await ethers.provider.getCode(proposalAddress);
  if (onChainCode === "0x") throw new Error(`No contract code found at ${proposalAddress}`);
  if (onChainCode.toLowerCase() !== artifact.deployedBytecode.toLowerCase()) {
    throw new Error(
      `BYTECODE MISMATCH at ${proposalAddress}!\n  On-chain: ${ethers.keccak256(onChainCode)}\n  Local:    ${ethers.keccak256(artifact.deployedBytecode)}`
    );
  }
  console.log(`✅ Deployed bytecode matches local SourcesProposal artifact byte-for-byte!`);
  console.log(`   extcodehash: ${ethers.keccak256(onChainCode)}`);

  const gov = new ethers.Contract(GOVERNANCE_ADDRESS, GOVERNANCE_ABI, ethers.provider);
  const [count, threshold, quorum] = await Promise.all([
    gov.proposalCount() as Promise<bigint>,
    gov.PROPOSAL_THRESHOLD() as Promise<bigint>,
    gov.QUORUM_VOTES() as Promise<bigint>,
  ]);
  console.log(`\nGovernance live state:`);
  console.log(`  proposalCount:      ${count} (next proposalId = ${count + 1n})`);
  console.log(`  PROPOSAL_THRESHOLD: ${ethers.formatEther(threshold)} TORN`);
  console.log(`  QUORUM_VOTES:       ${ethers.formatEther(quorum)} TORN`);

  const registry = new ethers.Contract(ENS_REGISTRY_ADDRESS, ENS_REGISTRY_ABI, ethers.provider);
  console.log(`\nENS diff preview (${manifest.length} records):`);
  for (const entry of manifest) {
    const node = ethers.namehash(entry.domain);
    const [owner, resolverAddr] = await Promise.all([
      registry.owner(node) as Promise<string>,
      registry.resolver(node) as Promise<string>,
    ]);
    let currentHash = "0x";
    if (resolverAddr !== ethers.ZeroAddress) {
      const resolver = new ethers.Contract(resolverAddr, ENS_RESOLVER_ABI, ethers.provider);
      currentHash = (await resolver.contenthash(node)) as string;
    }
    const status = owner === ethers.ZeroAddress ? "NEW SUBDOMAIN" : "UPDATE";
    console.log(
      `  [${status.padEnd(13)}] ${entry.domain.padEnd(46)} -> ${entry.cid} (owner=${owner === GOVERNANCE_ADDRESS ? "Governance" : owner}, resolver=${resolverAddr === ENS_RESOLVER_ADDRESS ? "PublicResolver2" : resolverAddr}, sameHash=${currentHash.toLowerCase() === entry.contenthash.toLowerCase()})`
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
