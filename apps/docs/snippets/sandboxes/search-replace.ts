import { Snapflow } from '@snapflow/sdk';

const IMAGE = 'ubuntu:24.04';
const PROJECT = '/tmp/site';
const CONFIG_FILE = `${PROJECT}/config.env`;

const snapflow = new Snapflow();

await using sandbox = await snapflow.sandboxes.create({ image: IMAGE });

await sandbox.fs.uploadFiles([
	{
		source: Buffer.from('API_URL=http://localhost\n'),
		destination: CONFIG_FILE,
	},
	{
		source: Buffer.from('<h1>Shop</h1>\n'),
		destination: `${PROJECT}/index.html`,
	},
]);

const { files } = await sandbox.fs.searchFiles(PROJECT, '*.env');
console.log(files);

const matches = await sandbox.fs.findFiles(PROJECT, 'localhost');
for (const { file, line, content } of matches) {
	console.log(`${file}:${line} ${content}`);
}

const results = await sandbox.fs.replaceInFiles(
	files,
	'http://localhost',
	'https://api.example.com'
);
console.log(results);
