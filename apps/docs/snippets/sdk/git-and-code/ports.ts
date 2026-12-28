import { Snapflow } from '@snapflow/sdk';

const SANDBOX_NAME = 'build-runner';
const PORT = 8000;

const snapflow = new Snapflow();
const sandbox = snapflow.sandbox(SANDBOX_NAME);

console.log(await sandbox.ports.list());
console.log(await sandbox.ports.isInUse(PORT));
