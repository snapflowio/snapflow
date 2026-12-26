import { Snapflow } from '@snapflow/sdk';

const SNAPSHOT_NAME = 'python-data-tools';
const NAME_FILTER = 'python';
const LOG_TAIL = 50;

const snapflow = new Snapflow();

for await (const snapshot of snapflow.snapshots.list({ name: NAME_FILTER })) {
	console.log(snapshot.name, snapshot.state);
}

const snapshot = snapflow.snapshot(SNAPSHOT_NAME);
const { lines } = await snapshot.buildLogs({ tail: LOG_TAIL });
console.log(lines.map(({ text }) => text).join('\n'));

await snapshot.deactivate();
await snapshot.delete();
