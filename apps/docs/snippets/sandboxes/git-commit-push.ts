import { Snapflow } from '@snapflow/sdk';

const IMAGE = 'node:22';
const REPOSITORY_URL = 'https://github.com/example/shop.git';
const CLONE_PATH = '/tmp/shop';
const BRANCH = 'update-readme';
const GIT_USERNAME = 'x-access-token';
const GIT_TOKEN = '<token that can push to the repository>';

const credentials = { username: GIT_USERNAME, password: GIT_TOKEN };

const snapflow = new Snapflow();

await using sandbox = await snapflow.sandboxes.create({ image: IMAGE });

await sandbox.git.clone({
	url: REPOSITORY_URL,
	path: CLONE_PATH,
	...credentials,
});
await sandbox.git.createBranch({ path: CLONE_PATH, name: BRANCH });

await sandbox.fs.uploadFile(
	Buffer.from('# Shop\n\nBuilt in a Snapflow sandbox.\n'),
	`${CLONE_PATH}/README.md`
);

await sandbox.git.add({ path: CLONE_PATH, files: ['README.md'] });
const { hash } = await sandbox.git.commit({
	path: CLONE_PATH,
	message: 'Update the README',
	author: 'Shop Bot',
	email: 'bot@example.com',
});
await sandbox.git.push({ path: CLONE_PATH, ...credentials });
console.log(`pushed ${hash} to ${BRANCH}`);
