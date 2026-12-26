/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type ChangeSet,
	ChangeSetType,
	type EntityProperty,
} from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import type { ProjectionUndo } from '../../types/projection-undo.types';

type RowKey = ProjectionUndo['key'];

function columnOf(change: ChangeSet<object>, property: string): string {
	const properties: Record<string, EntityProperty> = change.meta.properties;
	const [column] = properties[property]?.fieldNames ?? [];
	if (column === undefined) {
		throw new Error(`${change.meta.className}.${property} has no column`);
	}
	return column;
}

function rowKey(change: ChangeSet<object>): RowKey {
	const row = change.entity as Record<string, unknown>;
	return Object.fromEntries(
		change.meta.primaryKeys.map((property) => [
			columnOf(change, property),
			row[property],
		])
	);
}

function keyFilter(manager: EntityManager, key: RowKey): string {
	return Object.keys(key)
		.map((column) => `${quoted(manager, column)} = ?`)
		.join(' AND ');
}

function quoted(manager: EntityManager, identifier: string): string {
	return manager.getPlatform().quoteIdentifier(identifier);
}

export function createdRowUndo(change: ChangeSet<object>): ProjectionUndo {
	return {
		table: change.meta.tableName,
		key: rowKey(change),
		columns: [],
		previous: null,
		deleted: false,
	};
}

export async function storedRowUndo(
	manager: EntityManager,
	change: ChangeSet<object>
): Promise<ProjectionUndo> {
	const table = change.meta.tableName;
	const key = rowKey(change);
	const [stored] = await manager.execute<
		{ previous: ProjectionUndo['previous'] }[]
	>(
		`SELECT to_jsonb(stored) AS previous
		 FROM ${quoted(manager, table)} stored
		 WHERE ${keyFilter(manager, key)}`,
		Object.values(key)
	);
	if (!stored?.previous) {
		throw new Error(`The changed ${table} row is not stored`);
	}
	return {
		table,
		key,
		columns: Object.keys(change.payload).map((property) =>
			columnOf(change, property)
		),
		previous: stored.previous,
		deleted:
			change.type === ChangeSetType.DELETE ||
			change.type === ChangeSetType.DELETE_EARLY,
	};
}

export async function undoProjection(
	manager: EntityManager,
	{ table, key, columns, previous, deleted }: ProjectionUndo
): Promise<void> {
	const target = quoted(manager, table);
	const filter = keyFilter(manager, key);
	const keyValues = Object.values(key);
	if (previous === null) {
		await manager.execute(
			`DELETE FROM ${target} WHERE ${filter}`,
			keyValues,
			'run'
		);
		return;
	}
	const row = JSON.stringify(previous);
	if (deleted) {
		await manager.execute(
			`INSERT INTO ${target}
			 SELECT * FROM jsonb_populate_record(NULL::${target}, ?::jsonb)`,
			[row],
			'run'
		);
		return;
	}
	if (columns.length === 0) return;
	const names = columns.map((column) => quoted(manager, column)).join(', ');
	await manager.execute(
		`UPDATE ${target}
		 SET (${names}) = (
			SELECT ${names} FROM jsonb_populate_record(NULL::${target}, ?::jsonb)
		 )
		 WHERE ${filter}`,
		[row, ...keyValues],
		'run'
	);
}
