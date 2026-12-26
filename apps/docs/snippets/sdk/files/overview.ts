import { Snapflow } from '@snapflow/sdk';

const IMAGE = 'ubuntu:24.04';
const PROJECT_DIR = '/srv/app';
const CONFIG_PATH = `${PROJECT_DIR}/config.json`;
const FOLDER_MODE = '755';

const snapflow = new Snapflow();

await using sandbox = await snapflow.sandboxes.create({ image: IMAGE });

await sandbox.fs.createFolder(PROJECT_DIR, FOLDER_MODE);
await sandbox.fs.uploadFile(
	Buffer.from(JSON.stringify({ debug: true })),
	CONFIG_PATH
);

for (const file of await sandbox.fs.listFiles(PROJECT_DIR)) {
	console.log(file.name, file.size, file.mode);
}

const content = await sandbox.fs.downloadFile(CONFIG_PATH);
console.log(content.toString('utf8'));
