import { Snapflow } from '@snapflow/sdk';

const SNAPSHOT_NAME = 'python-3-12';

const snapflow = new Snapflow();
const snapshot = snapflow.snapshot(SNAPSHOT_NAME);

await snapshot.activate();
console.log((await snapshot.get()).state);
