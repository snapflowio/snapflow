/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityClass } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';

export interface CronOwner {
	id: string;
	cronExpression: string;
	timezone: string;
	enabled: boolean;
	nextRunAt: Date | null;
}

export interface CronOccurrence {
	dueAt: Date;
	missed: boolean;
	afterCommit(work: () => Promise<unknown>): void;
}

export interface CronDispatchTarget {
	readonly entity: EntityClass<CronOwner>;
	readonly catchUpSeconds: number;
	start(
		manager: EntityManager,
		ownerId: string,
		occurrence: CronOccurrence
	): Promise<void>;
	recordFailure(
		manager: EntityManager,
		ownerId: string,
		reason: string
	): Promise<void>;
}
