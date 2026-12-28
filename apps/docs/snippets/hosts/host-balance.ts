import { Snapflow } from '@snapflow/sdk';

const snapflow = new Snapflow();

const earnings = await snapflow.settlement.hostEarnings();
console.log('unpaid', earnings.accruedUnpostedMicroUsd);
console.log('locked', earnings.lockedMicroUsd, earnings.nextUnlockAt);
console.log('withdrawable', earnings.availableMicroUsd);
console.log('payouts', earnings.payoutReadiness);

for (const held of earnings.heldReasons) {
	console.log('held', held.reason, held.amountMicroUsd);
}
