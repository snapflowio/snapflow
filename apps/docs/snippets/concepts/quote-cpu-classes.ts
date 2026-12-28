import { CpuClass, Snapflow } from '@snapflow/sdk';

const SIZE = { cpu: 4, memory: 8, disk: 20 };

const snapflow = new Snapflow();

for (const cpuClass of [CpuClass.Shared, CpuClass.Dedicated]) {
	const quote = await snapflow.sandboxes.quote({
		resources: { ...SIZE, cpuClass },
	});
	console.log(cpuClass, quote.hourlyPriceMicroUsd);
}
