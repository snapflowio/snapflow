import { Snapflow } from '@snapflow/sdk';

const MACHINE_ID = '6f1c9a52-3d4b-4e8f-9a1b-2c3d4e5f6a7b';
const VCPU_HOUR_MICRO_USD = '12000';
const MEMORY_GIB_HOUR_MICRO_USD = '4000';
const DISK_GIB_MONTH_MICRO_USD = '50000';
const INTERRUPTIBLE_BASIS_POINTS = 5000;

const snapflow = new Snapflow();
const machine = snapflow.host.machine(MACHINE_ID);

const market = await machine.market();
console.log(market.suggestedRates);

const card = await machine.createPriceCard({
	vcpuHourMicroUsd: VCPU_HOUR_MICRO_USD,
	memoryGibHourMicroUsd: MEMORY_GIB_HOUR_MICRO_USD,
	diskGibMonthMicroUsd: DISK_GIB_MONTH_MICRO_USD,
	interruptibleBasisPoints: INTERRUPTIBLE_BASIS_POINTS,
});
console.log(card.id, card.machineHourMicroUsd);
