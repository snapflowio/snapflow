import { Snapflow } from '@snapflow/sdk';

const IMAGE = 'ubuntu:24.04';
const REPOSITORY_URL = 'https://github.com/example/shop.git';
const REPOSITORY_PATH = '/srv/shop';
const BRANCH = 'docs-update';
const AUTHOR = 'Shop Bot';
const EMAIL = 'bot@example.com';
const HISTORY_LIMIT = 5;

const snapflow = new Snapflow();

await using sandbox = await snapflow.sandboxes.create({ image: IMAGE });

await sandbox.git.clone({ url: REPOSITORY_URL, path: REPOSITORY_PATH });
await sandbox.git.createBranch({ name: BRANCH, path: REPOSITORY_PATH });
await sandbox.git.checkout({ branch: BRANCH, path: REPOSITORY_PATH });

await sandbox.process.exec('echo "Updated" >> README.md', {
	cwd: REPOSITORY_PATH,
});

const { currentBranch, fileStatus } = await sandbox.git.status(REPOSITORY_PATH);
console.log(
	currentBranch,
	fileStatus.map(({ name }) => name)
);

await sandbox.git.add({ files: ['README.md'], path: REPOSITORY_PATH });
const { hash } = await sandbox.git.commit({
	path: REPOSITORY_PATH,
	message: 'Update README',
	author: AUTHOR,
	email: EMAIL,
});
console.log(hash);

const history = await sandbox.git.history({
	path: REPOSITORY_PATH,
	limit: HISTORY_LIMIT,
});
console.log(history.map(({ hash, message }) => `${hash} ${message}`));
