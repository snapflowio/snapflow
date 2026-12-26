import { Snapflow } from '@snapflow/sdk';

const IMAGE = 'ubuntu:24.04';
const COLUMNS = 120;
const ROWS = 30;

const snapflow = new Snapflow();

await using sandbox = await snapflow.sandboxes.create({ image: IMAGE });

const decoder = new TextDecoder();

await using terminal = await sandbox.ptys.create({
	cols: COLUMNS,
	rows: ROWS,
	onData: (data) => {
		process.stdout.write(decoder.decode(data, { stream: true }));
	},
});

await terminal.write('ls -la /\n');
await terminal.write('exit\n');

const { exitCode } = await terminal.wait();
console.log(`terminal ${terminal.sessionId} exited with ${exitCode}`);
