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

export enum GpuConnection {
	SHARED = 'shared',
	DEDICATED = 'dedicated',
}

export const gpuConnectionSchema = contract(
	'GpuConnection',
	z.enum(GpuConnection).meta({
		description:
			"shared: GPU calls go through the host's own NVIDIA driver, and the host can use the card at the same time. dedicated: the microVM drives the card alone",
	})
);
