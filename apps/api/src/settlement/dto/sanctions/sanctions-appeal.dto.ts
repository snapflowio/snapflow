/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SANCTIONS_APPEAL_TEXT_MAX_LENGTH } from '@snapflow/schemas/billing/constants/compliance-text.constants';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { requiredText } from '../../../common/dto/fields/text.field';
import { nullableTimestamp } from '../../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../../common/utils/time.util';
import type { SanctionsAppeal } from '../../entities/sanctions/sanctions-appeal.entity';
import { sanctionsAccountCheckStateSchema } from '../../enums/sanctions/sanctions-account-check-state.enum';
import { sanctionsAppealDecisionSchema } from '../../enums/sanctions/sanctions-appeal-decision.enum';

export const createSanctionsAppealSchema = contract(
	'CreateSanctionsAppeal',
	z.strictObject({
		text: requiredText(
			SANCTIONS_APPEAL_TEXT_MAX_LENGTH,
			'Why the account is not the listed person or company, for example a different date of birth, country or registration number'
		),
	})
);

export type CreateSanctionsAppealDto = z.output<
	typeof createSanctionsAppealSchema
>;

export const sanctionsAppealSchema = contract(
	'SanctionsAppeal',
	z.object({
		id: z.uuid(),
		text: z.string(),
		submittedAt: z.iso.datetime(),
		decision: sanctionsAppealDecisionSchema.nullable(),
		decidedAt: nullableTimestamp,
	})
);

export type SanctionsAppealDto = z.input<typeof sanctionsAppealSchema>;

export function toSanctionsAppealDto(
	appeal: SanctionsAppeal
): SanctionsAppealDto {
	return {
		id: appeal.id,
		text: appeal.text,
		submittedAt: appeal.submittedAt.toISOString(),
		decision: appeal.decision,
		decidedAt: toIsoStringOrNull(appeal.decidedAt),
	};
}

export const sanctionsAccountCheckSchema = contract(
	'SanctionsAccountCheck',
	z.object({
		state: sanctionsAccountCheckStateSchema.meta({
			description:
				'clear: no open check. review: Snapflow is checking the details and new payments wait. locked: service is stopped by law',
		}),
		reviewDueAt: nullableTimestamp.meta({
			description: 'When Snapflow plans to finish a pending review',
		}),
		appealAllowed: z.boolean().meta({
			description: 'Whether a new appeal can be sent now',
		}),
		openAppeal: sanctionsAppealSchema.nullable().meta({
			description: 'The latest appeal that has no answer yet',
		}),
	})
);

export type SanctionsAccountCheckDto = z.input<
	typeof sanctionsAccountCheckSchema
>;

export const adminSanctionsAppealSchema = contract(
	'AdminSanctionsAppeal',
	z.object({
		id: z.uuid(),
		text: z.string(),
		submittedAt: z.iso.datetime(),
		submittedByUserId: z.uuid().nullable(),
		decision: sanctionsAppealDecisionSchema.nullable(),
		decidedAt: nullableTimestamp,
		decidedByUserId: z.uuid().nullable(),
	})
);

export type AdminSanctionsAppealDto = z.input<
	typeof adminSanctionsAppealSchema
>;

export function toAdminSanctionsAppealDto(
	appeal: SanctionsAppeal
): AdminSanctionsAppealDto {
	return {
		...toSanctionsAppealDto(appeal),
		submittedByUserId: appeal.submittedByUserId,
		decidedByUserId: appeal.decidedByUserId,
	};
}
