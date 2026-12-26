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

import type { Readable as NodeReadable } from 'node:stream';
import type { UploadFilesData } from '@snapflow/toolbox-api-client';
import type { ToolboxAccess } from '../edge/edge-toolbox-session';
import { SnapflowError } from '../errors/snapflow-error';
import { CONTENT_TYPE_HEADER } from '../utils/download-response';
import { requestSignal } from '../utils/http';
import { nodeBuiltin } from '../utils/import';
import { RUNTIME, Runtime } from '../utils/runtime';
import { fileTransferStallGuard, stalledOr } from '../utils/timeout';
import {
	coerceUploadSource,
	createAbortError,
	LOCAL_UPLOAD_IMPORT_ERROR_PREFIX,
	UPLOAD_IMPORT_ERROR_PREFIX,
	uploadPieces,
	wrapWithUploadProgress,
} from '../utils/upload-source';
import type {
	FileUpload,
	UploadSource,
	UploadStreamOptions,
} from './file-system.types';

const BULK_UPLOAD_URL: UploadFilesData['url'] = '/files/bulk-upload';
const OCTET_STREAM_CONTENT_TYPE = 'application/octet-stream';
const MULTIPART_BOUNDARY_PREFIX = 'snapflow-upload-';
const MULTIPART_LINE_BREAK = '\r\n';
const STREAMING_REQUEST_INIT = { duplex: 'half' } as const;
const RAW_BODY = { bodySerializer: null } as const;
const UPLOAD_RESPONSE_PARSE_MODE = 'text';
const UPLOAD_REDIRECT_MODE: RequestRedirect = 'error';
const STREAMED_FILE_NAME = 'file';

function isWebUploadRuntime(): boolean {
	return (
		RUNTIME === Runtime.DENO ||
		RUNTIME === Runtime.BROWSER ||
		RUNTIME === Runtime.SERVERLESS
	);
}

function uploadFieldName(index: number, field: 'path' | 'file'): string {
	return `files[${index}].${field}`;
}

async function toUploadBlob(source: Uint8Array | string): Promise<Blob> {
	if (typeof source === 'string') {
		const fs = nodeBuiltin('node:fs', LOCAL_UPLOAD_IMPORT_ERROR_PREFIX);
		return fs.openAsBlob(source, { type: OCTET_STREAM_CONTENT_TYPE });
	}
	return new Blob([source.slice()], { type: OCTET_STREAM_CONTENT_TYPE });
}

function multipartFilePreamble(boundary: string, remotePath: string): string {
	return [
		`--${boundary}`,
		`Content-Disposition: form-data; name="${uploadFieldName(0, 'path')}"`,
		'',
		remotePath,
		`--${boundary}`,
		`Content-Disposition: form-data; name="${uploadFieldName(0, 'file')}"; filename="${STREAMED_FILE_NAME}"`,
		`Content-Type: ${OCTET_STREAM_CONTENT_TYPE}`,
		'',
		'',
	].join(MULTIPART_LINE_BREAK);
}

async function* multipartFileBody(
	boundary: string,
	remotePath: string,
	file: NodeReadable
): AsyncGenerator<Uint8Array> {
	const encoder = new TextEncoder();
	yield encoder.encode(multipartFilePreamble(boundary, remotePath));
	for await (const chunk of file) {
		yield* uploadPieces(chunk as Uint8Array);
	}
	yield encoder.encode(
		`${MULTIPART_LINE_BREAK}--${boundary}--${MULTIPART_LINE_BREAK}`
	);
}

async function* trackedPieces(
	body: AsyncIterable<Uint8Array>,
	onPiece: () => void
): AsyncGenerator<Uint8Array> {
	for await (const chunk of body) {
		for (const piece of uploadPieces(chunk)) {
			onPiece();
			yield piece;
		}
	}
}

export async function uploadFileStream(
	toolbox: ToolboxAccess,
	source: UploadSource,
	remotePath: string,
	options: UploadStreamOptions
): Promise<void> {
	if (isWebUploadRuntime()) {
		throw new SnapflowError(
			'uploadFileStream is not supported in browser, Deno, or serverless runtimes. Use uploadFile instead.'
		);
	}

	if (options.signal?.aborted) {
		throw createAbortError(remotePath);
	}

	const client = await toolbox
		.client(options.signal)
		.catch((error: unknown) => {
			throw options.signal?.aborted ? createAbortError(remotePath) : error;
		});
	const stall = fileTransferStallGuard();
	try {
		const tracked = wrapWithUploadProgress(
			coerceUploadSource(source),
			(progress) => {
				stall.progress();
				options.onProgress?.(progress);
			},
			options.signal
		);
		const stream = nodeBuiltin('node:stream', UPLOAD_IMPORT_ERROR_PREFIX);
		const boundary = `${MULTIPART_BOUNDARY_PREFIX}${crypto.randomUUID()}`;
		const body = stream.Readable.toWeb(
			stream.Readable.from(multipartFileBody(boundary, remotePath, tracked))
		);
		await client.post({
			url: BULK_UPLOAD_URL,
			body,
			headers: {
				'Content-Type': `multipart/form-data; boundary=${boundary}`,
			},
			...STREAMING_REQUEST_INIT,
			...RAW_BODY,
			parseAs: UPLOAD_RESPONSE_PARSE_MODE,
			redirect: UPLOAD_REDIRECT_MODE,
			signal: requestSignal(options.timeout, options.signal, stall.signal),
		});
	} catch (err) {
		if (options.signal?.aborted) {
			throw createAbortError(remotePath);
		}
		throw stalledOr(stall, err);
	} finally {
		stall.dispose();
	}
}

export async function uploadFiles(
	toolbox: ToolboxAccess,
	files: FileUpload[],
	timeout: number | undefined,
	signal: AbortSignal | undefined
): Promise<void> {
	const form = new FormData();

	for (const [index, { source, destination }] of files.entries()) {
		form.append(uploadFieldName(index, 'path'), destination);
		form.append(
			uploadFieldName(index, 'file'),
			await toUploadBlob(source),
			destination
		);
	}

	const client = await toolbox.client(signal);
	const request = {
		url: BULK_UPLOAD_URL,
		...RAW_BODY,
		parseAs: UPLOAD_RESPONSE_PARSE_MODE,
		redirect: UPLOAD_REDIRECT_MODE,
	} as const;
	if (isWebUploadRuntime()) {
		await client.post({
			...request,
			body: form,
			headers: { 'Content-Type': null },
			signal: requestSignal(timeout, signal),
		});
		return;
	}

	const encoded = new Response(form);
	const { Readable } = nodeBuiltin('node:stream', UPLOAD_IMPORT_ERROR_PREFIX);
	const stall = fileTransferStallGuard();
	try {
		await client.post({
			...request,
			body:
				encoded.body &&
				Readable.toWeb(
					Readable.from(trackedPieces(encoded.body, stall.progress))
				),
			headers: { 'Content-Type': encoded.headers.get(CONTENT_TYPE_HEADER) },
			...STREAMING_REQUEST_INIT,
			signal: requestSignal(timeout, signal, stall.signal),
		});
	} catch (error) {
		throw stalledOr(stall, error);
	} finally {
		stall.dispose();
	}
}
