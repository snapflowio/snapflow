/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { offsetDateTime } from '@snapflow/schemas/common/fields/date-time.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { MACHINE_UPDATE_TEXT_MAX_LENGTH } from '../constants/machine-update.constants';
import { machineUpdatePhaseSchema } from '../enums/machine-update-phase.enum';

const updateText = z.string().max(MACHINE_UPDATE_TEXT_MAX_LENGTH);

const machineReleaseSummarySchema = contract(
	'MachineReleaseSummary',
	z.strictObject({
		digest: updateText,
		channel: updateText,
		version: updateText,
		installedAt: offsetDateTime,
	})
);

export const machineUpdateStatusSchema = contract(
	'MachineUpdateStatus',
	z.strictObject({
		channel: updateText,
		phase: machineUpdatePhaseSchema,
		candidate: machineReleaseSummarySchema.optional(),
		active: machineReleaseSummarySchema.optional(),
		previous: machineReleaseSummarySchema.optional(),
		failedVersion: updateText.optional().meta({
			description:
				'Release that failed on the machine and was rolled back; the machine skips it until it is installed by hand or a newer release is published',
		}),
		lastFailure: updateText.optional(),
		updatedAt: offsetDateTime,
	})
);

export type MachineUpdateStatusDto = z.output<typeof machineUpdateStatusSchema>;
