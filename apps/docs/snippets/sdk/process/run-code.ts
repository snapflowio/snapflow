import { Snapflow } from '@snapflow/sdk';

const IMAGE = 'python:3.13-slim';
const CODE = 'import sys\nprint(sys.argv[1:])';

const snapflow = new Snapflow();

await using sandbox = await snapflow.sandboxes.create({
	image: IMAGE,
	language: 'python',
});

const { exitCode, stdout, charts } = await sandbox.process.runCode(CODE, {
	argv: ['--fast'],
});
console.log(exitCode, stdout, charts.length);
