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
import { REALTIME_TOPIC } from '@snapflow/schemas/notification/constants/realtime.constants';
import { toMachineDto } from '../../machine/dto/machine.dto';
import { Machine } from '../../machine/entities/machine.entity';
import { MachineState } from '../../machine/enums/machine-state.enum';
import { toVolumeDto } from '../../volume/dto/volume.dto';
import { Volume } from '../../volume/entities/volume.entity';
import { VolumeState } from '../../volume/enums/volume-state.enum';
import { RealtimeOutboxEvent } from '../entities/realtime-outbox-event.entity';
import type { RealtimeOutboxPayload } from '../types/realtime-outbox.types';

type OutboxChangeSet = ReturnType<
	FlushEventArgs['uow']['getChangeSets']
>[number];

type FieldEvent<Entity> = (
	entity: Entity,
	previous: unknown
) => RealtimeOutboxPayload | null;

interface OutboxRules<Entity> {
	created: (entity: Entity) => RealtimeOutboxPayload;
	updated: Partial<Record<keyof Entity & string, FieldEvent<Entity>>>;
}

type OutboxSource = (changeSet: OutboxChangeSet) => RealtimeOutboxPayload[];

function enumGuard<Values extends string>(values: Record<string, Values>) {
	const members = new Set<unknown>(Object.values(values));
	return (value: unknown): value is Values => members.has(value);
}

const isMachineState = enumGuard(MachineState);
const isVolumeState = enumGuard(VolumeState);

function outboxSource<Entity extends object>(
	entityClass: abstract new (...args: never[]) => Entity,
	rules: OutboxRules<Entity>
): OutboxSource {
	return ({ entity, originalEntity, payload, type }) => {
		if (!(entity instanceof entityClass)) return [];
		if (type === ChangeSetType.CREATE) return [rules.created(entity)];
		if (type !== ChangeSetType.UPDATE || !originalEntity) return [];
		return Object.entries<FieldEvent<Entity> | undefined>(
			rules.updated
		).flatMap(([field, event]) => {
			if (!(field in payload) || !event) return [];
			return event(entity, Reflect.get(originalEntity, field)) ?? [];
		});
	};
}

const OUTBOX_SOURCES: readonly OutboxSource[] = [
	outboxSource(Machine, {
		created: (machine) => ({
			topic: REALTIME_TOPIC.MACHINE_CREATED,
			machine: toMachineDto(machine),
		}),
		updated: {
			state: (machine, previous) =>
				isMachineState(previous)
					? {
							topic: REALTIME_TOPIC.MACHINE_STATE_UPDATED,
							machine: toMachineDto(machine),
							oldState: previous,
							newState: machine.state,
						}
					: null,
			unschedulable: (machine, previous) =>
				typeof previous === 'boolean'
					? {
							topic: REALTIME_TOPIC.MACHINE_UNSCHEDULABLE_UPDATED,
							machine: toMachineDto(machine),
							oldUnschedulable: previous,
							newUnschedulable: machine.unschedulable,
						}
					: null,
		},
	}),
	outboxSource(Volume, {
		created: (volume) => ({
			topic: REALTIME_TOPIC.VOLUME_CREATED,
			volume: toVolumeDto(volume),
		}),
		updated: {
			state: (volume, previous) =>
				isVolumeState(previous)
					? {
							topic: REALTIME_TOPIC.VOLUME_STATE_UPDATED,
							volume: toVolumeDto(volume),
							oldState: previous,
							newState: volume.state,
						}
					: null,
			lastUsedAt: (volume) => ({
				topic: REALTIME_TOPIC.VOLUME_LAST_USED_AT_UPDATED,
				volume: toVolumeDto(volume),
			}),
		},
	}),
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
