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

export enum GpuCardState {
	FREE = 'free',
	RENTED = 'rented',
	CLEANING = 'cleaning',
	QUARANTINED = 'quarantined',
	UNAVAILABLE = 'unavailable',
}

export const gpuCardStateSchema = contract(
	'GpuCardState',
	z.enum(GpuCardState).meta({
		description:
			'free: ready to rent. rented: a workload uses it. cleaning: being reset and wiped between customers. quarantined: failed a check and stays out until it passes. unavailable: the machine cannot rent it yet; the reason says why',
	})
);
