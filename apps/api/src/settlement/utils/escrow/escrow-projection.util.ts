/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EscrowBucket } from '../../enums/escrow/escrow-bucket.enum';
import type {
	EscrowMovement,
	ProjectedSettlementEvent,
} from '../../types/escrow.types';
import { microUsd } from './escrow-amount.util';

type AmountFields<Entity> = {
	[Field in keyof Entity]: Entity[Field] extends string ? Field : never;
}[keyof Entity];

export function adjustAmount<Entity extends object>(
	entity: Entity,
	field: AmountFields<Entity>,
	delta: bigint
): void {
	const current = entity[field] as string;
	(entity[field] as string) = (microUsd(current) + delta).toString();
}

export function movement(
	from: EscrowBucket,
	to: EscrowBucket,
	amount: bigint
): EscrowMovement[] {
	return amount > 0n ? [{ from, to, amount: amount.toString() }] : [];
}

export function projected(
	parties: Partial<ProjectedSettlementEvent> = {}
): ProjectedSettlementEvent {
	return {
		customerAddress: null,
		hostAddress: null,
		channelId: null,
		movements: [],
		...parties,
	};
}
