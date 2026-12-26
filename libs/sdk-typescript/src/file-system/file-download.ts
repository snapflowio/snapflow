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

import { downloadFiles as requestFileDownloads } from '@snapflow/toolbox-api-client';
import * as pathe from 'pathe';
import type { ToolboxAccess } from '../edge/edge-toolbox-session';
import {
	createRequestSnapflowError,
	createSnapflowError,
	SnapflowError,
} from '../errors/snapflow-error';
import { processDownloadFilesResponseWithBusboy } from '../utils/busboy-download';
import {
	CONTENT_TYPE_HEADER,
	type PendingDownload,
	processDownloadFilesResponseWithBuffered,
} from '../utils/download-response';
import { requestSignal } from '../utils/http';
import { nodeBuiltin } from '../utils/import';
import { RUNTIME, Runtime } from '../utils/runtime';
import { tapWebStream } from '../utils/stream-tap';
import { fileTransferStallGuard, stalledOr } from '../utils/timeout';
import type {
	FileDownloadErrorDetails,
	FileDownloadRequest,
	FileDownloadResponse,
} from './file-system.types';

const MISSING_FILE_DATA_ERROR = 'No data received for this file';

export function isBufferedDownloadRuntime(): boolean {
	return RUNTIME === Runtime.BROWSER || RUNTIME === Runtime.SERVERLESS;
}

export function createFileDownloadError(
	error: string,
	errorDetails?: FileDownloadErrorDetails
): SnapflowError {
	if (!errorDetails) {
		return new SnapflowError(error);
	}

	return createSnapflowError(errorDetails.message, {
		status: errorDetails.statusCode,
		code: errorDetails.errorCode,
	});
}

async function prepareDestinations(files: FileDownloadRequest[]) {
	for (const file of files) {
		if (file.destination) {
			const fs = nodeBuiltin(
				'node:fs',
				'Downloading files to local files is not supported: '
			);
			await fs.promises.mkdir(pathe.dirname(file.destination), {
				recursive: true,
			});
		}
	}
}

function toDownloadResponse({
	source,
	metadata,
}: PendingDownload): FileDownloadResponse {
	const error =
		metadata.error || (!metadata.result ? MISSING_FILE_DATA_ERROR : undefined);

	return {
		source,
		result: error ? undefined : metadata.result,
		error,
		errorDetails: error ? metadata.errorDetails : undefined,
	};
}

export async function downloadFiles(
	toolbox: ToolboxAccess,
	files: FileDownloadRequest[],
	timeoutSec: number | undefined,
	signal: AbortSignal | undefined
): Promise<FileDownloadResponse[]> {
	if (files.length === 0) return [];

	const downloads: PendingDownload[] = files.map(({ source, destination }) => ({
		source,
		metadata: { destination },
	}));
	await prepareDestinations(files);

	const client = await toolbox.client(signal);
	const stall = fileTransferStallGuard();
	try {
		const { response } = await requestFileDownloads({
			client,
			body: { paths: files.map((file) => file.source) },
			parseAs: 'stream',
			signal: requestSignal(timeoutSec, signal, stall.signal),
		});
		const body = response.body && tapWebStream(response.body, stall.progress);
		const contentType = response.headers.get(CONTENT_TYPE_HEADER) ?? '';
		const processResponse = isBufferedDownloadRuntime()
			? processDownloadFilesResponseWithBuffered
			: processDownloadFilesResponseWithBusboy;
		await processResponse(body, contentType, downloads);
	} catch (error) {
		throw signal?.aborted
			? error
			: createRequestSnapflowError(stalledOr(stall, error));
	} finally {
		stall.dispose();
	}

	return downloads.map(toDownloadResponse);
}
