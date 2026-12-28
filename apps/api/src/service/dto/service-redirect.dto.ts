/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { maximumBytes } from '@snapflow/schemas/common/refinements/maximum-bytes.refinement';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import {
	REDIRECT_PRESETS,
	SERVICE_REDIRECT_DEFAULTS,
	SERVICE_REDIRECT_LIMITS,
	SERVICE_REDIRECT_MESSAGES,
} from '@snapflow/schemas/service/constants/service-redirect.constants';
import { RedirectPreset } from '@snapflow/schemas/service/enums/redirect-preset.enum';
import * as z from 'zod';
import { TIMESTAMP_EXAMPLE } from '../../common/dto/fields/timestamp.field';
import { redirectProgramSize } from '../../networking/utils/edge/redirect-pattern.util';
import { SERVICE_REDIRECT_MAXIMUM_PROGRAM_SIZE } from '../constants/service.constants';
import type { ServiceRedirect } from '../entities/service-redirect.entity';

const timestamp = z.iso.datetime().meta({ example: TIMESTAMP_EXAMPLE });

const REDIRECT_TOO_COMPLEX =
	'This regular expression is too complex, use fewer repetitions';

const regex = z
	.string()
	.min(1)
	.max(SERVICE_REDIRECT_LIMITS.MAXIMUM_REGEX_LENGTH, { abort: true })
	.check(maximumBytes(SERVICE_REDIRECT_LIMITS.MAXIMUM_REGEX_LENGTH))
	.superRefine((pattern, context) => {
		const size = redirectProgramSize(pattern);
		if (size === null) {
			context.addIssue(SERVICE_REDIRECT_MESSAGES.REGEX_INVALID);
		} else if (size > SERVICE_REDIRECT_MAXIMUM_PROGRAM_SIZE) {
			context.addIssue(REDIRECT_TOO_COMPLEX);
		}
	})
	.meta({
		description:
			'Regular expression (RE2) matched against the full request URL, scheme://host/path?query',
		example: '^https?://(?:www.)?(.+)',
	});

const replacement = z
	.string()
	.min(1)
	.max(SERVICE_REDIRECT_LIMITS.MAXIMUM_REPLACEMENT_LENGTH)
	.check(maximumBytes(SERVICE_REDIRECT_LIMITS.MAXIMUM_REPLACEMENT_LENGTH))
	.meta({
		description: 'Target URL; $1, $2 and so on insert the regex groups',
		example: REDIRECT_PRESETS[RedirectPreset.TO_WWW].replacement,
	});

const permanent = z.boolean().meta({
	description:
		'Answer with 301 (308 for non-GET requests) instead of 302 (307 for non-GET requests)',
});

export const serviceRedirectSchema = contract(
	'ServiceRedirect',
	z.object({
		id: z.string(),
		serviceId: z.string(),
		regex: z.string(),
		replacement: z.string(),
		permanent: z.boolean(),
		createdAt: timestamp,
		updatedAt: timestamp,
	})
);

export type ServiceRedirectDto = z.input<typeof serviceRedirectSchema>;

export function toServiceRedirectDto(
	redirect: ServiceRedirect
): ServiceRedirectDto {
	return {
		id: redirect.id,
		serviceId: redirect.serviceId,
		regex: redirect.regex,
		replacement: redirect.replacement,
		permanent: redirect.permanent,
		createdAt: redirect.createdAt.toISOString(),
		updatedAt: redirect.updatedAt.toISOString(),
	};
}

export const createServiceRedirectSchema = contract(
	'CreateServiceRedirect',
	z.strictObject({
		regex,
		replacement,
		permanent: permanent
			.default(SERVICE_REDIRECT_DEFAULTS.PERMANENT)
			.meta({ default: SERVICE_REDIRECT_DEFAULTS.PERMANENT }),
	})
);

export type CreateServiceRedirectDto = z.output<
	typeof createServiceRedirectSchema
>;

export const updateServiceRedirectSchema = contract(
	'UpdateServiceRedirect',
	z.strictObject({
		regex: regex.optional(),
		replacement: replacement.optional(),
		permanent: permanent.optional(),
	})
);

export type UpdateServiceRedirectDto = z.output<
	typeof updateServiceRedirectSchema
>;
