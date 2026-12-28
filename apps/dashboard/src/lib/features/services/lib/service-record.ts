/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Service } from '@snapflow/api-client';
import type { CreateQueryResult } from '@tanstack/svelte-query';

export interface ServiceRecordDetail<TRecord extends Service = Service> {
	readonly noun: string;
	readonly query: Pick<
		CreateQueryResult<TRecord, unknown>,
		'data' | 'error' | 'isError' | 'isFetching' | 'refetch'
	>;
}
