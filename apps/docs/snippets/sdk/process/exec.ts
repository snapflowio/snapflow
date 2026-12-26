import { Snapflow } from '@snapflow/sdk';

const IMAGE = 'ubuntu:24.04';
const WORK_DIR = '/tmp';
const TIMEOUT_SECONDS = 30;

const snapflow = new Snapflow();

await using sandbox = await snapflow.sandboxes.create({ image: IMAGE });

const { exitCode, stdout, stderr } = await sandbox.process.exec(
	'echo "$GREETING from $(pwd)"',
	{
		cwd: WORK_DIR,
		env: { GREETING: 'hello' },
		timeout: TIMEOUT_SECONDS,
	}
);
console.log(exitCode, stdout, stderr);
