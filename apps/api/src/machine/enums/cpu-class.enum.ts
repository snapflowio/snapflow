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

export enum CpuClass {
	SHARED = 'shared',
	DEDICATED = 'dedicated',
}

export const cpuClassSchema = contract(
	'CpuClass',
	z.enum(CpuClass).meta({
		description:
			'shared: vCPUs that are guaranteed a share of a core and use more while the machine has room, at a lower price. dedicated: vCPUs on cores nothing else runs on',
	})
);
