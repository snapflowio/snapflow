import { Snapflow } from '@snapflow/sdk';

const MACHINE_ID = '6f1c9a52-3d4b-4e8f-9a1b-2c3d4e5f6a7b';
const PAUSED = true;

const snapflow = new Snapflow();

const machine = await snapflow
	.machine(MACHINE_ID)
	.setScheduling({ unschedulable: PAUSED });
console.log(machine.name, machine.unschedulable);
