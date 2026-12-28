import { Snapflow } from '@snapflow/sdk';

const SNAPSHOT_NAME = 'data-tools';
const SORT_FIELD = 'last_used_at';
const LOG_LINES = 50;

const snapflow = new Snapflow();

for await (const snapshot of snapflow.snapshots.list({ sort: SORT_FIELD })) {
	console.log(snapshot.name, snapshot.state, snapshot.lastUsedAt);
}

const snapshot = snapflow.snapshot(SNAPSHOT_NAME);
const { lines } = await snapshot.buildLogs({ tail: LOG_LINES });
for (const line of lines) {
	console.log(line.time, line.text);
}

await snapshot.delete();
