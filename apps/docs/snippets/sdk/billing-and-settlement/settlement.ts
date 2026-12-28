import { Snapflow } from '@snapflow/sdk';

const snapflow = new Snapflow();

const account = await snapflow.settlement.escrowAccount();
console.log(account.availableMicroUsd, account.runwaySeconds);

const channel = await snapflow.settlement.channel();
console.log(
	channel.chargedMicroUsd,
	channel.claimedMicroUsd,
	channel.coveredAt
);

const { items: payers, recommendedThreshold } =
	await snapflow.settlement.autoTopUps();
console.log(recommendedThreshold);
for (const payer of payers) {
	console.log(payer.payerAddress, payer.status, payer.threshold);
}
