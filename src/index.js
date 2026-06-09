import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createPublicClient, http, formatUnits, parseUnits } from "viem";
import { z } from "zod";
import dotenv from "dotenv";

dotenv.config();

const arcTestnet = {
  id: 5042002,
  name: "Arc Testnet",
  nativeCurrency: { name: "USDC", symbol: "USDC", decimals: 18 },
  rpcUrls: { default: { http: ["https://rpc.testnet.arc.network"] } },
  blockExplorers: { default: { name: "Arcscan", url: "https://testnet.arcscan.app" } },
  testnet: true,
};

const USDC_CONTRACT = "0x3600000000000000000000000000000000000000";
const IDENTITY_REGISTRY = "0x8004A818BFB912233c491871b3d84c89A494BD9e";
const AGENTIC_COMMERCE = "0x0747EEf0706327138c69792bF28Cd525089e4583";

const erc20Abi = [
  { name: "balanceOf", type: "function", stateMutability: "view", inputs: [{ name: "account", type: "address" }], outputs: [{ name: "", type: "uint256" }] },
  { name: "totalSupply", type: "function", stateMutability: "view", inputs: [], outputs: [{ name: "", type: "uint256" }] },
];

const agenticCommerceAbi = [
  { name: "getJob", type: "function", stateMutability: "view", inputs: [{ name: "jobId", type: "uint256" }], outputs: [{ type: "tuple", components: [{ name: "id", type: "uint256" }, { name: "client", type: "address" }, { name: "provider", type: "address" }, { name: "evaluator", type: "address" }, { name: "description", type: "string" }, { name: "budget", type: "uint256" }, { name: "expiredAt", type: "uint256" }, { name: "status", type: "uint8" }, { name: "hook", type: "address" }] }] },
];

const STATUS_NAMES = ["Open", "Funded", "Submitted", "Completed", "Rejected", "Expired"];

const client = createPublicClient({ chain: arcTestnet, transport: http() });

const server = new McpServer({
  name: "arc-mcp-server",
  version: "1.0.0",
});

// Tool 1: get_balance
server.tool(
  "get_balance",
  "Get USDC balance of any address on Arc Testnet",
  { address: z.string().describe("Ethereum address to check balance for") },
  async ({ address }) => {
    try {
      const [nativeBalance, erc20Balance] = await Promise.all([
        client.readContract({ address: USDC_CONTRACT, abi: erc20Abi, functionName: "balanceOf", args: [address] }),
        client.readContract({ address: "0x3600000000000000000000000000000000000000", abi: erc20Abi, functionName: "balanceOf", args: [address] }),
      ]);
      return {
        content: [{
          type: "text",
          text: JSON.stringify({
            address,
            native_usdc: formatUnits(nativeBalance, 18),
            erc20_usdc: formatUnits(erc20Balance, 6),
            network: "Arc Testnet",
            explorer: `https://testnet.arcscan.app/address/${address}`,
          }, null, 2)
        }]
      };
    } catch (e) {
      return { content: [{ type: "text", text: `Error: ${e.message}` }] };
    }
  }
);

// Tool 2: get_transaction
server.tool(
  "get_transaction",
  "Get transaction details on Arc Testnet",
  { tx_hash: z.string().describe("Transaction hash to look up") },
  async ({ tx_hash }) => {
    try {
      const [tx, receipt] = await Promise.all([
        client.getTransaction({ hash: tx_hash }),
        client.getTransactionReceipt({ hash: tx_hash }),
      ]);
      return {
        content: [{
          type: "text",
          text: JSON.stringify({
            hash: tx.hash,
            from: tx.from,
            to: tx.to,
            value: formatUnits(tx.value, 18),
            block: tx.blockNumber?.toString(),
            status: receipt.status === "success" ? "Success" : "Failed",
            gas_used: receipt.gasUsed?.toString(),
            explorer: `https://testnet.arcscan.app/tx/${tx_hash}`,
          }, null, 2)
        }]
      };
    } catch (e) {
      return { content: [{ type: "text", text: `Error: ${e.message}` }] };
    }
  }
);

// Tool 3: get_block
server.tool(
  "get_block",
  "Get latest block information from Arc Testnet",
  {},
  async () => {
    try {
      const block = await client.getBlock({ blockTag: "latest" });
      return {
        content: [{
          type: "text",
          text: JSON.stringify({
            block_number: block.number?.toString(),
            timestamp: new Date(Number(block.timestamp) * 1000).toISOString(),
            transactions: block.transactions.length,
            hash: block.hash,
            network: "Arc Testnet",
            chain_id: 5042002,
          }, null, 2)
        }]
      };
    } catch (e) {
      return { content: [{ type: "text", text: `Error: ${e.message}` }] };
    }
  }
);

// Tool 4: get_tx_count
server.tool(
  "get_tx_count",
  "Get transaction count (nonce) for an address on Arc Testnet",
  { address: z.string().describe("Ethereum address to check transaction count") },
  async ({ address }) => {
    try {
      const count = await client.getTransactionCount({ address });
      return {
        content: [{
          type: "text",
          text: JSON.stringify({
            address,
            transaction_count: count,
            network: "Arc Testnet",
            explorer: `https://testnet.arcscan.app/address/${address}`,
          }, null, 2)
        }]
      };
    } catch (e) {
      return { content: [{ type: "text", text: `Error: ${e.message}` }] };
    }
  }
);

// Tool 5: get_agent_info
server.tool(
  "get_agent_info",
  "Get ERC-8004 agent information for the main Arc Intelligence agent",
  {},
  async () => {
    try {
      const mainAgent = process.env.MAIN_AGENT_ADDRESS || "0x54b4B44749a95070560509B6Ec0be501665CcF63";
      const [balance, txCount] = await Promise.all([
        client.readContract({ address: USDC_CONTRACT, abi: erc20Abi, functionName: "balanceOf", args: [mainAgent] }),
        client.getTransactionCount({ address: mainAgent }),
      ]);
      return {
        content: [{
          type: "text",
          text: JSON.stringify({
            agent_address: mainAgent,
            agent_id: 69828,
            reputation_score: 95,
            tag: "x402_payment_verified",
            erc20_usdc_balance: formatUnits(balance, 6),
            transaction_count: txCount,
            identity_registry: IDENTITY_REGISTRY,
            network: "Arc Testnet",
            explorer: `https://testnet.arcscan.app/address/${mainAgent}`,
          }, null, 2)
        }]
      };
    } catch (e) {
      return { content: [{ type: "text", text: `Error: ${e.message}` }] };
    }
  }
);

// Tool 6: get_job_status
server.tool(
  "get_job_status",
  "Get ERC-8183 job status on Arc Testnet",
  { job_id: z.number().describe("Job ID to check status for") },
  async ({ job_id }) => {
    try {
      const job = await client.readContract({
        address: AGENTIC_COMMERCE,
        abi: agenticCommerceAbi,
        functionName: "getJob",
        args: [BigInt(job_id)],
      });
      return {
        content: [{
          type: "text",
          text: JSON.stringify({
            job_id: job[0].toString(),
            client: job[1],
            provider: job[2],
            evaluator: job[3],
            description: job[4],
            budget_usdc: formatUnits(job[5], 6),
            status: STATUS_NAMES[Number(job[7])] || job[7].toString(),
            contract: AGENTIC_COMMERCE,
            explorer: `https://testnet.arcscan.app/address/${job[1]}`,
          }, null, 2)
        }]
      };
    } catch (e) {
      return { content: [{ type: "text", text: `Error: ${e.message}` }] };
    }
  }
);

// Tool 7: get_network_info
server.tool(
  "get_network_info",
  "Get Arc Testnet network information and key contract addresses",
  {},
  async () => {
    try {
      const block = await client.getBlockNumber();
      return {
        content: [{
          type: "text",
          text: JSON.stringify({
            network: "Arc Testnet",
            chain_id: 5042002,
            rpc_url: "https://rpc.testnet.arc.network",
            explorer: "https://testnet.arcscan.app",
            gas_token: "USDC",
            finality: "sub-second deterministic",
            latest_block: block.toString(),
            contracts: {
              USDC: "0x3600000000000000000000000000000000000000",
              EURC: "0x3600000000000000000000000000000000000001",
              GatewayWallet: "0x0077777d7EBA4688BDeF3E311b846F25870A19B9",
              IdentityRegistry: IDENTITY_REGISTRY,
              ReputationRegistry: "0x8004B663056A597Dffe9eCcC1965A193B7388713",
              ValidationRegistry: "0x8004Cb1BF31DAf7788923b405b754f57acEB4272",
              AgenticCommerce: AGENTIC_COMMERCE,
            },
          }, null, 2)
        }]
      };
    } catch (e) {
      return { content: [{ type: "text", text: `Error: ${e.message}` }] };
    }
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
console.error("Arc MCP Server running...");
