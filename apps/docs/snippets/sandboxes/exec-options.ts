import { Snapflow, SnapflowTimeoutError } from '@snapflow/sdk';

const IMAGE = 'node:22';
const COMMAND = 'npm --version && echo "$GREETING from $(pwd)"';
const WORKING_DIRECTORY = '/tmp';
const TIMEOUT_SECONDS = 30;

const snapflow = new Snapflow();

await using sandbox = await snapflow.sandboxes.create({ image: IMAGE });

try {
	const { exitCode, stdout, stderr } = await sandbox.process.exec(COMMAND, {
		cwd: WORKING_DIRECTORY,
		env: { GREETING: 'Hello' },
		timeout: TIMEOUT_SECONDS,
	});
	console.log(exitCode, stdout, stderr);
} catch (error) {
	if (!(error instanceof SnapflowTimeoutError)) throw error;
	console.log(`The command ran longer than ${TIMEOUT_SECONDS} seconds`);
}
