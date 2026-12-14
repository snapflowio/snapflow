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

export enum BenchmarkState {
	PENDING = 'pending',
	PASSED = 'passed',
	DEFERRED = 'deferred',
	FAILED = 'failed',
}

export const benchmarkStateSchema = contract(
	'BenchmarkState',
	z.enum(BenchmarkState).meta({
		description:
			'pending while it runs; passed; deferred after a transient problem and retried automatically; failed after a problem the host must fix',
	})
);
