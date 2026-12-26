/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ADMIN_NOTE_MAX_LENGTH } from '@snapflow/schemas/billing/constants/admin-note.constants';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { requiredText } from '../../../common/dto/fields/text.field';
import { accountSuspensionReasonSchema } from '../../enums/escrow/account-suspension-reason.enum';
import { safeTransactionBatchSchema } from '../safe/safe-transaction-batch.dto';

export const suspendAccountSchema = contract(
	'SuspendAccount',
	z.strictObject({
		reason: accountSuspensionReasonSchema,
		note: requiredText(
			ADMIN_NOTE_MAX_LENGTH,
			'What the review found, kept in the audit log'
		),
	})
);

export type SuspendAccountDto = z.output<typeof suspendAccountSchema>;

export const liftedAccountSuspensionSchema = contract(
	'LiftedAccountSuspension',
	z.object({
		batch: safeTransactionBatchSchema.nullable().meta({
			description:
				'Compliance Safe batch calling liftSuspension; null when the escrow account is not suspended',
		}),
	})
);

export type LiftedAccountSuspension = z.output<
	typeof liftedAccountSuspensionSchema
>;
