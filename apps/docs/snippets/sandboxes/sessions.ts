import { Snapflow } from '@snapflow/sdk';

const IMAGE = 'node:22';
const SESSION_NAME = 'build';

const snapflow = new Snapflow();

await using sandbox = await snapflow.sandboxes.create({ image: IMAGE });

const shell = await sandbox.process.sessions.create(SESSION_NAME);
const setup = await shell.run(
	'mkdir -p /tmp/app && cd /tmp/app && export STAGE=test'
);
await setup.wait();

const check = await shell.run('echo "$STAGE in $(pwd)"');
const { exitCode, stdout } = await check.wait();
console.log(exitCode, stdout);

const sameShell = sandbox.process.session(SESSION_NAME);
const { commands } = await sameShell.get();
console.log(`${commands.length} commands ran in ${SESSION_NAME}`);

await sameShell.delete();
