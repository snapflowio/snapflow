/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { EVIDENCE_QUARANTINED } from '../constants/billing.constants';

export const MachineRestrictionReason = {
	RELIABILITY_DEGRADED: 'reliability_degraded',
	USAGE_ATTESTATION_INSUFFICIENT: 'usage_attestation_insufficient',
	EVIDENCE_QUARANTINED,
} as const;

export type MachineRestrictionReason =
	(typeof MachineRestrictionReason)[keyof typeof MachineRestrictionReason];

export const machineRestrictionReasonSchema = contract(
	'MachineRestrictionReason',
	z.enum(MachineRestrictionReason)
);
