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

import type {
	CreateDropUpload,
	DropUpload,
	SaveDropSource,
} from '@snapflow/api-client';
import { SdkErrorCode } from '../../errors/error-catalog';
import {
	createRequestSnapflowError,
	SnapflowError,
} from '../../errors/snapflow-error';

const HASH_ALGORITHM = 'SHA-256';
const HEX_RADIX = 16;
const HEX_DIGITS_PER_BYTE = 2;

export interface SourceArchive extends Pick<SaveDropSource, 'buildPath'> {
	zip: Blob;
}

async function sha256(data: Blob): Promise<string> {
	const digest = await globalThis.crypto.subtle.digest(
		HASH_ALGORITHM,
		await data.arrayBuffer()
	);
	return Array.from(new Uint8Array(digest), (byte) =>
		byte.toString(HEX_RADIX).padStart(HEX_DIGITS_PER_BYTE, '0')
	).join('');
}

export async function uploadSourceArchive(
	fetchWithRetries: typeof fetch,
	zip: Blob,
	prepare: (archive: CreateDropUpload) => Promise<DropUpload>,
	signal?: AbortSignal
): Promise<string> {
	const hash = await sha256(zip);
	const { url, contentType } = await prepare({ hash, sizeBytes: zip.size });
	let response: Response;
	try {
		response = await fetchWithRetries(url, {
			method: 'PUT',
			headers: { 'Content-Type': contentType },
			body: zip,
			signal,
		});
	} catch (error) {
		throw createRequestSnapflowError(error);
	}
	if (!response.ok) {
		throw new SnapflowError(
			`The upload of the source archive failed with status ${response.status}`,
			{ status: response.status, code: SdkErrorCode.SOURCE_UPLOAD_FAILED }
		);
	}
	return hash;
}
