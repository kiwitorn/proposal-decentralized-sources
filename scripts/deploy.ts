import fs from "fs";
import path from "path";
import hre from "hardhat";

async function main(): Promise<void> {
  const connection = await hre.network.create();
  const { ethers } = connection;

  const [deployer] = await ethers.getSigners();
  const balance = await ethers.provider.getBalance(deployer.address);
  const networkInfo = await ethers.provider.getNetwork();

  console.log(`Network:  ${networkInfo.name} (chainId=${networkInfo.chainId})`);
  console.log(`Deployer: ${deployer.address}`);
  console.log(`Balance:  ${ethers.formatEther(balance)} ETH`);

  const SourcesProposal = await ethers.getContractFactory("SourcesProposal", deployer);
  console.log("Deploying SourcesProposal...");
  const contract = await SourcesProposal.deploy();
  await contract.waitForDeployment();

  const address = await contract.getAddress();
  const deployTx = contract.deploymentTransaction();
  const bytecode = await ethers.provider.getCode(address);
  const extcodehash = ethers.keccak256(bytecode);

  console.log(`\n✅ SourcesProposal deployed!`);
  console.log(`  Address:     ${address}`);
  console.log(`  Tx Hash:     ${deployTx?.hash}`);
  console.log(`  extcodehash: ${extcodehash}`);

  const record = {
    network: networkInfo.name,
    chainId: Number(networkInfo.chainId),
    address,
    deployer: deployer.address,
    txHash: deployTx?.hash ?? null,
    extcodehash,
    deployedAt: new Date().toISOString(),
  };

  fs.writeFileSync(
    path.resolve("manifest/deployment.json"),
    JSON.stringify(record, null, 2) + "\n",
    "utf8"
  );
  console.log(`Saved deployment record to manifest/deployment.json`);
  console.log(`\nNext steps:`);
  console.log(`  1. Verify on Etherscan: yarn hardhat verify --network mainnet ${address}`);
  console.log(`  2. Cross-check bytecode: PROPOSAL_ADDRESS=${address} yarn verify:proposal`);
  console.log(`  3. Dry-run proposal tx:  PROPOSAL_ADDRESS=${address} DRY_RUN=1 yarn propose`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
