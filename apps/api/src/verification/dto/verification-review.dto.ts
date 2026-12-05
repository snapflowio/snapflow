/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	queryArray,
	searchQuery,
} from '@snapflow/schemas/common/fields/query.field';
import { cursorPageQueryShape } from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { cursorPage } from '../../common/dto/cursor-page.dto';
import { requiredText } from '../../common/dto/fields/text.field';
import { nullableTimestamp } from '../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../common/utils/time.util';
import type { VerificationReview } from '../entities/verification-review.entity';
import { verificationReviewKindSchema } from '../enums/verification-review-kind.enum';
import { verificationReviewOutcomeSchema } from '../enums/verification-review-outcome.enum';
import { verificationReviewStateSchema } from '../enums/verification-review-state.enum';

const RESOLUTION_REASON_MAXIMUM_LENGTH = 1_000;

export const verificationReviewSchema = contract(
	'VerificationReview',
	z.object({
		id: z.uuid(),
		machineId: z.uuid(),
		kind: verificationReviewKindSchema,
		referenceId: z.uuid(),
		state: verificationReviewStateSchema,
		openedAt: z.iso.datetime(),
		resolvedAt: nullableTimestamp,
		resolvedBy: z.uuid().nullable(),
		resolutionReason: z.string().nullable(),
		forfeitedMicroUsd: z.string().nullable().meta({
			description:
				'What customers were charged on the machine since its last verified pass, recorded when the review forfeits; refunds are made by hand from the fee wallet',
		}),
	})
);

export type VerificationReviewDto = z.input<typeof verificationReviewSchema>;

export function toVerificationReviewDto(
	review: VerificationReview
): VerificationReviewDto {
	return {
		id: review.id,
		machineId: review.machineId,
		kind: review.kind,
		referenceId: review.referenceId,
		state: review.state,
		openedAt: review.openedAt.toISOString(),
		resolvedAt: toIsoStringOrNull(review.resolvedAt),
		resolvedBy: review.resolvedBy,
		resolutionReason: review.resolutionReason,
		forfeitedMicroUsd: review.forfeitedMicroUsd,
	};
}

export const verificationReviewPageSchema = cursorPage(
	'VerificationReviewPage',
	verificationReviewSchema
);

export type VerificationReviewPageDto = z.input<
	typeof verificationReviewPageSchema
>;

export const listVerificationReviewsQuerySchema = z.strictObject({
	...cursorPageQueryShape,
	state: verificationReviewStateSchema.optional(),
	query: searchQuery('Review, machine or reference ID fragment'),
	kinds: queryArray(verificationReviewKindSchema).meta({
		description: 'Findings to include',
	}),
});

export type ListVerificationReviewsQueryDto = z.output<
	typeof listVerificationReviewsQuerySchema
>;

export const resolveVerificationReviewSchema = contract(
	'ResolveVerificationReview',
	z.strictObject({
		outcome: verificationReviewOutcomeSchema,
		reason: requiredText(
			RESOLUTION_REASON_MAXIMUM_LENGTH,
			'Why the review is resolved this way; kept with the review and in the audit log'
		),
	})
);

export type ResolveVerificationReviewDto = z.output<
	typeof resolveVerificationReviewSchema
>;
