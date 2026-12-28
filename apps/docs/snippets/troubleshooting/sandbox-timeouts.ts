import {
	SdkErrorCode,
	Snapflow,
	SnapflowError,
	SnapflowTimeoutError,
	SnapflowWaitTimeoutError,
} from '@snapflow/sdk';

const SANDBOX_NAME = 'build-runner';
const START_TIMEOUT_SECONDS = 120;
const COMMAND = 'npm test';
const COMMAND_TIMEOUT_SECONDS = 300;

const snapflow = new Snapflow();
const sandbox = snapflow.sandbox(SANDBOX_NAME);

try {
	await sandbox.start({ timeout: START_TIMEOUT_SECONDS });
	const { exitCode } = await sandbox.process.exec(COMMAND, {
		timeout: COMMAND_TIMEOUT_SECONDS,
	});
	console.log(exitCode);
} catch (error) {
	if (error instanceof SnapflowWaitTimeoutError) {
		console.log(error.code, error.state);
	} else if (
		error instanceof SnapflowTimeoutError &&
		error.code === SdkErrorCode.COMMAND_TIMEOUT
	) {
		console.log(error.message);
	} else if (!(error instanceof SnapflowError)) {
		throw error;
	}
	const { state, errorReason, recoverable } = await sandbox.get();
	console.log(state, errorReason, recoverable);
}
