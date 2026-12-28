import { Snapflow } from '@snapflow/sdk';

const MACHINE_ID = '6f1c9a52-3d4b-4e8f-9a1b-2c3d4e5f6a7b';
const WINDOW_START_MINUTE_UTC = 120;
const WINDOW_DURATION_MINUTES = 180;

const snapflow = new Snapflow();
const machine = snapflow.machine(MACHINE_ID);

const { hostSettings } = await machine.get();
const updated = await machine.setHostSettings({
	...hostSettings,
	maintenanceWindow: {
		startMinuteUtc: WINDOW_START_MINUTE_UTC,
		durationMinutes: WINDOW_DURATION_MINUTES,
	},
});
console.log(updated.hostSettings.maintenanceWindow);
