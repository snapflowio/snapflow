import { Snapflow } from '@snapflow/sdk';

const snapflow = new Snapflow();

const channel = await snapflow.settlement.channel();

console.log('charged', channel.chargedMicroUsd);
console.log('signed', channel.signedMicroUsd);
console.log('collected', channel.claimedMicroUsd);
console.log('covered until', channel.coveredAt);
