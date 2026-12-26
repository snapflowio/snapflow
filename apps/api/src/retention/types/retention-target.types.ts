/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Configuration } from '../../config/configuration.config';
import type {
	BatchedPruneTarget,
	BatchedUpdateTarget,
} from '../../infra/database/utils/batched-prune.util';

export type RetentionTarget = Pick<
	BatchedPruneTarget<object>,
	'entity' | 'where' | 'bindings' | 'transactionSetting'
> & { label: string };

export type RetentionScrubTarget = Pick<
	BatchedUpdateTarget<object>,
	'entity' | 'where' | 'bindings' | 'assignments' | 'transactionSetting'
> & { label: string };

export type RetentionCondition = Pick<RetentionTarget, 'bindings'> & {
	sql: string;
};

export type RetentionPeriods = Configuration['retention'];

export type SanctionsRetentionPeriods = Pick<
	Configuration['sanctions'],
	'appealRetentionDays' | 'recordRetentionDays'
>;
