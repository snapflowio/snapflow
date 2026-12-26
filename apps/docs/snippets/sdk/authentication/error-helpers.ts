import {
	errorClassFor,
	HttpStatus,
	nextStepFor,
	SdkErrorCode,
	Snapflow,
	SnapflowError,
	SnapflowNotFoundError,
} from '@snapflow/sdk';

const SANDBOX_NAME = 'build-runner';

const snapflow = new Snapflow();

try {
	await snapflow.sandbox(SANDBOX_NAME).get();
} catch (error) {
	if (!(error instanceof SnapflowError)) throw error;
	if (error instanceof SnapflowNotFoundError) {
		console.log(`No sandbox named ${SANDBOX_NAME}`);
	} else {
		console.log(error.status, error.code, error.nextStep);
	}
}

console.log(errorClassFor(HttpStatus.TOO_MANY_REQUESTS).name);
console.log(nextStepFor(SdkErrorCode.REQUEST_TIMEOUT, undefined));
