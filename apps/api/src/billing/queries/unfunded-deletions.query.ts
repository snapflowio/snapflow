/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { keepsRentedDisks } from '../../volume/queries/unfunded-volume.query';
import {
	disksReleaseAt,
	type FundingStop,
	storedDataDeleteAt,
} from '../utils/funding/funding-stop.util';
import { storedDataOverAllowance } from './stored-data-over-allowance.query';

export interface UnfundedDeletions {
	disksReleaseAt?: string;
	storedDataDeleteAt?: string;
}

export async function unfundedDeletions(
	manager: EntityManager,
	organizationId: string,
	stop: FundingStop
): Promise<UnfundedDeletions> {
	const disksKept = await keepsRentedDisks(manager, organizationId);
	const expiring = await storedDataOverAllowance(manager, organizationId);
	return {
		...(disksKept && {
			disksReleaseAt: disksReleaseAt(stop).toISOString(),
		}),
		...(expiring.length > 0 && {
			storedDataDeleteAt: storedDataDeleteAt(stop).toISOString(),
		}),
	};
}
