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
import { TEMPLATE_LIMITS } from '../constants/template.constants.js';
import { templateExposurePublishSchema } from '../enums/template-exposure-publish.enum.js';
import { templateExposurePolicySchema } from './template-exposure-policy.schema.js';
import {
	templateExposureNameSchema,
	templateIdentifierSchema,
	templateLabelSchema,
	templatePortSchema,
} from './template-fields.schema.js';

export const templateExposurePublishRuleSchema = contract(
	'TemplateExposurePublishRule',
	z.union([
		templateExposurePublishSchema,
		z.strictObject({ input: templateIdentifierSchema }),
	])
);

export const templatePortBlockSchema = contract(
	'TemplatePortBlock',
	z.strictObject({
		group: templateIdentifierSchema,
		offset: z
			.int()
			.min(0)
			.max(TEMPLATE_LIMITS.portBlockSize - 1),
	})
);

export const templateExposureSchema = contract(
	'TemplateExposure',
	z.strictObject({
		name: templateExposureNameSchema,
		label: templateLabelSchema,
		port: templatePortSchema,
		publish: templateExposurePublishRuleSchema,
		primary: z.boolean().optional(),
		reservePort: z.boolean().optional(),
		portBlock: templatePortBlockSchema.optional(),
		firstRunClaim: z.boolean().optional(),
		policy: templateExposurePolicySchema,
	})
);

export type TemplateExposure = z.output<typeof templateExposureSchema>;
export type TemplateExposurePublishRule = z.output<
	typeof templateExposurePublishRuleSchema
>;
