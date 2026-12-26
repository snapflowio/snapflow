/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { ObjectQuery } from '@mikro-orm/core';
import { ADMIN_NOTE_MAX_LENGTH } from '@snapflow/schemas/billing/constants/admin-note.constants';
import { pageLimit } from '@snapflow/schemas/common/fields/query.field';
import { cursorPageQueryShape } from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { cursorPage } from '../../../common/dto/cursor-page.dto';
import { nullableTimestamp } from '../../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../../common/utils/time.util';
import {
	SETTLEMENT_ALERT_QUERY,
	SettlementAlertKind,
	SettlementAlertState,
} from '../../constants/settlement-alert.constants';
import type { SettlementAlert } from '../../entities/alerts/settlement-alert.entity';

export const settlementAlertKindSchema = contract(
	'SettlementAlertKind',
	z.enum(SettlementAlertKind)
);

export const settlementAlertStateSchema = contract(
	'SettlementAlertState',
	z.enum(SettlementAlertState).meta({
		description:
			'firing until staff acknowledge it or the check that raised it finds the condition gone; acknowledged and cleared alerts are closed, and the same condition found again opens a new alert',
	})
);

export const settlementAlertSchema = contract(
	'SettlementAlert',
	z.object({
		id: z.uuid(),
		kind: settlementAlertKindSchema,
		subject: z.string().meta({
			description:
				'What the alert is about within its kind, such as a refund, wallet or case id; empty when the kind has one alert for the platform',
		}),
		message: z.string(),
		state: settlementAlertStateSchema,
		raisedAt: z.iso.datetime(),
		lastRaisedAt: z.iso.datetime().meta({
			description: 'When the condition was last found while the alert was open',
		}),
		occurrences: z.int().positive(),
		acknowledgedAt: nullableTimestamp,
		acknowledgedByUserId: z.uuid().nullable(),
		acknowledgementNote: z.string().nullable(),
		clearedAt: nullableTimestamp.meta({
			description:
				'When the check that raised the alert found the condition gone',
		}),
	})
);

export type SettlementAlertDto = z.input<typeof settlementAlertSchema>;

function stateOf(alert: SettlementAlert): SettlementAlertState {
	if (alert.acknowledgedAt !== null) return SettlementAlertState.ACKNOWLEDGED;
	if (alert.clearedAt !== null) return SettlementAlertState.CLEARED;
	return SettlementAlertState.FIRING;
}

export function toSettlementAlertDto(
	alert: SettlementAlert
): SettlementAlertDto {
	return {
		id: alert.id,
		kind: alert.kind,
		subject: alert.subject,
		message: alert.message,
		state: stateOf(alert),
		raisedAt: alert.raisedAt.toISOString(),
		lastRaisedAt: alert.lastRaisedAt.toISOString(),
		occurrences: alert.occurrences,
		acknowledgedAt: toIsoStringOrNull(alert.acknowledgedAt),
		acknowledgedByUserId: alert.acknowledgedByUserId,
		acknowledgementNote: alert.acknowledgementNote,
		clearedAt: toIsoStringOrNull(alert.clearedAt),
	};
}

export function settlementAlertStateFilter(
	state: SettlementAlertState | undefined
): ObjectQuery<SettlementAlert> {
	switch (state) {
		case undefined:
			return {};
		case SettlementAlertState.FIRING:
			return { acknowledgedAt: null, clearedAt: null };
		case SettlementAlertState.ACKNOWLEDGED:
			return { acknowledgedAt: { $ne: null } };
		case SettlementAlertState.CLEARED:
			return { clearedAt: { $ne: null } };
	}
}

export const settlementAlertPageSchema = cursorPage(
	'SettlementAlertPage',
	settlementAlertSchema
);

export type SettlementAlertPageDto = z.input<typeof settlementAlertPageSchema>;

export const listSettlementAlertsQuerySchema = z.strictObject({
	...cursorPageQueryShape,
	state: settlementAlertStateSchema.optional(),
	kind: settlementAlertKindSchema.optional(),
	limit: pageLimit(SETTLEMENT_ALERT_QUERY),
});

export type ListSettlementAlertsQueryDto = z.output<
	typeof listSettlementAlertsQuerySchema
>;

export const acknowledgeSettlementAlertSchema = contract(
	'AcknowledgeSettlementAlert',
	z.strictObject({
		note: z.string().trim().max(ADMIN_NOTE_MAX_LENGTH).optional().meta({
			description: 'What was done about the alert, kept with it',
		}),
	})
);

export type AcknowledgeSettlementAlertDto = z.output<
	typeof acknowledgeSettlementAlertSchema
>;
