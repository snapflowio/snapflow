/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { FormulaColumns } from '@mikro-orm/core';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { MACHINE_TIER_ORDER } from '../../marketplace/constants/marketplace.constants';
import type { Machine } from '../entities/machine.entity';

export function machineTierRankSql(columns: FormulaColumns<Machine>): string {
	return `array_position(ARRAY[${sqlValueList(MACHINE_TIER_ORDER)}]::varchar[], ${columns.tier})`;
}
