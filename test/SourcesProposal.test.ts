import { expect } from "chai";
import hre from "hardhat";
import {
  ENS_REGISTRY_ABI,
  ENS_REGISTRY_ADDRESS,
  ENS_RESOLVER_ABI,
  ENS_RESOLVER_ADDRESS,
  ERC20_ABI,
  GOVERNANCE_ABI,
  GOVERNANCE_ADDRESS,
  loadManifest,
  loadProposalText,
  ProposalMetadata,
  ROOT_NODE,
  TORN_TOKEN_ADDRESS,
} from "../scripts/lib/ens.js";

// Active TORN governance voters/stakers observed on mainnet (Proposal #75 & historical voters)
// We dynamically fund/lock TORN in Governance on the fork so the test never depends on a specific whale's balance!
describe("SourcesProposal Mainnet Fork Simulation", function () {
  this.timeout(120_000);

  async function setupForkAndSimulate(mode: "direct" | "delegate") {
    const connection = await hre.network.create("hardhatMainnetFork");
    const { ethers, networkHelpers } = connection;

    const manifest = loadManifest();
    const [deployer, coldWallet, hotWallet, whaleVoter] = await ethers.getSigners();

    const gov = new ethers.Contract(
      GOVERNANCE_ADDRESS,
      [...GOVERNANCE_ABI, "function gasCompensationVault() view returns (address)"],
      ethers.provider
    );
    const torn = new ethers.Contract(TORN_TOKEN_ADDRESS, ERC20_ABI, ethers.provider);
    const registry = new ethers.Contract(ENS_REGISTRY_ADDRESS, ENS_REGISTRY_ABI, ethers.provider);
    const resolver = new ethers.Contract(ENS_RESOLVER_ADDRESS, ENS_RESOLVER_ABI, ethers.provider);
    const gasCompVault = (await gov.gasCompensationVault()) as string;
    await networkHelpers.setBalance(gasCompVault, ethers.parseEther("10"));

    // Snapshot pre-execution invariants that MUST remain untouched
    const rootContenthashBefore = await resolver.contenthash(ROOT_NODE);
    const rootOwnerBefore = await registry.owner(ROOT_NODE);
    const legacyDownloadNode = ethers.namehash("download.sources.tornadocash.eth");
    const legacyDownloadHashBefore = await resolver.contenthash(legacyDownloadNode);

    // 1. Deploy stateless SourcesProposal contract
    const SourcesProposal = await ethers.getContractFactory("SourcesProposal", deployer);
    const proposal = await SourcesProposal.deploy();
    await proposal.waitForDeployment();
    const proposalAddress = await proposal.getAddress();

    // 2. Fund coldWallet & whaleVoter with TORN from Governance treasury (impersonated on fork) and lock in Governance
    const threshold = (await gov.PROPOSAL_THRESHOLD()) as bigint;
    const quorum = (await gov.QUORUM_VOTES()) as bigint;
    const proposerAmount = threshold + ethers.parseEther("100");
    const voterAmount = quorum + ethers.parseEther("10000");

    // Impersonate Governance to transfer TORN on fork for test locking (then restore accounting delta check)
    await networkHelpers.impersonateAccount(GOVERNANCE_ADDRESS);
    await networkHelpers.setBalance(GOVERNANCE_ADDRESS, ethers.parseEther("10"));
    const govSigner = await ethers.getSigner(GOVERNANCE_ADDRESS);
    const tornAsGov = new ethers.Contract(
      TORN_TOKEN_ADDRESS,
      ["function transfer(address to, uint256 amount) returns (bool)"],
      govSigner
    );
    await (await tornAsGov.transfer(coldWallet.address, proposerAmount)).wait();
    await (await tornAsGov.transfer(whaleVoter.address, voterAmount)).wait();
    await networkHelpers.stopImpersonatingAccount(GOVERNANCE_ADDRESS);

    // Lock TORN in Governance (puts TORN right back into Governance UserVault)
    const tornAsCold = new ethers.Contract(TORN_TOKEN_ADDRESS, ERC20_ABI, coldWallet);
    const govAsCold = new ethers.Contract(
      GOVERNANCE_ADDRESS,
      [...GOVERNANCE_ABI, "function lockWithApproval(uint256 amount)"],
      coldWallet
    );
    await (await tornAsCold.approve(GOVERNANCE_ADDRESS, proposerAmount)).wait();
    await (await govAsCold.lockWithApproval(proposerAmount)).wait();

    const tornAsWhale = new ethers.Contract(TORN_TOKEN_ADDRESS, ERC20_ABI, whaleVoter);
    const govAsWhale = new ethers.Contract(
      GOVERNANCE_ADDRESS,
      [...GOVERNANCE_ABI, "function lockWithApproval(uint256 amount)"],
      whaleVoter
    );
    await (await tornAsWhale.approve(GOVERNANCE_ADDRESS, voterAmount)).wait();
    await (await govAsWhale.lockWithApproval(voterAmount)).wait();

    // Snapshot Governance TORN balance right BEFORE proposal execution
    const govTornRightBeforeExec = await torn.balanceOf(GOVERNANCE_ADDRESS);

    // 3. Submit proposal with exact Classic-UI JSON description payload (direct vs delegate)
    const proposalMeta = loadProposalText();
    const descriptionJson = JSON.stringify(proposalMeta);
    const parsedBack = JSON.parse(descriptionJson) as ProposalMetadata;
    expect(parsedBack.title).to.equal(proposalMeta.title);
    expect(parsedBack.description).to.equal(proposalMeta.description);

    let proposalId: bigint;
    if (mode === "delegate") {
      await (await govAsCold.delegate(hotWallet.address)).wait();
      expect(await gov.delegatedTo(coldWallet.address)).to.equal(hotWallet.address);

      const govAsHot = new ethers.Contract(GOVERNANCE_ADDRESS, GOVERNANCE_ABI, hotWallet);
      await (
        await govAsHot.proposeByDelegate(coldWallet.address, proposalAddress, descriptionJson)
      ).wait();
      proposalId = (await gov.proposalCount()) as bigint;
    } else {
      await (await govAsCold.propose(proposalAddress, descriptionJson)).wait();
      proposalId = (await gov.proposalCount()) as bigint;
    }

    // 4. Advance past VOTING_DELAY and cast passing quorum vote
    const votingDelay = Number(await gov.VOTING_DELAY());
    const votingPeriod = Number(await gov.VOTING_PERIOD());
    const executionDelay = Number(await gov.EXECUTION_DELAY());

    await networkHelpers.time.increase(votingDelay + 60);
    await (await govAsWhale.castVote(proposalId, true, { gasLimit: 500_000 })).wait();

    // 5. Advance past VOTING_PERIOD + EXECUTION_DELAY and execute
    await networkHelpers.time.increase(votingPeriod + executionDelay + 120);
    // ProposalState.AwaitingExecution == 4
    expect(await gov.state(proposalId)).to.equal(4n);

    const govAsDeployer = new ethers.Contract(GOVERNANCE_ADDRESS, GOVERNANCE_ABI, deployer);
    await (await govAsDeployer.execute(proposalId)).wait();

    // ProposalState.Executed == 5
    expect(await gov.state(proposalId)).to.equal(5n);

    // 6. Assert all ENS records updated accurately & owned by Governance
    for (const entry of manifest) {
      const node = ethers.namehash(entry.domain);
      expect(await registry.owner(node), `owner of ${entry.domain}`).to.equal(GOVERNANCE_ADDRESS);
      expect(await registry.resolver(node), `resolver of ${entry.domain}`).to.equal(
        ENS_RESOLVER_ADDRESS
      );
      expect(
        (await resolver.contenthash(node)).toLowerCase(),
        `contenthash of ${entry.domain}`
      ).to.equal(entry.contenthash.toLowerCase());
    }

    // 7. Assert zero unintended side effects
    expect(await registry.owner(ROOT_NODE)).to.equal(rootOwnerBefore);
    expect(await resolver.contenthash(ROOT_NODE)).to.equal(rootContenthashBefore);
    expect(await resolver.contenthash(legacyDownloadNode)).to.equal(legacyDownloadHashBefore);
    expect(await torn.balanceOf(GOVERNANCE_ADDRESS)).to.equal(govTornRightBeforeExec);

    await connection.close();
  }

  it("executes SourcesProposal cleanly via direct propose()", async function () {
    await setupForkAndSimulate("direct");
  });

  it("executes SourcesProposal cleanly via delegated proposeByDelegate()", async function () {
    await setupForkAndSimulate("delegate");
  });
});
