import { Snapflow } from '@snapflow/sdk';

const IMAGE = 'python:3.13-slim';
const WORK_DIR = '/srv/notebook';
const FOLDER_MODE = '755';
const TIMEOUT_SECONDS = 60;

const snapflow = new Snapflow();

await using sandbox = await snapflow.sandboxes.create({ image: IMAGE });

await sandbox.fs.createFolder(WORK_DIR, FOLDER_MODE);
const context = await sandbox.codeInterpreter.createContext({ cwd: WORK_DIR });
try {
	await sandbox.codeInterpreter.run('total = sum(range(10))', { context });
	const result = await sandbox.codeInterpreter.run('print(total)', {
		context,
		timeout: TIMEOUT_SECONDS,
		onStdout: ({ output }) => console.log('stdout', output),
	});
	console.log(result.stdout, result.error?.name);
} finally {
	await sandbox.codeInterpreter.deleteContext(context);
}
