import { Snapflow } from '@snapflow/sdk';

const IMAGE = 'node:22';
const REPOSITORY_URL = 'https://github.com/expressjs/express.git';
const CLONE_PATH = '/tmp/express';
const HISTORY_LIMIT = 5;

const snapflow = new Snapflow();

await using sandbox = await snapflow.sandboxes.create({ image: IMAGE });

await sandbox.git.clone({ url: REPOSITORY_URL, path: CLONE_PATH });

const { currentBranch, fileStatus } = await sandbox.git.status(CLONE_PATH);
console.log(currentBranch, fileStatus.length);

const history = await sandbox.git.history({
	path: CLONE_PATH,
	limit: HISTORY_LIMIT,
});
for (const commit of history) {
	console.log(commit.hash, commit.message);
}
