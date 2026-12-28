import { Snapflow } from '@snapflow/sdk';

const IMAGE = 'ubuntu:24.04';
const COMMAND = 'for i in 1 2 3; do echo "step $i"; sleep 1; done';

const snapflow = new Snapflow();

await using sandbox = await snapflow.sandboxes.create({ image: IMAGE });

await using command = await sandbox.process.spawn(COMMAND);

for await (const { stream, data } of command.logs()) {
	console.log(stream, data.trim());
}

const { exitCode } = await command.wait();
console.log(exitCode);
