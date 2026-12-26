import { createReadStream, createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { Snapflow } from '@snapflow/sdk';

const IMAGE = 'ubuntu:24.04';
const LOCAL_ARCHIVE = './dataset.tar.gz';
const REMOTE_ARCHIVE = '/srv/data/dataset.tar.gz';
const LOCAL_COPY = './dataset-copy.tar.gz';

const snapflow = new Snapflow();

await using sandbox = await snapflow.sandboxes.create({ image: IMAGE });

await sandbox.fs.uploadFileStream(
	createReadStream(LOCAL_ARCHIVE),
	REMOTE_ARCHIVE,
	{ onProgress: ({ bytesSent }) => console.log('sent', bytesSent) }
);

const download = await sandbox.fs.downloadFileStream(REMOTE_ARCHIVE, {
	onProgress: ({ bytesReceived, totalBytes }) =>
		console.log('received', bytesReceived, totalBytes),
});
await pipeline(download, createWriteStream(LOCAL_COPY));
