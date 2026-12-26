import { Snapflow } from '@snapflow/sdk';

const MACHINE_ID = '6f1c9a52-3d4b-4e8f-9a1b-2c3d4e5f6a7b';
const CPU_ALERT_PERCENT = 90;
const MEMORY_ALERT_PERCENT = 85;
const DISK_ALERT_PERCENT = 80;

const snapflow = new Snapflow();
const machine = snapflow.machine(MACHINE_ID);

await machine.setScheduling({ unschedulable: true });

await machine.setThresholds({
	cpuPercent: CPU_ALERT_PERCENT,
	memoryPercent: MEMORY_ALERT_PERCENT,
	diskPercent: DISK_ALERT_PERCENT,
});

const cleanup = await machine.freeDiskSpace();
console.log(cleanup.id, cleanup.status);

await machine.setScheduling({ unschedulable: false });
