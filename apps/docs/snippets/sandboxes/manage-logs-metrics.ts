import { Snapflow } from '@snapflow/sdk';

const SANDBOX_NAME = 'build-cache';
const LOG_LINES = 100;
const SINCE = '30m';

const snapflow = new Snapflow();
const sandbox = snapflow.sandbox(SANDBOX_NAME);

const { lines } = await sandbox.logs({ tail: LOG_LINES, since: SINCE });
for (const { time, stream, text } of lines) {
	console.log(time, stream, text);
}

const { series } = await sandbox.metrics({ since: SINCE });
for (const { container, points } of series) {
	const latest = points.at(-1);
	console.log(container, latest?.cpuPercent, latest?.memoryBytes);
}
