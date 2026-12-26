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

import { isAbortError, SnapflowError } from '../errors/snapflow-error';
import type {
	DownloadMetadata,
	FileDownloadErrorDetails,
} from '../file-system/file-system.types';
import { collectStreamBytes, toBuffer } from './binary';
import { parseMultipartWithFormData } from './multipart';
import { optionalString, parseJsonRecord } from './record';

export const DOWNLOAD_FILE_FIELD = 'file';
export const DOWNLOAD_ERROR_FIELD = 'error';
export const DOWNLOAD_CANCELLED_MESSAGE = 'Download cancelled';
export const CONTENT_TYPE_HEADER = 'content-type';

const JSON_CONTENT_TYPE_PATTERN = /application\/json/i;

export interface PendingDownload {
	source: string;
	metadata: DownloadMetadata;
}

type DownloadErrorPartResult = {
	message: string;
	errorDetails?: FileDownloadErrorDetails;
};

function parseDownloadErrorPart(
	data: Uint8Array,
	contentType: string
): DownloadErrorPartResult {
	const text = new TextDecoder().decode(data).trim();
	const payload = JSON_CONTENT_TYPE_PATTERN.test(contentType)
		? parseJsonRecord(text)
		: undefined;
	if (!payload) {
		return { message: text };
	}

	const { message: reported, statusCode, code } = payload;
	const message = optionalString(reported) ?? text;
	return {
		message,
		errorDetails: {
			message,
			statusCode: typeof statusCode === 'number' ? statusCode : undefined,
			errorCode: optionalString(code),
		},
	};
}

export function assignDownloadErrorPart(
	metadata: DownloadMetadata,
	data: Uint8Array,
	contentType: string
): void {
	const { message, errorDetails } = parseDownloadErrorPart(data, contentType);
	metadata.error = message;
	metadata.errorDetails = errorDetails;
}

export function takePendingDownload(
	pending: PendingDownload[],
	source: string
): DownloadMetadata | undefined {
	const index = pending.findIndex((download) => download.source === source);
	return index < 0 ? undefined : pending.splice(index, 1)[0]?.metadata;
}

export async function processDownloadFilesResponseWithBuffered(
	body: ReadableStream<Uint8Array> | null,
	contentType: string,
	downloads: readonly PendingDownload[]
): Promise<void> {
	const pending = [...downloads];
	const parts = await parseMultipartWithFormData(
		await collectStreamBytes(body),
		contentType
	);
	for (const part of parts) {
		const metadata = takePendingDownload(pending, part.filename);
		if (!metadata) {
			throw new SnapflowError(`Received unexpected file "${part.filename}".`);
		}
		if (part.fieldName === DOWNLOAD_ERROR_FIELD) {
			assignDownloadErrorPart(metadata, part.data, part.contentType);
		} else if (part.fieldName === DOWNLOAD_FILE_FIELD) {
			metadata.result = toBuffer(part.data);
		}
	}
}

export function normalizeDownloadStreamError(error: unknown): unknown {
	return isAbortError(error)
		? new SnapflowError(DOWNLOAD_CANCELLED_MESSAGE)
		: error;
}
