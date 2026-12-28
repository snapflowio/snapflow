import { Snapflow } from '@snapflow/sdk';

const snapflow = new Snapflow();

const autoTopUps = await snapflow.settlement.autoTopUps();

console.log('recommended level', autoTopUps.recommendedThreshold);

for (const autoTopUp of autoTopUps.items) {
	console.log(
		autoTopUp.payerAddress,
		autoTopUp.status,
		autoTopUp.terms?.amount,
		autoTopUp.topsUpBelow
	);
}
