import { Snapflow } from '@snapflow/sdk';

const SANDBOX_NAME = 'build-runner';
const PROJECT_DIR = '/srv/app';

const snapflow = new Snapflow();
const sandbox = snapflow.sandbox(SANDBOX_NAME);

const { files } = await sandbox.fs.searchFiles(PROJECT_DIR, '*.ts');
console.log(files);

for (const match of await sandbox.fs.findFiles(PROJECT_DIR, 'TODO')) {
	console.log(match.file, match.line, match.content);
}

const results = await sandbox.fs.replaceInFiles(
	files,
	'localhost:3000',
	'api.example.com'
);
console.log(results.filter(({ success }) => !success));
