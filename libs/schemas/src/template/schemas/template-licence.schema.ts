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
import { contract } from '../../common/utils/contract.util.js';
import {
	TEMPLATE_LIMITS,
	TEMPLATE_REVISION_PATTERN,
	TEMPLATE_SPDX_PATTERN,
} from '../constants/template.constants.js';
import { templateLicenceSubjectSchema } from '../enums/template-licence-subject.enum.js';
import {
	templateIdentifierSchema,
	templateLabelSchema,
} from './template-fields.schema.js';

export const templateLicenceRevisionSchema = z
	.string()
	.regex(TEMPLATE_REVISION_PATTERN);

export const templateLicenceAcceptanceSchema = contract(
	'TemplateLicenceAcceptance',
	z.discriminatedUnion('required', [
		z.strictObject({ required: z.literal(false) }),
		z.strictObject({
			required: z.literal(true),
			statement: safeDisplayString
				.min(1)
				.max(TEMPLATE_LIMITS.licenceStatementLength),
			revision: templateLicenceRevisionSchema,
		}),
	])
);

export const templateLicenceSchema = contract(
	'TemplateLicence',
	z.strictObject({
		id: templateIdentifierSchema,
		subject: templateLicenceSubjectSchema,
		name: templateLabelSchema,
		spdx: z
			.string()
			.max(TEMPLATE_LIMITS.spdxLength)
			.regex(TEMPLATE_SPDX_PATTERN)
			.optional(),
		url: httpProtocolUrl,
		acceptance: templateLicenceAcceptanceSchema,
	})
);

export type TemplateLicence = z.output<typeof templateLicenceSchema>;
