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

import { randomBytes } from 'node:crypto';
import { TEMPLATE_NO_GPU } from '@snapflow/schemas/template/constants/template.constants';
import { TEMPLATE_GPU_MODE } from '@snapflow/schemas/template/enums/template-gpu-mode.enum';
import { TEMPLATE_INPUT_KIND } from '@snapflow/schemas/template/enums/template-input-kind.enum';
import type { TemplateInput } from '@snapflow/schemas/template/schemas/template-input.schema';
import type { TemplateManifest } from '@snapflow/schemas/template/schemas/template-manifest.schema';
import type {
	TemplateInputValue,
	TemplateInputValues,
	TemplateLicenceAcceptanceRequest,
} from '@snapflow/schemas/template/schemas/template-requests.schema';
import { buildInputValuesSchema } from '@snapflow/schemas/template/utils/build-input-values-schema.util';
import { isTemplateInputRequired } from '@snapflow/schemas/template/utils/template-input.util';
import * as z from 'zod';
import {
	CANARY_SECRET_LENGTH,
	CANARY_TEXT_PADDING,
	CANARY_TEXT_VALUE,
} from './canary.constants.js';

const HEX_CHARACTERS_PER_BYTE = 2;

type EnumInput = Extract<
	TemplateInput,
	{ kind: typeof TEMPLATE_INPUT_KIND.ENUM }
>;

export function requiresGpu(manifest: TemplateManifest): boolean {
	const { gpu } = manifest.resources;
	return gpu !== TEMPLATE_NO_GPU && gpu.mode === TEMPLATE_GPU_MODE.REQUIRED;
}

function randomSecret(minimum: number, maximum: number): string {
	const length = Math.min(Math.max(CANARY_SECRET_LENGTH, minimum), maximum);
	return randomBytes(Math.ceil(length / HEX_CHARACTERS_PER_BYTE))
		.toString('hex')
		.slice(0, length);
}

function enumValue(input: EnumInput, gpu: boolean): string | undefined {
	const usable = input.options.filter(
		(option) => gpu || option.requires?.gpuMemoryGiB === undefined
	);
	const chosen =
		usable.find((option) => option.value === input.default) ?? usable[0];
	return chosen?.value === input.default ? undefined : chosen?.value;
}

function canaryValue(
	input: TemplateInput,
	gpu: boolean
): TemplateInputValue | undefined {
	switch (input.kind) {
		case TEMPLATE_INPUT_KIND.ENUM:
			return enumValue(input, gpu);
		case TEMPLATE_INPUT_KIND.TEXT:
			return isTemplateInputRequired(input)
				? CANARY_TEXT_VALUE.padEnd(input.minLength, CANARY_TEXT_PADDING).slice(
						0,
						input.maxLength
					)
				: undefined;
		case TEMPLATE_INPUT_KIND.SECRET:
			return isTemplateInputRequired(input)
				? randomSecret(input.minLength, input.maxLength)
				: undefined;
		case TEMPLATE_INPUT_KIND.NUMBER:
		case TEMPLATE_INPUT_KIND.BOOLEAN:
		case TEMPLATE_INPUT_KIND.GENERATED:
			return undefined;
	}
}

export function canaryInputValues(
	manifest: TemplateManifest,
	gpu: boolean
): TemplateInputValues {
	const values: TemplateInputValues = {};
	for (const input of manifest.inputs) {
		const value = canaryValue(input, gpu);
		if (value !== undefined) values[input.name] = value;
	}
	const checked = buildInputValuesSchema(manifest).safeParse(values);
	if (!checked.success) {
		throw new Error(
			`The canary cannot fill the inputs of ${manifest.id}; give the required inputs defaults:\n${z.prettifyError(checked.error)}`
		);
	}
	return values;
}

export function canaryLicenceAcceptances(
	manifest: TemplateManifest
): TemplateLicenceAcceptanceRequest[] {
	return manifest.licences.flatMap((licence) =>
		licence.acceptance.required
			? [{ id: licence.id, revision: licence.acceptance.revision }]
			: []
	);
}
