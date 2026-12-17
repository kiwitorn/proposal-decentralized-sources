import hardhatEthers from "@nomicfoundation/hardhat-ethers";
import hardhatKeystore from "@nomicfoundation/hardhat-keystore";
import hardhatMocha from "@nomicfoundation/hardhat-mocha";
import hardhatNetworkHelpers from "@nomicfoundation/hardhat-network-helpers";
import hardhatVerify from "@nomicfoundation/hardhat-verify";
import { configVariable, defineConfig } from "hardhat/config";

const MAINNET_RPC_FALLBACK =
  process.env.MAINNET_RPC_URL || "https://ethereum-rpc.publicnode.com";

export default defineConfig({
  plugins: [
    hardhatEthers,
    hardhatMocha,
    hardhatNetworkHelpers,
    hardhatVerify,
    hardhatKeystore,
  ],
  solidity: {
    version: "0.8.28",
    settings: {
      optimizer: {
        enabled: true,
        runs: 200,
      },
    },
  },
  networks: {
    hardhatMainnetFork: {
      type: "edr-simulated",
      chainType: "l1",
      forking: {
        url: MAINNET_RPC_FALLBACK,
      },
    },
    mainnet: {
      type: "http",
      chainType: "l1",
      url: configVariable("MAINNET_RPC_URL"),
      accounts: [configVariable("DEPLOYER_PRIVATE_KEY")],
    },
  },
  verify: {
    etherscan: {
      apiKey: configVariable("ETHERSCAN_API_KEY"),
    },
  },
});
