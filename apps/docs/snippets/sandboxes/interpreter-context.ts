import { Snapflow } from '@snapflow/sdk';

const IMAGE = 'python:3.12-slim';
const RUN_TIMEOUT_SECONDS = 60;

const snapflow = new Snapflow();

await using sandbox = await snapflow.sandboxes.create({ image: IMAGE });

const context = await sandbox.codeInterpreter.createContext({ cwd: '/tmp' });

await sandbox.codeInterpreter.run('prices = [4.5, 12.0, 7.25]', { context });

const result = await sandbox.codeInterpreter.run('print(sum(prices))', {
	context,
	timeout: RUN_TIMEOUT_SECONDS,
	onStdout: ({ output }) => {
		process.stdout.write(output);
	},
});

const failed = await sandbox.codeInterpreter.run('print(1 / 0)', { context });
console.log(result.stdout, failed.error?.name, failed.error?.value);

await sandbox.codeInterpreter.deleteContext(context);
