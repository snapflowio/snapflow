import { Snapflow } from '@snapflow/sdk';

const MACHINE_ID = '6f1c9a52-3d4b-4e8f-9a1b-2c3d4e5f6a7b';
const UNPAID_EARNINGS_LIMIT_MICRO_USD = '10000000';

const snapflow = new Snapflow();
const machine = snapflow.machine(MACHINE_ID);

const { hostSettings } = await machine.get();
const updated = await machine.setHostSettings({
	...hostSettings,
	maxUnpostedMicroUsd: UNPAID_EARNINGS_LIMIT_MICRO_USD,
});
console.log(updated.hostSettings.maxUnpostedMicroUsd);
