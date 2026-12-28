import { Snapflow } from '@snapflow/sdk';

const MACHINE_ID = '6f1c9a52-3d4b-4e8f-9a1b-2c3d4e5f6a7b';
const CPU_ALERT_PERCENT = 90;
const MEMORY_ALERT_PERCENT = 90;

const snapflow = new Snapflow();

const alerts = await snapflow.machine(MACHINE_ID).setThresholds({
	cpuPercent: CPU_ALERT_PERCENT,
	memoryPercent: MEMORY_ALERT_PERCENT,
	diskPercent: null,
});
console.log(alerts);
