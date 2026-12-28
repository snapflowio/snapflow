/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { TAX_YEAR_LOCK_NAMESPACE } from '../../common/constants/advisory-lock.constants';
import { lockAdvisoryKey } from '../../infra/database/utils/advisory-lock.util';
import {
	DEFAULT_INFORMATION_RETURN,
	TAX_REPORTING_THRESHOLD_MICRO_USD,
} from '../constants/tax.constants';
import { markReportable, type TaxYearRows } from '../queries/tax-year.query';
import { enqueueRecipientCopyNotice } from './tax-notice.util';

export function lockTaxYear(
	manager: EntityManager,
	year: number
): Promise<void> {
	return lockAdvisoryKey(manager, String(year), TAX_YEAR_LOCK_NAMESPACE);
}

export async function settleReportable(
	manager: EntityManager,
	rows: TaxYearRows,
	now: Date
): Promise<void> {
	const copiesDue = await markReportable(
		manager,
		rows,
		TAX_REPORTING_THRESHOLD_MICRO_USD,
		DEFAULT_INFORMATION_RETURN
	);
	for (const organizationId of copiesDue) {
		await enqueueRecipientCopyNotice(manager, organizationId, rows.year, now);
	}
}
