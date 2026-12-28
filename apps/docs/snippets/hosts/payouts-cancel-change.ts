import { SupplierPayouts } from '@snapflow/sdk';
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
const PAYOUTS_ADDRESS = getAddress(
	'0x5FbDB2315678afecb367f032d93F642f64180aa3'
);
const HOST_KEY = getAddress('0xd110a22Ade00452908af7F7eb09ddbAcc6518Cb4');
const PRIVATE_KEY = process.env.PAYOUT_WALLET_PRIVATE_KEY;

if (!isHex(PRIVATE_KEY)) {
	throw new Error('Set PAYOUT_WALLET_PRIVATE_KEY to the current payout wallet');
}

const account = privateKeyToAccount(PRIVATE_KEY);
const transport = http();
const walletClient = createWalletClient({ account, chain: CHAIN, transport });
const publicClient = createPublicClient({ chain: CHAIN, transport });

const payouts = new SupplierPayouts({
	payoutsAddress: PAYOUTS_ADDRESS,
	walletClient,
	publicClient,
});

const pin = await payouts.payoutOf(HOST_KEY);
console.log('current', pin.current, 'pending', pin.pending);

const receipt = await payouts.cancelPayoutChange(HOST_KEY);
console.log(receipt.transactionHash);
