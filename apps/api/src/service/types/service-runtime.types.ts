/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type {
	ContainerMount,
	ContainerWorkload,
} from '../../machine/dto/contract/workload-pod.dto';

export interface ServiceLaunch {
	setup: string;
	program: readonly string[];
}

export interface ServiceRuntime {
	defaults?: Readonly<Record<string, string>>;
	env: Readonly<Record<string, string>>;
	launch?: ServiceLaunch;
	arguments?: readonly string[];
	postStart?: ContainerWorkload['postStart'];
	mounts?: readonly ContainerMount[];
}

export const EMPTY_SERVICE_RUNTIME: ServiceRuntime = { env: {} };
