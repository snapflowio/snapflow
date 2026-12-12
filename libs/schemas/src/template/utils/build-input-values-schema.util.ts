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

import * as z from 'zod';
import { TEMPLATE_INPUT_KIND } from '../enums/template-input-kind.enum.js';
import { TEMPLATE_INPUT_MUTABILITY } from '../enums/template-input-mutability.enum.js';
import type { TemplateInput } from '../schemas/template-input.schema.js';
import type { TemplateManifest } from '../schemas/template-manifest.schema.js';
import type {
	TemplateInputValue,
	TemplateInputValues,
} from '../schemas/template-requests.schema.js';
import {
	isTemplateInputRequired,
	templateTextPattern,
} from './template-input.util.js';

export const TEMPLATE_INPUT_VALUES_MODE = {
	DEPLOY: 'deploy',
	UPDATE: 'update',
} as const;

export type TemplateInputValuesOptions =
	| { readonly mode: typeof TEMPLATE_INPUT_VALUES_MODE.DEPLOY }
	| {
			readonly mode: typeof TEMPLATE_INPUT_VALUES_MODE.UPDATE;
			readonly current: TemplateInputValues;
	  };

const DEPLOY_OPTIONS: TemplateInputValuesOptions = {
	mode: TEMPLATE_INPUT_VALUES_MODE.DEPLOY,
};

type UserInput = Exclude<
	TemplateInput,
	{ kind: typeof TEMPLATE_INPUT_KIND.GENERATED }
>;

function isUserInput(input: TemplateInput): input is UserInput {
	return input.kind !== TEMPLATE_INPUT_KIND.GENERATED;
}

function textValueSchema(
	input: Extract<UserInput, { kind: typeof TEMPLATE_INPUT_KIND.TEXT }>
): z.ZodType<string> {
	const text = z.string().min(input.minLength).max(input.maxLength);
	return input.pattern === undefined
		? text
		: text.regex(templateTextPattern(input.pattern), {
				error: input.pattern.message,
			});
}

export function templateInputValueSchema(
	input: UserInput
): z.ZodType<TemplateInputValue> {
	switch (input.kind) {
		case TEMPLATE_INPUT_KIND.TEXT:
			return textValueSchema(input);
		case TEMPLATE_INPUT_KIND.NUMBER:
			return z.int().min(input.minimum).max(input.maximum);
		case TEMPLATE_INPUT_KIND.BOOLEAN:
			return input.locked ? z.literal(input.default) : z.boolean();
		case TEMPLATE_INPUT_KIND.ENUM:
			return z.literal(input.options.map((option) => option.value));
		case TEMPLATE_INPUT_KIND.SECRET:
			return z.string().min(input.minLength).max(input.maxLength);
	}
}

function updateValueSchema(
	input: UserInput,
	current: TemplateInputValues
): z.ZodType<TemplateInputValue | undefined> {
	if (input.mutability === TEMPLATE_INPUT_MUTABILITY.MUTABLE) {
		return templateInputValueSchema(input).optional();
	}
	const value = current[input.name];
	const message = `Input "${input.name}" cannot change after deployment`;
	return value === undefined
		? z.undefined({ error: message })
		: z.literal(value, { error: message }).optional();
}

export function buildInputValuesSchema(
	manifest: Pick<TemplateManifest, 'inputs'>,
	options: TemplateInputValuesOptions = DEPLOY_OPTIONS
) {
	const shape: Record<string, z.ZodType<TemplateInputValue | undefined>> = {};
	for (const input of manifest.inputs.filter(isUserInput)) {
		if (options.mode === TEMPLATE_INPUT_VALUES_MODE.UPDATE) {
			shape[input.name] = updateValueSchema(input, options.current);
		} else {
			const value = templateInputValueSchema(input);
			shape[input.name] = isTemplateInputRequired(input)
				? value
				: value.optional();
		}
	}
	return z.strictObject(shape);
}

export function templateInputDefaults(
	manifest: Pick<TemplateManifest, 'inputs'>
): TemplateInputValues {
	const defaults: TemplateInputValues = {};
	for (const input of manifest.inputs) {
		if (
			input.kind !== TEMPLATE_INPUT_KIND.SECRET &&
			input.kind !== TEMPLATE_INPUT_KIND.GENERATED &&
			input.default !== undefined
		) {
			defaults[input.name] = input.default;
		}
	}
	return defaults;
}
