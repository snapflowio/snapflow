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
import {
	httpProtocolUrl,
	safeDisplayString,
} from '../../common/fields/string.field.js';
import {
	uniqueItems,
	uniqueItemsBy,
} from '../../common/refinements/unique-items.refinement.js';
import { contract } from '../../common/utils/contract.util.js';
import {
	TEMPLATE_LIMITS,
	TEMPLATE_TAG_PATTERN,
} from '../constants/template.constants.js';
import { templateAvailabilitySchema } from '../enums/template-availability.enum.js';
import { templateCategorySchema } from '../enums/template-category.enum.js';
import { templateLabelSchema } from './template-fields.schema.js';

export const templateLinkSchema = contract(
	'TemplateLink',
	z.strictObject({ label: templateLabelSchema, url: httpProtocolUrl })
);

export const templatePresentationSchema = contract(
	'TemplatePresentation',
	z.strictObject({
		name: safeDisplayString.min(1).max(TEMPLATE_LIMITS.nameLength),
		tagline: safeDisplayString.min(1).max(TEMPLATE_LIMITS.taglineLength),
		description: safeDisplayString
			.min(1)
			.max(TEMPLATE_LIMITS.descriptionLength),
		category: templateCategorySchema,
		tags: z
			.array(z.string().regex(TEMPLATE_TAG_PATTERN))
			.max(TEMPLATE_LIMITS.tags)
			.check(uniqueItems),
		links: z
			.array(templateLinkSchema)
			.max(TEMPLATE_LIMITS.links)
			.check(uniqueItemsBy((link: { url: string }) => link.url)),
		availability: templateAvailabilitySchema,
		instructions: z
			.array(safeDisplayString.min(1).max(TEMPLATE_LIMITS.instructionLength))
			.max(TEMPLATE_LIMITS.instructions),
		legalNotice: safeDisplayString
			.min(1)
			.max(TEMPLATE_LIMITS.legalNoticeLength)
			.optional(),
		monochromeIcon: z.boolean().optional(),
	})
);

export type TemplatePresentation = z.output<typeof templatePresentationSchema>;
