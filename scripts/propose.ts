import hre from "hardhat";
import {
  GOVERNANCE_ABI,
  GOVERNANCE_ADDRESS,
  loadProposalText,
  resolveProposalAddress,
} from "./lib/ens.js";

async function main(): Promise<void> {
  const connection = await hre.network.create();
  const { ethers } = connection;

  const mode = (process.env.PROPOSE_MODE || "delegate").toLowerCase();
  if (mode !== "direct" && mode !== "delegate") {
    throw new Error(`Invalid PROPOSE_MODE='${mode}'. Expected 'direct' or 'delegate'.`);
  }

  const dryRun = process.env.DRY_RUN === "1" || process.env.DRY_RUN === "true";
  const proposalAddress = resolveProposalAddress();
  const proposalMeta = loadProposalText();
  // Classic UI parses ProposalCreated.description via JSON.parse({ title, description })
  const descriptionJson = JSON.stringify(proposalMeta);

  const [signer] = await ethers.getSigners();
  const gov = new ethers.Contract(GOVERNANCE_ADDRESS, GOVERNANCE_ABI, signer);
  const iface = new ethers.Interface(GOVERNANCE_ABI);

  const [threshold, code] = await Promise.all([
    gov.PROPOSAL_THRESHOLD() as Promise<bigint>,
    ethers.provider.getCode(proposalAddress),
  ]);
  if (code === "0x") throw new Error(`Target contract ${proposalAddress} has no deployed bytecode`);

  let calldata: string;
  let powerHolder: string;

  if (mode === "delegate") {
    const delegator = process.env.DELEGATOR_ADDRESS;
    if (!delegator || !ethers.isAddress(delegator)) {
      throw new Error("PROPOSE_MODE=delegate requires DELEGATOR_ADDRESS=0x... (cold wallet address)");
    }
    const delegatedTo = (await gov.delegatedTo(delegator)) as string;
    console.log(`Mode:      proposeByDelegate`);
    console.log(`Delegator: ${delegator}`);
    console.log(`Delegate:  ${signer.address} (on-chain delegatedTo=${delegatedTo})`);

    if (delegatedTo.toLowerCase() !== signer.address.toLowerCase()) {
      const msg = `Delegator ${delegator} has NOT delegated to ${signer.address}. Call Governance.delegate(${signer.address}) from the cold wallet first.`;
      if (dryRun) console.warn(`⚠️  ${msg}`);
      else throw new Error(msg);
    }

    powerHolder = delegator;
    calldata = iface.encodeFunctionData("proposeByDelegate", [delegator, proposalAddress, descriptionJson]);
  } else {
    console.log(`Mode:      propose (direct)`);
    console.log(`Proposer:  ${signer.address}`);
    powerHolder = signer.address;
    calldata = iface.encodeFunctionData("propose", [proposalAddress, descriptionJson]);
  }

  const locked = (await gov.lockedBalance(powerHolder)) as bigint;
  console.log(`Target:    ${proposalAddress}`);
  console.log(`Title:     ${proposalMeta.title}`);
  console.log(`Payload:   ${Buffer.byteLength(descriptionJson, "utf8")} bytes (JSON)`);
  console.log(`Locked:    ${ethers.formatEther(locked)} TORN (threshold: ${ethers.formatEther(threshold)} TORN)`);

  if (locked < threshold) {
    const msg = `Locked balance (${ethers.formatEther(locked)} TORN) is below PROPOSAL_THRESHOLD (${ethers.formatEther(threshold)} TORN).`;
    if (dryRun) console.warn(`⚠️  ${msg}`);
    else throw new Error(msg);
  }

  if (dryRun) {
    console.log(`\n--- DRY RUN (no transaction broadcast) ---`);
    console.log(`To:       ${GOVERNANCE_ADDRESS}`);
    console.log(`Calldata: ${calldata.slice(0, 138)}... (${calldata.length} hex chars)`);
    return;
  }

  console.log(`\nBroadcasting ${mode === "delegate" ? "proposeByDelegate" : "propose"} transaction...`);
  const tx =
    mode === "delegate"
      ? await gov.proposeByDelegate(process.env.DELEGATOR_ADDRESS, proposalAddress, descriptionJson)
      : await gov.propose(proposalAddress, descriptionJson);

  console.log(`Tx sent: ${tx.hash}`);
  const receipt = await tx.wait();
  const proposalId = (await gov.proposalCount()) as bigint;
  console.log(`✅ Confirmed in block ${receipt?.blockNumber}! Proposal ID: #${proposalId}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
