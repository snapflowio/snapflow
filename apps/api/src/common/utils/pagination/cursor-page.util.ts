/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	Cursor,
	CursorError,
	type EntityManager,
	type EntityName,
	type EntityProperty,
	type FindByCursorOptions,
	ReferenceKind,
	type WithUsingOptions,
} from '@mikro-orm/core';
import { BadRequestException } from '@nestjs/common';
import type { CursorPage } from '../../dto/cursor-page.dto';
import { CommonErrorCode } from '../../enums/common-error-code.enum';
import { commonApiError } from '../error/api-error.util';
import { isValidUuid } from '../uuid.util';

type CursorPageOptions<Entity extends object, Hint extends string> = NoInfer<
	Omit<
		WithUsingOptions<
			FindByCursorOptions<Entity, Hint, never, never, false>,
			NoInfer<Entity>,
			never
		>,
		| 'after'
		| 'before'
		| 'first'
		| 'includeCount'
		| 'last'
		| 'overfetch'
		| 'using'
	> & {
		cursor?: string;
		limit: number;
	}
>;

const UUID_COLUMN_TYPE = 'uuid';
const INT32_COLUMN_TYPES: ReadonlySet<string> = new Set([
	'int',
	'int4',
	'integer',
]);
const INT64_COLUMN_TYPES: ReadonlySet<string> = new Set(['bigint', 'int8']);
const INT32_RANGE = {
	minimum: -2_147_483_648,
	maximum: 2_147_483_647,
} as const;
const INTEGER_TEXT = /^-?\d+$/;
const NUL_CHARACTER = '\u0000';
const REFERENCE_KINDS: ReadonlySet<ReferenceKind> = new Set([
	ReferenceKind.MANY_TO_ONE,
	ReferenceKind.ONE_TO_ONE,
]);

function invalidCursor(): BadRequestException {
	return new BadRequestException(
		commonApiError(CommonErrorCode.CURSOR_INVALID)
	);
}

function comparedProperty(
	property: EntityProperty | undefined
): EntityProperty | undefined {
	if (!property || !REFERENCE_KINDS.has(property.kind)) return property;
	const primary = property.targetMeta?.getPrimaryProps();
	return primary?.length === 1 ? primary[0] : undefined;
}

function isValidInteger(value: unknown, columnType: string): boolean {
	if (INT32_COLUMN_TYPES.has(columnType)) {
		return (
			Number.isSafeInteger(value) &&
			Number(value) >= INT32_RANGE.minimum &&
			Number(value) <= INT32_RANGE.maximum
		);
	}
	return (
		Number.isSafeInteger(value) ||
		(typeof value === 'string' && INTEGER_TEXT.test(value))
	);
}

function isValidRuntimeValue(
	compared: EntityProperty,
	columnType: string,
	value: unknown
): boolean {
	switch (compared.runtimeType) {
		case 'Date':
			return typeof value === 'string' && Number.isFinite(Date.parse(value));
		case 'number':
			return typeof value === 'number' && Number.isFinite(value);
		case 'bigint':
			return isValidInteger(value, columnType);
		case 'boolean':
			return typeof value === 'boolean';
		default:
			return typeof value === 'string';
	}
}

function isValidOffset(
	property: EntityProperty | undefined,
	value: unknown
): boolean {
	if (value === null) return true;
	const compared = comparedProperty(property);
	if (!compared) return false;
	if (typeof value === 'string' && value.includes(NUL_CHARACTER)) return false;
	if (compared.enum && compared.items) {
		return (
			(typeof value === 'string' || typeof value === 'number') &&
			compared.items.includes(value)
		);
	}
	const columnType = compared.columnTypes?.[0]?.toLowerCase() ?? '';
	if (columnType === UUID_COLUMN_TYPE) {
		return typeof value === 'string' && isValidUuid(value);
	}
	if (
		INT32_COLUMN_TYPES.has(columnType) ||
		INT64_COLUMN_TYPES.has(columnType)
	) {
		return isValidInteger(value, columnType);
	}
	return isValidRuntimeValue(compared, columnType, value);
}

function decodeOffsets(cursor: string): unknown {
	try {
		return Cursor.decode(cursor);
	} catch {
		throw invalidCursor();
	}
}

function assertValidCursor<Entity extends object, Hint extends string>(
	manager: EntityManager,
	entity: EntityName<Entity>,
	orderBy: CursorPageOptions<Entity, Hint>['orderBy'],
	cursor: string
): void {
	const offsets = decodeOffsets(cursor);
	const meta = manager.getMetadata(entity);
	const definition = orderBy ? Cursor.getDefinition(meta, orderBy) : [];
	if (
		!Array.isArray(offsets) ||
		offsets.length !== definition.length ||
		!definition.every(([key], index) =>
			isValidOffset(meta.properties[key], offsets[index])
		)
	) {
		throw invalidCursor();
	}
}

export async function findCursorPage<
	Entity extends object,
	Hint extends string = never,
>(
	manager: EntityManager,
	entity: EntityName<Entity>,
	options: CursorPageOptions<Entity, Hint>
): Promise<CursorPage<Entity>> {
	const { cursor, limit, ...findOptions } = options;
	if (cursor) assertValidCursor(manager, entity, findOptions.orderBy, cursor);
	try {
		const page = await manager.findByCursor<Entity, Hint, never, never, false>(
			entity,
			{
				...findOptions,
				...(cursor ? { after: cursor } : {}),
				first: limit,
				includeCount: false,
				overfetch: true,
			}
		);
		return {
			items: [...page],
			nextCursor: page.hasNextPage ? page.endCursor : null,
		};
	} catch (error) {
		if (error instanceof CursorError) throw invalidCursor();
		throw error;
	}
}
