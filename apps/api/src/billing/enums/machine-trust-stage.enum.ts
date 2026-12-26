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

export const MachineTrustStage = {
	PROBATIONARY: 'probationary',
	ESTABLISHED: 'established',
	RESTRICTED: 'restricted',
	RECOVERING: 'recovering',
} as const;

export type MachineTrustStage =
	(typeof MachineTrustStage)[keyof typeof MachineTrustStage];

export const machineTrustStageSchema = contract(
	'MachineTrustStage',
	z.enum(MachineTrustStage)
);
