import { Snapflow } from '@snapflow/sdk';

const IMAGE = 'ubuntu:24.04';
const COLUMNS = 120;
const ROWS = 30;

const snapflow = new Snapflow();
const decoder = new TextDecoder();

await using sandbox = await snapflow.sandboxes.create({ image: IMAGE });

await using pty = await sandbox.ptys.create({
	cols: COLUMNS,
	rows: ROWS,
	onData: (data) => {
		process.stdout.write(decoder.decode(data));
	},
});

await pty.write('ls /\n');
await pty.write('exit\n');

const { exitCode } = await pty.wait();
console.log(exitCode);
