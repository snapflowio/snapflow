/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ABUSE_INTAKE_LIMITS } from '@snapflow/schemas/abuse/constants/abuse-intake.constants';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { nullableTimestamp } from '../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../common/utils/time.util';
import type { AbuseAppeal } from '../entities/abuse-appeal.entity';
import { abuseAppealDecisionSchema } from '../enums/abuse-appeal-decision.enum';

const abuseAppealRecordFields = z.object({
	id: z.uuid(),
	caseId: z.uuid(),
	organizationId: z.uuid(),
	submittedBy: z.uuid().nullable(),
	text: z.string(),
	submittedAt: z.iso.datetime(),
	decision: abuseAppealDecisionSchema.nullable(),
	decidedBy: z.uuid().nullable(),
	decidedAt: nullableTimestamp,
	decisionReason: z.string().nullable(),
});

export const abuseAppealRecordSchema = contract(
	'AbuseAppealRecord',
	abuseAppealRecordFields
);

export type AbuseAppealRecordDto = z.input<typeof abuseAppealRecordSchema>;

export function toAbuseAppealRecordDto(
	appeal: AbuseAppeal
): AbuseAppealRecordDto {
	return {
		id: appeal.id,
		caseId: appeal.abuseCaseId,
		organizationId: appeal.organizationId,
		submittedBy: appeal.submittedBy,
		text: appeal.text,
		submittedAt: appeal.submittedAt.toISOString(),
		decision: appeal.decision,
		decidedBy: appeal.decidedBy,
		decidedAt: toIsoStringOrNull(appeal.decidedAt),
		decisionReason: appeal.decisionReason,
	};
}

export const abuseAppealOutcomeSchema = contract(
	'AbuseAppealOutcome',
	abuseAppealRecordFields.pick({
		submittedAt: true,
		decision: true,
		decidedAt: true,
		decisionReason: true,
	})
);

type AbuseAppealOutcomeDto = z.input<typeof abuseAppealOutcomeSchema>;

export function toAbuseAppealOutcomeDto(
	appeal: AbuseAppeal
): AbuseAppealOutcomeDto {
	const { submittedAt, decision, decidedAt, decisionReason } =
		toAbuseAppealRecordDto(appeal);
	return { submittedAt, decision, decidedAt, decisionReason };
}

export const decideAbuseAppealSchema = contract(
	'DecideAbuseAppeal',
	z.strictObject({
		decision: abuseAppealDecisionSchema,
		reason: z
			.string()
			.trim()
			.min(1)
			.max(ABUSE_INTAKE_LIMITS.maximumTextLength)
			.meta({ description: 'Shown to the organization on the case page' }),
	})
);

export type DecideAbuseAppealDto = z.output<typeof decideAbuseAppealSchema>;
