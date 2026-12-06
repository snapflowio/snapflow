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

export const MACHINE_RELIABILITY_SOURCE = {
	MACHINE: 'machine',
	PLATFORM: 'platform',
} as const;

export type MachineReliabilitySource =
	(typeof MACHINE_RELIABILITY_SOURCE)[keyof typeof MACHINE_RELIABILITY_SOURCE];

export const machineReliabilitySourceSchema = contract(
	'MachineReliabilitySource',
	z.enum(MACHINE_RELIABILITY_SOURCE)
);
