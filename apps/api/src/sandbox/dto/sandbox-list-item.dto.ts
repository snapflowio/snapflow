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
import { sandboxFields } from './sandbox.dto';

export const sandboxListItemSchema = contract(
	'SandboxListItem',
	sandboxFields.pick({
		id: true,
		organizationId: true,
		name: true,
		environmentId: true,
		environment: true,
		project: true,
		joinEnvironmentNetwork: true,
		environmentNetworkConnected: true,
		mode: true,
		location: true,
		machineId: true,
		machineRuntime: true,
		state: true,
		desiredState: true,
		pausedForPayment: true,
		pauseReason: true,
		snapshot: true,
		user: true,
		errorReason: true,
		termination: true,
		workloadReady: true,
		recoverable: true,
		cpu: true,
		cpuClass: true,
		gpu: true,
		gpuType: true,
		memory: true,
		disk: true,
		labels: true,
		usesSecrets: true,
		backupState: true,
		autoStopInterval: true,
		autoArchiveInterval: true,
		autoDeleteInterval: true,
		createdAt: true,
		updatedAt: true,
		lastActivityAt: true,
		daemonVersion: true,
	})
);

export type SandboxListItemDto = z.input<typeof sandboxListItemSchema>;

export const listSandboxesResponseSchema = contract(
	'ListSandboxesResponse',
	z.object({
		items: z.array(sandboxListItemSchema).meta({
			description: 'List of results for the current page',
		}),
		nextCursor: z.string().nullable().meta({
			description: 'Cursor for the next page of results',
		}),
	})
);

export type ListSandboxesResponseDto = z.input<
	typeof listSandboxesResponseSchema
>;
