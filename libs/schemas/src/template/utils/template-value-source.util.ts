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

import type { TemplateOutputKind } from '../enums/template-output-kind.enum.js';
import { TEMPLATE_VALUE_SOURCE_KIND } from '../enums/template-value-source-kind.enum.js';
import type { TemplateManifestFields } from '../schemas/template-manifest-fields.schema.js';
import type {
	TemplateScalarValueSource,
	TemplateValueSource,
} from '../schemas/template-value-source.schema.js';
import type { TemplateIssuePath } from './template-issue.util.js';

export const TEMPLATE_VALUE_SOURCE_LOCATION = {
	ENV: 'env',
	COMMAND: 'command',
	OUTPUT: 'output',
} as const;

export type TemplateValueSourceLocation =
	(typeof TEMPLATE_VALUE_SOURCE_LOCATION)[keyof typeof TEMPLATE_VALUE_SOURCE_LOCATION];

export interface TemplateValueSourceUse {
	readonly source: TemplateScalarValueSource;
	readonly path: TemplateIssuePath;
	readonly location: TemplateValueSourceLocation;
	readonly whole: boolean;
	readonly outputKind?: TemplateOutputKind;
}

export function templateScalarParts(
	source: TemplateValueSource
): readonly TemplateScalarValueSource[] {
	return source.kind === TEMPLATE_VALUE_SOURCE_KIND.CONCAT
		? source.parts
		: [source];
}

function usesOf(
	source: TemplateValueSource,
	path: TemplateIssuePath,
	location: TemplateValueSourceLocation,
	wholeAllowed: boolean
): TemplateValueSourceUse[] {
	if (source.kind !== TEMPLATE_VALUE_SOURCE_KIND.CONCAT) {
		return [{ source, path, location, whole: wholeAllowed }];
	}
	return source.parts.map((part, index) => ({
		source: part,
		path: [...path, 'parts', index],
		location,
		whole: false,
	}));
}

export function listTemplateValueSourceUses(
	manifest: Pick<TemplateManifestFields, 'runtime' | 'outputs'>
): TemplateValueSourceUse[] {
	const env = Object.entries(manifest.runtime.env).flatMap(([name, source]) =>
		usesOf(
			source,
			['runtime', 'env', name],
			TEMPLATE_VALUE_SOURCE_LOCATION.ENV,
			true
		)
	);
	const command = (manifest.runtime.command ?? []).flatMap((source, index) =>
		usesOf(
			source,
			['runtime', 'command', index],
			TEMPLATE_VALUE_SOURCE_LOCATION.COMMAND,
			false
		)
	);
	const outputs = manifest.outputs.flatMap((output, index) =>
		usesOf(
			output.value,
			['outputs', index, 'value'],
			TEMPLATE_VALUE_SOURCE_LOCATION.OUTPUT,
			true
		).map((use) => ({ ...use, outputKind: output.kind }))
	);
	return [...env, ...command, ...outputs];
}
