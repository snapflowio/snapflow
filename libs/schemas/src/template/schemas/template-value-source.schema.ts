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
import { contract } from '../../common/utils/contract.util.js';
import {
	TEMPLATE_LIMITS,
	TEMPLATE_MEMORY_FRACTION,
} from '../constants/template.constants.js';
import { templateExposureFieldSchema } from '../enums/template-exposure-field.enum.js';
import { templateMemoryUnitSchema } from '../enums/template-memory-unit.enum.js';
import { templatePlatformValueSchema } from '../enums/template-platform-value.enum.js';
import { TEMPLATE_VALUE_SOURCE_KIND } from '../enums/template-value-source-kind.enum.js';
import {
	templateExposureNameSchema,
	templateIdentifierSchema,
} from './template-fields.schema.js';

const literalValue = z.string().max(TEMPLATE_LIMITS.literalLength);
const switchValue = z.string().max(TEMPLATE_LIMITS.switchValueLength);

export const templateLiteralValueSchema = contract(
	'TemplateLiteralValue',
	z.strictObject({
		kind: z.literal(TEMPLATE_VALUE_SOURCE_KIND.LITERAL),
		value: literalValue,
	})
);

export const templateInputReferenceSchema = contract(
	'TemplateInputReference',
	z.strictObject({
		kind: z.literal(TEMPLATE_VALUE_SOURCE_KIND.INPUT),
		input: templateIdentifierSchema,
	})
);

export const templatePlatformValueSourceSchema = contract(
	'TemplatePlatformValueSource',
	z.strictObject({
		kind: z.literal(TEMPLATE_VALUE_SOURCE_KIND.PLATFORM),
		value: templatePlatformValueSchema,
	})
);

export const templateExposureValueSchema = contract(
	'TemplateExposureValue',
	z.strictObject({
		kind: z.literal(TEMPLATE_VALUE_SOURCE_KIND.EXPOSURE),
		exposure: templateExposureNameSchema,
		field: templateExposureFieldSchema,
	})
);

export const templateLicenceValueSchema = contract(
	'TemplateLicenceValue',
	z.strictObject({
		kind: z.literal(TEMPLATE_VALUE_SOURCE_KIND.LICENCE),
		licence: templateIdentifierSchema,
		value: literalValue,
	})
);

export const templateMemoryValueSchema = contract(
	'TemplateMemoryValue',
	z.strictObject({
		kind: z.literal(TEMPLATE_VALUE_SOURCE_KIND.MEMORY),
		fraction: z
			.number()
			.gt(TEMPLATE_MEMORY_FRACTION.minimumExclusive)
			.max(TEMPLATE_MEMORY_FRACTION.maximum),
		unit: templateMemoryUnitSchema,
		suffix: z.string().max(TEMPLATE_LIMITS.memorySuffixLength),
	})
);

export const templateSwitchValueSchema = contract(
	'TemplateSwitchValue',
	z.strictObject({
		kind: z.literal(TEMPLATE_VALUE_SOURCE_KIND.SWITCH),
		input: templateIdentifierSchema,
		whenTrue: switchValue,
		whenFalse: switchValue,
	})
);

const scalarValueSources = [
	templateLiteralValueSchema,
	templateInputReferenceSchema,
	templatePlatformValueSourceSchema,
	templateExposureValueSchema,
	templateLicenceValueSchema,
	templateMemoryValueSchema,
	templateSwitchValueSchema,
] as const;

export const templateScalarValueSourceSchema = contract(
	'TemplateScalarValueSource',
	z.discriminatedUnion('kind', scalarValueSources)
);

export const templateConcatValueSchema = contract(
	'TemplateConcatValue',
	z.strictObject({
		kind: z.literal(TEMPLATE_VALUE_SOURCE_KIND.CONCAT),
		parts: z
			.array(templateScalarValueSourceSchema)
			.min(1)
			.max(TEMPLATE_LIMITS.concatParts),
	})
);

export const templateValueSourceSchema = contract(
	'TemplateValueSource',
	z.discriminatedUnion('kind', [
		...scalarValueSources,
		templateConcatValueSchema,
	])
);

export type TemplateScalarValueSource = z.output<
	typeof templateScalarValueSourceSchema
>;
export type TemplateValueSource = z.output<typeof templateValueSourceSchema>;
