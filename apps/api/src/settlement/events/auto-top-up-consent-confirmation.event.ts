/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { AutoTopUpDto } from '../dto/auto-top-up/auto-top-up.dto';

export class AutoTopUpConsentConfirmationEvent {
	constructor(
		public readonly acceptanceId: string,
		public readonly organizationId: string,
		public readonly recipient: string,
		public readonly agreed: Pick<
			AutoTopUpDto,
			'payerAddress' | 'terms' | 'topsUpBelow'
		>
	) {}
}
