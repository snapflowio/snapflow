/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Readable } from 'node:stream';
import type {
	Cursor,
	EntityClass,
	FilterQuery,
	QueryOrderMap,
} from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import { DATA_EXPORT } from '../constants/data-export.constants';

export function pickFields<
	Entity extends object,
	Field extends keyof Entity & string,
>(row: Entity, fields: readonly Field[]): Pick<Entity, Field> {
	return Object.fromEntries(fields.map((field) => [field, row[field]])) as Pick<
		Entity,
		Field
	>;
}

export async function exportRow<
	Entity extends object,
	Field extends keyof Entity & string,
>(
	manager: EntityManager,
	entity: EntityClass<Entity>,
	where: NoInfer<FilterQuery<Entity>>,
	fields: readonly Field[]
): Promise<Pick<Entity, Field> | null> {
	const row = await manager.findOne(entity, where, {
		fields: [...fields] as never,
		disableIdentityMap: true,
	});
	return row ? pickFields(row, fields) : null;
}

async function* allRows<
	Entity extends object,
	Field extends keyof Entity & string,
>(
	manager: EntityManager,
	entity: EntityClass<Entity>,
	where: NoInfer<FilterQuery<Entity>>,
	fields: readonly Field[]
): AsyncGenerator<Pick<Entity, Field>> {
	const rows = await manager.find(entity, where, {
		fields: [...fields] as never,
		disableIdentityMap: true,
	});
	for (const row of rows) yield pickFields(row, fields);
}

async function* pagedRows<
	Entity extends object,
	Field extends keyof Entity & string,
	Exported,
>(
	manager: EntityManager,
	entity: EntityClass<Entity>,
	where: FilterQuery<NoInfer<Entity>>,
	fields: readonly Field[],
	orderBy: NoInfer<QueryOrderMap<Entity>>,
	present: (row: Pick<Entity, Field>) => Exported
): AsyncGenerator<Exported> {
	let after: string | null = null;
	do {
		const page: Cursor<Entity, never, never, never, false> =
			await manager.findByCursor(entity, {
				where,
				fields: [...fields] as never,
				orderBy,
				first: DATA_EXPORT.PAGE_SIZE,
				includeCount: false,
				overfetch: true,
				disableIdentityMap: true,
				...(after ? { after } : {}),
			});
		for (const row of page) yield present(pickFields(row, fields));
		after = page.hasNextPage ? page.endCursor : null;
	} while (after);
}

export function exportRows<
	Entity extends object,
	Field extends keyof Entity & string,
>(
	manager: EntityManager,
	entity: EntityClass<Entity>,
	where: NoInfer<FilterQuery<Entity>>,
	fields: readonly Field[]
): Readable {
	return Readable.from(allRows(manager, entity, where, fields));
}

export function exportRowsInPages<
	Entity extends object,
	Field extends keyof Entity & string,
>(
	manager: EntityManager,
	entity: EntityClass<Entity>,
	where: FilterQuery<NoInfer<Entity>>,
	fields: readonly Field[],
	orderBy: NoInfer<QueryOrderMap<Entity>>,
	present: (row: Pick<Entity, Field>) => unknown = (row) => row
): Readable {
	return Readable.from(
		pagedRows(manager, entity, where, fields, orderBy, present)
	);
}
