/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	ChangeSetType,
	type EventSubscriber,
	type FlushEventArgs,
} from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { RealtimeOutboxEvent } from '../entities/realtime-outbox-event.entity';
import type { OutboxSource } from '../utils/realtime-outbox-source.util';
import { deploymentRealtimeSource } from './sources/deployment-realtime.source';
import { environmentRealtimeSource } from './sources/environment-realtime.source';
import { machineRealtimeSource } from './sources/machine-realtime.source';
import { projectRealtimeSource } from './sources/project-realtime.source';
import { serviceRealtimeSource } from './sources/service-realtime.source';
import { snapshotRealtimeSource } from './sources/snapshot-realtime.source';
import { volumeRealtimeSource } from './sources/volume-realtime.source';

const OUTBOX_SOURCES: readonly OutboxSource[] = [
	machineRealtimeSource,
	volumeRealtimeSource,
	snapshotRealtimeSource,
	projectRealtimeSource,
	environmentRealtimeSource,
	serviceRealtimeSource,
	deploymentRealtimeSource,
];

@Injectable()
export class RealtimeOutboxSubscriber implements EventSubscriber {
	constructor(entityManager: EntityManager) {
		entityManager.getEventManager().registerSubscriber(this);
	}

	onFlush({ uow }: FlushEventArgs): void {
		for (const changeSet of [...uow.getChangeSets()]) {
			for (const source of OUTBOX_SOURCES) {
				for (const event of source(changeSet)) {
					uow.computeChangeSet(
						new RealtimeOutboxEvent(event),
						ChangeSetType.CREATE
					);
				}
			}
		}
	}
}
