import { Snapflow } from '@snapflow/sdk';

const IMAGE = 'ubuntu:24.04';
const FOLDER = '/tmp/reports';
const FOLDER_MODE = '755';
const REMOTE_FILE = `${FOLDER}/summary.txt`;

const snapflow = new Snapflow();

await using sandbox = await snapflow.sandboxes.create({ image: IMAGE });

await sandbox.fs.createFolder(FOLDER, FOLDER_MODE);
await sandbox.fs.uploadFile(Buffer.from('orders: 42\n'), REMOTE_FILE);

for (const file of await sandbox.fs.listFiles(FOLDER)) {
	console.log(file.name, file.size, file.modifiedAt);
}

const contents = await sandbox.fs.downloadFile(REMOTE_FILE);
console.log(contents.toString());
