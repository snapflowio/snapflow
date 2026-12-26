import { Snapflow } from '@snapflow/sdk';

const MACHINE_ID = '6f1c9a52-3d4b-4e8f-9a1b-2c3d4e5f6a7b';
const OFFERED_VCPUS = 12;
const OFFERED_MEMORY_GIB = 48;
const OFFERED_DISK_GIB = 800;

const snapflow = new Snapflow();
const machine = snapflow.machine(MACHINE_ID);

const { hostSettings } = await machine.get();
const updated = await machine.setHostSettings({
	...hostSettings,
	offer: {
		vcpus: OFFERED_VCPUS,
		memoryGiB: OFFERED_MEMORY_GIB,
		diskGiB: OFFERED_DISK_GIB,
	},
});
console.log(updated.hostSettings.offer);
