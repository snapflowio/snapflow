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

export const MACHINE_EDGE_BINDING_DESIRED_STATE = {
	ACTIVE: 'active',
	DRAINING: 'draining',
	RELEASED: 'released',
} as const;
export type MachineEdgeBindingDesiredState =
	(typeof MACHINE_EDGE_BINDING_DESIRED_STATE)[keyof typeof MACHINE_EDGE_BINDING_DESIRED_STATE];

export const machineEdgeBindingDesiredStateSchema = contract(
	'MachineEdgeBindingDesiredState',
	z.enum(MACHINE_EDGE_BINDING_DESIRED_STATE)
);
