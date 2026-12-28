/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { HttpStatus } from '#lib/api/errors/error-catalog.ts';
import { SnapflowError } from '#lib/api/errors/snapflow-error.ts';

const UPLOAD_FAILED_MESSAGE =
	'The upload failed. Check your connection, then try again.';

interface FileUpload {
	url: string;
	file: File;
	contentType: string;
	onProgress: (fraction: number) => void;
	signal?: AbortSignal;
}

export function uploadFile({
	url,
	file,
	contentType,
	onProgress,
	signal,
}: FileUpload): Promise<void> {
	return new Promise((resolve, reject) => {
		signal?.throwIfAborted();
		const request = new XMLHttpRequest();
		const fail = () => reject(new SnapflowError(UPLOAD_FAILED_MESSAGE));
		request.upload.addEventListener('progress', ({ loaded, total }) => {
			if (total > 0) onProgress(loaded / total);
		});
		request.addEventListener('error', fail);
		request.addEventListener('abort', fail);
		const abort = () => request.abort();
		signal?.addEventListener('abort', abort);
		request.addEventListener('loadend', () =>
			signal?.removeEventListener('abort', abort)
		);
		request.addEventListener('load', () => {
			if (request.status === HttpStatus.OK) resolve();
			else fail();
		});
		request.open('PUT', url);
		request.setRequestHeader('Content-Type', contentType);
		request.send(file);
	});
}
