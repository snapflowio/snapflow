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

import { TEMPLATE_VERSION_HASH_LENGTH } from '@snapflow/schemas/template/constants/template.constants';
import type { TemplateManifest } from '@snapflow/schemas/template/schemas/template-manifest.schema';
import { TEMPLATE_VERSION_KEY_HASH } from './templates.constants.js';

const HEX_RADIX = 16;
const HEX_BYTE_WIDTH = 2;

export interface TemplateBuildContextFile {
	readonly path: string;
	readonly content: Uint8Array;
}

type JsonValue =
	| string
	| number
	| boolean
	| null
	| readonly JsonValue[]
	| { readonly [key: string]: JsonValue };

function canonicalize(value: unknown): JsonValue {
	if (Array.isArray(value)) return value.map(canonicalize);
	if (value !== null && typeof value === 'object') {
		return Object.fromEntries(
			Object.entries(value)
				.filter(([, entry]) => entry !== undefined)
				.sort(([left], [right]) => (left < right ? -1 : Number(left > right)))
				.map(([key, entry]) => [key, canonicalize(entry)])
		);
	}
	return value as JsonValue;
}

export function canonicalTemplateJson(value: unknown): string {
	return JSON.stringify(canonicalize(value));
}

async function sha256Hex(data: Uint8Array): Promise<string> {
	const digest = await crypto.subtle.digest(
		TEMPLATE_VERSION_KEY_HASH.algorithm,
		new Uint8Array(data)
	);
	return Array.from(new Uint8Array(digest), (byte) =>
		byte.toString(HEX_RADIX).padStart(HEX_BYTE_WIDTH, '0')
	).join('');
}

export async function computeTemplateContentHash(
	manifest: TemplateManifest,
	buildContext: readonly TemplateBuildContextFile[]
): Promise<string> {
	const { fieldSeparator, recordSeparator } = TEMPLATE_VERSION_KEY_HASH;
	const encoder = new TextEncoder();
	const files = [...buildContext].sort((left, right) =>
		left.path < right.path ? -1 : Number(left.path > right.path)
	);
	const records = [canonicalTemplateJson(manifest)];
	for (const file of files) {
		records.push(
			`${file.path}${fieldSeparator}${await sha256Hex(file.content)}`
		);
	}
	return sha256Hex(encoder.encode(records.join(recordSeparator)));
}

export async function computeTemplateVersionKey(
	manifest: TemplateManifest,
	buildContext: readonly TemplateBuildContextFile[]
): Promise<string> {
	const hash = await computeTemplateContentHash(manifest, buildContext);
	return `${manifest.version.app}-${hash.slice(0, TEMPLATE_VERSION_HASH_LENGTH)}`;
}
