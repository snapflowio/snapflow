import { ScheduleShell, Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'web';
const NAME = 'Clean up sessions';
const COMMAND = 'node scripts/clean-sessions.js';
const EVERY_HOUR = '0 * * * *';
const TIMEOUT_SECONDS = 600;

const snapflow = new Snapflow();

const web = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME);

const schedule = await web.schedules.create({
	name: NAME,
	command: COMMAND,
	cronExpression: EVERY_HOUR,
	shell: ScheduleShell.Sh,
	timeoutSeconds: TIMEOUT_SECONDS,
});

console.log(schedule.id, schedule.nextRunAt);
