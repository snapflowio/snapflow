/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ChangeSetType, type FlushEventArgs } from '@mikro-orm/core';
import type { RealtimeBroadcast } from '../types/realtime-broadcast.types';
import type { RealtimeOutboxPayload } from '../types/realtime-outbox.types';
import { realtimeBroadcast } from './realtime-broadcast.util';

type OutboxChangeSet = ReturnType<
	FlushEventArgs['uow']['getChangeSets']
>[number];

type EntityEvent<Entity> = (entity: Entity) => RealtimeOutboxPayload | null;

type FieldEvent<Entity> = (
	entity: Entity,
	previous: unknown
) => RealtimeOutboxPayload | null;

export interface OutboxRules<Entity> {
	created?: EntityEvent<Entity>;
	updated?: Partial<Record<keyof Entity & string, FieldEvent<Entity>>>;
	deleted?: EntityEvent<Entity>;
}

export type OutboxSource = (
	changeSet: OutboxChangeSet
) => RealtimeOutboxPayload[];

export function enumGuard<Values extends string>(
	values: Record<string, Values>
) {
	const members = new Set<unknown>(Object.values(values));
	return (value: unknown): value is Values => members.has(value);
}

export function organizationBroadcast(
	organizationId: string | null | undefined,
	broadcast: RealtimeBroadcast
): RealtimeOutboxPayload | null {
	return organizationId ? realtimeBroadcast(organizationId, broadcast) : null;
}

function toList(
	payload: RealtimeOutboxPayload | null | undefined
): RealtimeOutboxPayload[] {
	return payload ? [payload] : [];
}

function fieldEvents<Entity extends object>(
	entity: Entity,
	{ originalEntity, payload }: OutboxChangeSet,
	updated: OutboxRules<Entity>['updated'] = {}
): RealtimeOutboxPayload[] {
	if (!originalEntity) return [];
	return Object.entries<FieldEvent<Entity> | undefined>(updated).flatMap(
		([field, event]) => {
			if (!(field in payload) || !event) return [];
			return toList(event(entity, Reflect.get(originalEntity, field)));
		}
	);
}

export function outboxSource<Entity extends object>(
	entityClass: abstract new (...args: never[]) => Entity,
	rules: OutboxRules<Entity>
): OutboxSource {
	return (changeSet) => {
		const { entity, type } = changeSet;
		if (!(entity instanceof entityClass)) return [];
		switch (type) {
			case ChangeSetType.CREATE:
				return toList(rules.created?.(entity));
			case ChangeSetType.UPDATE:
				return fieldEvents(entity, changeSet, rules.updated);
			case ChangeSetType.DELETE:
				return toList(rules.deleted?.(entity));
			default:
				return [];
		}
	};
}
