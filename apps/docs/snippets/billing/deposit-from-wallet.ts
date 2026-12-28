import { Snapflow } from '@snapflow/sdk';
import {
	type Chain,
	createPublicClient,
	createWalletClient,
	getAddress,
	http,
	isHex,
} from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { base } from 'viem/chains';

const CHAIN: Chain = base;
const AMOUNT_MICRO_USD = 50_000_000n;
const PRIVATE_KEY = process.env.WALLET_PRIVATE_KEY;

if (!isHex(PRIVATE_KEY)) {
	throw new Error('Set WALLET_PRIVATE_KEY to the key of the paying wallet');
}

const snapflow = new Snapflow();

const { teamWalletAddress } = await snapflow.settlement.escrowAccount();
if (!teamWalletAddress) {
	throw new Error('Create the team wallet in the dashboard first');
}

const account = privateKeyToAccount(PRIVATE_KEY);
const transport = http();
const walletClient = createWalletClient({ account, chain: CHAIN, transport });
const publicClient = createPublicClient({ chain: CHAIN, transport });

const escrow = await snapflow.settlement.escrow({ walletClient, publicClient });
const receipt = await escrow.depositFor(
	getAddress(teamWalletAddress),
	AMOUNT_MICRO_USD
);

const deposit = await snapflow.settlement
	.deposit(receipt.transactionHash)
	.status();

console.log(deposit.status, deposit.amountMicroUsd);
