import { Snapflow } from '@snapflow/sdk';

const snapflow = new Snapflow();

const { teamWalletAddress } = await snapflow.settlement.escrowAccount();

console.log(teamWalletAddress ?? 'no team wallet yet');
