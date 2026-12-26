import { ScheduleShell, Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'web';
const SCHEDULE_NAME = 'Nightly cleanup';
const CRON_EXPRESSION = '0 3 * * *';
const TIMEZONE = 'Europe/Berlin';
const COMMAND = 'npm run cleanup';
const RUN_TIMEOUT_SECONDS = 900;
const WAIT_TIMEOUT_SECONDS = 1200;

const snapflow = new Snapflow();

const web = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME);

const schedule = await web.schedules.create({
	name: SCHEDULE_NAME,
	cronExpression: CRON_EXPRESSION,
	timezone: TIMEZONE,
	shell: ScheduleShell.Sh,
	command: COMMAND,
	timeoutSeconds: RUN_TIMEOUT_SECONDS,
});
console.log(schedule.nextRunAt);

const run = await web.schedule(schedule.id).run();
const finished = await snapflow
	.deployment(run.id)
	.wait({ timeout: WAIT_TIMEOUT_SECONDS });
console.log(finished.status);

for (const line of await snapflow.deployment(run.id).logs()) {
	console.log(line.text);
}
