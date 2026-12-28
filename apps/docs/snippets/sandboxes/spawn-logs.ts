import { Snapflow } from '@snapflow/sdk';

const IMAGE = 'node:22';
const COMMAND = 'for step in 1 2 3; do echo "step $step"; sleep 1; done';

const snapflow = new Snapflow();

await using sandbox = await snapflow.sandboxes.create({ image: IMAGE });

await using job = await sandbox.process.spawn(COMMAND, { cwd: '/tmp' });

for await (const { stream, data } of job.logs()) {
	(stream === 'stderr' ? process.stderr : process.stdout).write(data);
}

const { exitCode } = await job.wait();
console.log(`exit code ${exitCode}`);
