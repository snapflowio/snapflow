import { Snapflow } from '@snapflow/sdk';

const snapflow = new Snapflow();

const account = await snapflow.settlement.escrowAccount();

console.log('team wallet', account.teamWalletAddress);
console.log('available', account.availableMicroUsd);
console.log('spend per hour', account.burnMicroUsdPerHour);
console.log('seconds left', account.runwaySeconds);
