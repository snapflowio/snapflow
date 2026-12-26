import { Snapflow } from '@snapflow/sdk';

const IMAGE = 'ubuntu:24.04';
const PROJECT_DIR = '/srv/app';

const snapflow = new Snapflow();

await using sandbox = await snapflow.sandboxes.create({ image: IMAGE });

const session = await sandbox.process.sessions.create();
try {
	await (await session.run(`mkdir -p ${PROJECT_DIR}`)).wait();
	await (await session.run(`cd ${PROJECT_DIR}`)).wait();
	const pwd = await session.run('pwd');
	const { stdout } = await pwd.wait();
	console.log(stdout.trim());

	const { commands } = await session.get();
	console.log(commands.map(({ command, exitCode }) => [command, exitCode]));
} finally {
	await session.delete();
}
