/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { ContractTerminationKind } from '../enums/contract-termination-kind.enum';

export class ContractTerminationAcknowledgeEvent {
	constructor(
		public readonly userId: string,
		public readonly requestedKind: ContractTerminationKind,
		public readonly kind: ContractTerminationKind,
		public readonly requestedAt: number,
		public readonly confirmedAt: string,
		public readonly exportUntil: string
	) {}
}
