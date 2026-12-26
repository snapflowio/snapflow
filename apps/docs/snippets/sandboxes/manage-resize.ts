import { CpuClass, Snapflow } from '@snapflow/sdk';

const SANDBOX_NAME = 'build-cache';
const NEW_SIZE = { cpu: 4, cpuClass: CpuClass.Dedicated, memory: 8, disk: 40 };

const snapflow = new Snapflow();
const sandbox = snapflow.sandbox(SANDBOX_NAME);

await sandbox.stop();
const resized = await sandbox.resize(NEW_SIZE);
console.log(resized.cpu, resized.memory, resized.disk);

await sandbox.start();
