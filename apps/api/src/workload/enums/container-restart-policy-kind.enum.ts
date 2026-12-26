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

export const ContainerRestartPolicyKind = {
	NEVER: 'never',
	ON_FAILURE: 'on-failure',
	ALWAYS: 'always',
	UNLESS_STOPPED: 'unless-stopped',
} as const;

export type ContainerRestartPolicyKind =
	(typeof ContainerRestartPolicyKind)[keyof typeof ContainerRestartPolicyKind];

export const containerRestartPolicyKindSchema = contract(
	'ContainerRestartPolicyKind',
	z.enum(ContainerRestartPolicyKind).meta({
		description: 'When a container or workload restarts after it ends',
	})
);
