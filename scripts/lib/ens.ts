import { ethers } from "ethers";
import fs from "fs";
import path from "path";

export const GOVERNANCE_ADDRESS = "0x5efda50f22d34F262c29268506C5Fa42cB56A1Ce";
export const TORN_TOKEN_ADDRESS = "0x77777FeDdddFfC19Ff86DB637967013e6C6A116C";
export const ENS_REGISTRY_ADDRESS = "0x00000000000C2E074eC69A0dFb2997BA6C7d2e1e";
export const ENS_RESOLVER_ADDRESS = "0x4976fb03C32e5B8cfe2b6cCB31c09Ba78EBaBa41";

export const ROOT_DOMAIN = "tornadocash.eth";
export const SOURCES_DOMAIN = "sources.tornadocash.eth";
export const ROOT_NODE = ethers.namehash(ROOT_DOMAIN);
export const SOURCES_NODE = ethers.namehash(SOURCES_DOMAIN);

export const GOVERNANCE_ABI = [
  "function proposalCount() view returns (uint256)",
  "function PROPOSAL_THRESHOLD() view returns (uint256)",
  "function QUORUM_VOTES() view returns (uint256)",
  "function VOTING_DELAY() view returns (uint256)",
  "function VOTING_PERIOD() view returns (uint256)",
  "function EXECUTION_DELAY() view returns (uint256)",
  "function lockedBalance(address account) view returns (uint256)",
  "function delegatedTo(address account) view returns (address)",
  "function delegate(address to)",
  "function propose(address target, string description) returns (uint256)",
  "function proposeByDelegate(address from, address target, string description) returns (uint256)",
  "function castVote(uint256 proposalId, bool support)",
  "function execute(uint256 proposalId) payable",
  "function state(uint256 proposalId) view returns (uint8)",
] as const;

export const ENS_REGISTRY_ABI = [
  "function owner(bytes32 node) view returns (address)",
  "function resolver(bytes32 node) view returns (address)",
] as const;

export const ENS_RESOLVER_ABI = [
  "function contenthash(bytes32 node) view returns (bytes)",
] as const;

export const ERC20_ABI = [
  "function balanceOf(address account) view returns (uint256)",
  "function approve(address spender, uint256 amount) returns (bool)",
] as const;

export interface ManifestEntry {
  name: string;
  label: string | null;
  domain: string;
  type: "static" | "git";
  source: string;
  changes: string;
  cid: string;
  contenthash: string;
  refs?: Record<string, string>;
}

export interface ProposalMetadata {
  title: string;
  description: string;
}

const BASE32_ALPHABET = "abcdefghijklmnopqrstuvwxyz234567";

function base32Decode(str: string): Uint8Array {
  const clean = str.toLowerCase().replace(/=+$/, "");
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) throw new Error(`Invalid base32 char '${ch}'`);
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

export function cidV1ToContenthash(cidV1: string): string {
  const trimmed = cidV1.trim();
  if (!trimmed.startsWith("b")) {
    throw new Error(`Expected CIDv1 base32 starting with 'b', got: ${trimmed}`);
  }
  const cidBytes = base32Decode(trimmed.slice(1));
  const out = new Uint8Array(2 + cidBytes.length);
  out[0] = 0xe3;
  out[1] = 0x01;
  out.set(cidBytes, 2);
  return ethers.hexlify(out);
}

export function loadManifest(manifestPath = path.resolve("manifest/proposal.json")): ManifestEntry[] {
  const entries = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as ManifestEntry[];
  if (!Array.isArray(entries) || entries.length === 0) {
    throw new Error(`Manifest at ${manifestPath} is empty or invalid`);
  }
  for (const e of entries) {
    const expectedHash = cidV1ToContenthash(e.cid);
    if (expectedHash.toLowerCase() !== e.contenthash.toLowerCase()) {
      throw new Error(
        `Manifest ENSIP-7 mismatch for ${e.name}: cid=${e.cid} encodes to ${expectedHash}, got ${e.contenthash}`
      );
    }
    const expectedDomain = e.label ? `${e.label}.${SOURCES_DOMAIN}` : SOURCES_DOMAIN;
    if (e.domain !== expectedDomain) {
      throw new Error(`Domain mismatch for ${e.name}: expected ${expectedDomain}, got ${e.domain}`);
    }
  }
  return entries;
}

export function loadProposalText(proposalPath = path.resolve("manifest/proposal.txt")): ProposalMetadata {
  const raw = fs.readFileSync(proposalPath, "utf8").replace(/\r\n/g, "\n").trim();
  const splitIdx = raw.indexOf("\n\n");
  if (splitIdx === -1) {
    throw new Error(`${proposalPath} must have a title on line 1 followed by a blank line and description`);
  }
  const title = raw.slice(0, splitIdx).trim();
  const description = raw.slice(splitIdx + 2).trim();
  if (!title || !description) {
    throw new Error(`${proposalPath} must contain non-empty title and description`);
  }
  return { title, description };
}

export function resolveProposalAddress(): string {
  if (process.env.PROPOSAL_ADDRESS) return process.env.PROPOSAL_ADDRESS;
  const deployFile = path.resolve("manifest/deployment.json");
  if (fs.existsSync(deployFile)) {
    const data = JSON.parse(fs.readFileSync(deployFile, "utf8")) as { address?: string };
    if (data.address) return data.address;
  }
  throw new Error("Provide PROPOSAL_ADDRESS env var or deploy first to generate manifest/deployment.json");
}
