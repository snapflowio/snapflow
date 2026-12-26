/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { SanctionsCase } from '../entities/sanctions/sanctions-case.entity';

export class SanctionsCaseChangedEvent {
	constructor(
		readonly caseId: string,
		readonly organizationId: string | null,
		readonly side: SanctionsCase['side'],
		readonly strength: SanctionsCase['strength'],
		readonly status: SanctionsCase['status']
	) {}
}
