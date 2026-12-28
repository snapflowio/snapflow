/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Readable } from 'node:stream';
import { SnapflowError } from '../errors/snapflow-error';
import { createFileDownloadError, downloadFiles } from './file-download';
import { openDownloadStream } from './file-download-stream';
import type {
	DownloadStreamOptions,
	FileDownloadRequest,
	FileDownloadResponse,
	FileUpload,
	TransferOptions,
	UploadSource,
	UploadStreamOptions,
} from './file-system.types';
import { FileSystemOperations } from './file-system-operations';
import { uploadFileStream, uploadFiles } from './file-upload';

export class FileSystem extends FileSystemOperations {
	async downloadFile(
		remotePath: string,
		options: TransferOptions = {}
	): Promise<Buffer> {
		const response = await this.downloadOne({ source: remotePath }, options);
		if (!Buffer.isBuffer(response.result)) {
			throw new SnapflowError(
				`The download of ${remotePath} returned no content`
			);
		}
		return response.result;
	}

	async downloadFileTo(
		remotePath: string,
		localPath: string,
		options: TransferOptions = {}
	): Promise<void> {
		await this.downloadOne(
			{ source: remotePath, destination: localPath },
			options
		);
	}

	downloadFileStream(
		remotePath: string,
		options: DownloadStreamOptions = {}
	): Promise<Readable> {
		return openDownloadStream(this.toolbox, remotePath, options);
	}

	downloadFiles(
		files: FileDownloadRequest[],
		{ timeout, signal }: TransferOptions = {}
	): Promise<FileDownloadResponse[]> {
		return downloadFiles(this.toolbox, files, timeout, signal);
	}

	uploadFile(
		source: string | Buffer,
		remotePath: string,
		options: TransferOptions = {}
	): Promise<void> {
		return this.uploadFiles([{ source, destination: remotePath }], options);
	}

	uploadFileStream(
		source: UploadSource,
		remotePath: string,
		options: UploadStreamOptions = {}
	): Promise<void> {
		return uploadFileStream(this.toolbox, source, remotePath, options);
	}

	uploadFiles(
		files: FileUpload[],
		{ timeout, signal }: TransferOptions = {}
	): Promise<void> {
		return uploadFiles(this.toolbox, files, timeout, signal);
	}

	private async downloadOne(
		request: FileDownloadRequest,
		options: TransferOptions
	): Promise<FileDownloadResponse> {
		const [response] = await this.downloadFiles([request], options);
		if (!response) {
			throw new SnapflowError(
				`The download of ${request.source} returned no response`
			);
		}
		if (response.error) {
			throw createFileDownloadError(response.error, response.errorDetails);
		}
		return response;
	}
}
