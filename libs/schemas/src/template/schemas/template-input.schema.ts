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
import { uniqueItemsBy } from '../../common/refinements/unique-items.refinement.js';
import { contract } from '../../common/utils/contract.util.js';
import {
	TEMPLATE_LIMITS,
	TEMPLATE_OPTION_VALUE_PATTERN,
} from '../constants/template.constants.js';
import { templateGeneratedAlphabetSchema } from '../enums/template-generated-alphabet.enum.js';
import { TEMPLATE_INPUT_KIND } from '../enums/template-input-kind.enum.js';
import { templateInputMutabilitySchema } from '../enums/template-input-mutability.enum.js';
import {
	boundedPositiveInteger,
	templateHelpSchema,
	templateIdentifierSchema,
	templateLabelSchema,
} from './template-fields.schema.js';
import { templateResourceRequirementsSchema } from './template-resources.schema.js';

const inputFields = {
	name: templateIdentifierSchema,
	label: templateLabelSchema,
	description: templateHelpSchema.optional(),
	mutability: templateInputMutabilitySchema,
	advanced: z.boolean().optional(),
};

const textLength = z.int().min(0).max(TEMPLATE_LIMITS.textValueLength);

export const templateTextPatternSchema = contract(
	'TemplateTextPattern',
	z.strictObject({
		source: z.string().min(1).max(TEMPLATE_LIMITS.patternLength),
		message: templateHelpSchema,
	})
);

export const templateTextInputSchema = contract(
	'TemplateTextInput',
	z.strictObject({
		kind: z.literal(TEMPLATE_INPUT_KIND.TEXT),
		...inputFields,
		minLength: textLength,
		maxLength: boundedPositiveInteger(TEMPLATE_LIMITS.textValueLength),
		pattern: templateTextPatternSchema.optional(),
		default: z.string().max(TEMPLATE_LIMITS.textValueLength).optional(),
	})
);

export const templateNumberInputSchema = contract(
	'TemplateNumberInput',
	z.strictObject({
		kind: z.literal(TEMPLATE_INPUT_KIND.NUMBER),
		...inputFields,
		minimum: z.int(),
		maximum: z.int(),
		default: z.int(),
	})
);

export const templateBooleanInputSchema = contract(
	'TemplateBooleanInput',
	z.strictObject({
		kind: z.literal(TEMPLATE_INPUT_KIND.BOOLEAN),
		...inputFields,
		default: z.boolean(),
		locked: z.boolean().optional(),
	})
);

export const templateEnumOptionSchema = contract(
	'TemplateEnumOption',
	z.strictObject({
		value: z.string().regex(TEMPLATE_OPTION_VALUE_PATTERN),
		label: templateLabelSchema,
		description: templateHelpSchema.optional(),
		requires: templateResourceRequirementsSchema.optional(),
	})
);

export const templateEnumInputSchema = contract(
	'TemplateEnumInput',
	z.strictObject({
		kind: z.literal(TEMPLATE_INPUT_KIND.ENUM),
		...inputFields,
		options: z
			.array(templateEnumOptionSchema)
			.min(1)
			.max(TEMPLATE_LIMITS.enumOptions)
			.check(uniqueItemsBy((option: { value: string }) => option.value)),
		default: z.string().regex(TEMPLATE_OPTION_VALUE_PATTERN).optional(),
	})
);

export const templateSecretInputSchema = contract(
	'TemplateSecretInput',
	z.strictObject({
		kind: z.literal(TEMPLATE_INPUT_KIND.SECRET),
		...inputFields,
		minLength: z.int().min(0).max(TEMPLATE_LIMITS.secretValueLength),
		maxLength: boundedPositiveInteger(TEMPLATE_LIMITS.secretValueLength),
		required: z.boolean(),
		reveal: z.boolean(),
	})
);

export const templateGeneratedInputSchema = contract(
	'TemplateGeneratedInput',
	z.strictObject({
		kind: z.literal(TEMPLATE_INPUT_KIND.GENERATED),
		...inputFields,
		alphabet: templateGeneratedAlphabetSchema,
		length: z
			.int()
			.min(TEMPLATE_LIMITS.minimumGeneratedLength)
			.max(TEMPLATE_LIMITS.maximumGeneratedLength),
		reveal: z.boolean(),
	})
);

export const templateInputSchema = contract(
	'TemplateInput',
	z.discriminatedUnion('kind', [
		templateTextInputSchema,
		templateNumberInputSchema,
		templateBooleanInputSchema,
		templateEnumInputSchema,
		templateSecretInputSchema,
		templateGeneratedInputSchema,
	])
);

export type TemplateInput = z.output<typeof templateInputSchema>;
export type TemplateTextInput = z.output<typeof templateTextInputSchema>;
export type TemplateNumberInput = z.output<typeof templateNumberInputSchema>;
export type TemplateBooleanInput = z.output<typeof templateBooleanInputSchema>;
export type TemplateEnumInput = z.output<typeof templateEnumInputSchema>;
export type TemplateEnumOption = z.output<typeof templateEnumOptionSchema>;
export type TemplateSecretInput = z.output<typeof templateSecretInputSchema>;
export type TemplateGeneratedInput = z.output<
	typeof templateGeneratedInputSchema
>;
