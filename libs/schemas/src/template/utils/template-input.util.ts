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

import { TEMPLATE_INPUT_KIND } from '../enums/template-input-kind.enum.js';
import type {
	TemplateGeneratedInput,
	TemplateInput,
	TemplateSecretInput,
	TemplateTextInput,
} from '../schemas/template-input.schema.js';

const TEXT_PATTERN_FLAGS = 'u';

export type TemplateConfidentialInput =
	| TemplateSecretInput
	| TemplateGeneratedInput;

export function isTemplateConfidentialInput(
	input: TemplateInput
): input is TemplateConfidentialInput {
	return (
		input.kind === TEMPLATE_INPUT_KIND.SECRET ||
		input.kind === TEMPLATE_INPUT_KIND.GENERATED
	);
}

export function templateInputsByName(
	inputs: readonly TemplateInput[]
): ReadonlyMap<string, TemplateInput> {
	return new Map(inputs.map((input) => [input.name, input]));
}

export function templateTextPattern(
	pattern: NonNullable<TemplateTextInput['pattern']>
): RegExp {
	return new RegExp(`^(?:${pattern.source})$`, TEXT_PATTERN_FLAGS);
}

export function isTemplateInputRequired(input: TemplateInput): boolean {
	switch (input.kind) {
		case TEMPLATE_INPUT_KIND.TEXT:
		case TEMPLATE_INPUT_KIND.ENUM:
			return input.default === undefined;
		case TEMPLATE_INPUT_KIND.SECRET:
			return input.required;
		case TEMPLATE_INPUT_KIND.NUMBER:
		case TEMPLATE_INPUT_KIND.BOOLEAN:
		case TEMPLATE_INPUT_KIND.GENERATED:
			return false;
	}
}
