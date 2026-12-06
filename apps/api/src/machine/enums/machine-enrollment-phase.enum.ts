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

export enum MachineEnrollmentPhase {
	CONNECTING = 'connecting',
	CONNECTED = 'connected',
	BENCHMARKING = 'benchmarking',
	BENCHMARK_DEFERRED = 'benchmark_deferred',
	AWAITING_APPROVAL = 'awaiting_approval',
	READY_TO_LIST = 'ready_to_list',
	LISTED = 'listed',
	BENCHMARK_FAILED = 'benchmark_failed',
	BENCHMARK_EXPIRED = 'benchmark_expired',
	RESTRICTED = 'restricted',
	UNRESPONSIVE = 'unresponsive',
	FAILED = 'failed',
	DECOMMISSIONED = 'decommissioned',
}

export const machineEnrollmentPhaseSchema = contract(
	'MachineEnrollmentPhase',
	z.enum(MachineEnrollmentPhase)
);
