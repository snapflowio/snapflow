import { Snapflow } from '@snapflow/sdk';

const SERVICE_ID = '00000000-0000-4000-8000-000000000000';
const SCHEDULE_ID = '00000000-0000-4000-8000-000000000001';
const RUN_TIMEOUT_SECONDS = 600;

const snapflow = new Snapflow();

const schedule = snapflow.service(SERVICE_ID).schedule(SCHEDULE_ID);

const run = snapflow.deployment((await schedule.run()).id);

for await (const line of run.logs()) {
	console.log(line.text);
}

const finished = await run.wait({ timeout: RUN_TIMEOUT_SECONDS });
console.log(finished.status);

for (const earlier of await schedule.runs()) {
	console.log(earlier.createdAt, earlier.status);
}
