import { Snapflow } from '@snapflow/sdk';

const snapflow = new Snapflow();

const account = await snapflow.settlement.escrowAccount();

console.log('can request', account.freeMicroUsd);
console.log('withdrawing', account.pendingMicroUsd);
console.log('seconds until complete', account.withdrawalUnlocksInSeconds);
console.log('delay in seconds', account.windows.withdrawalDelaySeconds);
