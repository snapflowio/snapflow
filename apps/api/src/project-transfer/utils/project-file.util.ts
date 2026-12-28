/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	createCipheriv,
	createDecipheriv,
	randomBytes,
	scrypt,
} from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';
import { PROJECT_FILE_EXTENSION } from '@snapflow/schemas/project/constants/project-transfer.constants';
import { appNameBase } from '@snapflow/schemas/service/utils/app-name.util';
import * as z from 'zod';
import {
	ENCRYPTION_ALGORITHM,
	ENCRYPTION_AUTH_TAG_BYTES,
	ENCRYPTION_ENCODING,
	ENCRYPTION_KEY_BYTES,
	ENCRYPTION_NONCE_BYTES,
} from '../../infra/encryption/constants/encryption.constants';
import {
	PROJECT_FILE,
	PROJECT_FILE_ENCRYPTION,
	PROJECT_TRANSFER_LIMITS,
} from '../constants/project-transfer.constants';
import { PROJECT_TRANSFER_ERRORS } from '../exceptions/project-transfer.exception';

const AUTHENTICATED_HEADER = Buffer.from(
	`${PROJECT_FILE.FORMAT}:${PROJECT_FILE.VERSION}`
);

const projectFileHeaderSchema = z.object({
	format: z.literal(PROJECT_FILE.FORMAT),
	version: z.int().positive(),
});

const projectFileSchema = projectFileHeaderSchema.extend({
	salt: z.base64(),
	nonce: z.base64(),
	authTag: z.base64(),
	content: z.base64(),
});

type ProjectFile = z.output<typeof projectFileSchema>;

export function projectFileName(
	projectName: string,
	exportedAt: string
): string {
	const [date] = exportedAt.split('T');
	return `${appNameBase(projectName)}-${date}${PROJECT_FILE_EXTENSION}`;
}

export async function sealProjectFile(
	content: string,
	passphrase: string
): Promise<string> {
	const compressed = gzipSync(content);
	const salt = randomBytes(PROJECT_FILE_ENCRYPTION.SALT_BYTES);
	const nonce = randomBytes(ENCRYPTION_NONCE_BYTES);
	const cipher = createCipheriv(
		ENCRYPTION_ALGORITHM,
		await deriveKey(passphrase, salt),
		nonce,
		{ authTagLength: ENCRYPTION_AUTH_TAG_BYTES }
	);
	cipher.setAAD(AUTHENTICATED_HEADER);
	const encrypted = Buffer.concat([cipher.update(compressed), cipher.final()]);
	return JSON.stringify({
		format: PROJECT_FILE.FORMAT,
		version: PROJECT_FILE.VERSION,
		salt: salt.toString(ENCRYPTION_ENCODING),
		nonce: nonce.toString(ENCRYPTION_ENCODING),
		authTag: cipher.getAuthTag().toString(ENCRYPTION_ENCODING),
		content: encrypted.toString(ENCRYPTION_ENCODING),
	} satisfies ProjectFile);
}

export async function openProjectFile(
	text: string,
	passphrase: string
): Promise<string> {
	const file = readProjectFile(text);
	const key = await deriveKey(passphrase, decoded(file.salt));
	try {
		const decipher = createDecipheriv(
			ENCRYPTION_ALGORITHM,
			key,
			decoded(file.nonce),
			{ authTagLength: ENCRYPTION_AUTH_TAG_BYTES }
		);
		decipher.setAAD(AUTHENTICATED_HEADER);
		decipher.setAuthTag(decoded(file.authTag));
		const compressed = Buffer.concat([
			decipher.update(decoded(file.content)),
			decipher.final(),
		]);
		return gunzipSync(compressed, {
			maxOutputLength: PROJECT_TRANSFER_LIMITS.CONTENT_BYTES,
		}).toString();
	} catch {
		throw PROJECT_TRANSFER_ERRORS.fileLocked();
	}
}

export function parseFileJson(text: string): unknown {
	try {
		return JSON.parse(text);
	} catch {
		throw PROJECT_TRANSFER_ERRORS.fileInvalid();
	}
}

function readProjectFile(text: string): ProjectFile {
	const value = parseFileJson(text);
	const header = projectFileHeaderSchema.safeParse(value);
	if (header.success && header.data.version > PROJECT_FILE.VERSION) {
		throw PROJECT_TRANSFER_ERRORS.fileTooNew();
	}
	const file = projectFileSchema.safeParse(value);
	if (!file.success) throw PROJECT_TRANSFER_ERRORS.fileInvalid();
	return file.data;
}

function decoded(value: string): Buffer {
	return Buffer.from(value, ENCRYPTION_ENCODING);
}

function deriveKey(passphrase: string, salt: Buffer): Promise<Buffer> {
	return new Promise((resolve, reject) => {
		scrypt(
			passphrase,
			salt,
			ENCRYPTION_KEY_BYTES,
			PROJECT_FILE_ENCRYPTION.SCRYPT,
			(error, key) => (error ? reject(error) : resolve(key))
		);
	});
}
