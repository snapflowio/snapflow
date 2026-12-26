/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type EntityMetadata,
	type MetadataStorage,
	ReferenceKind,
} from '@mikro-orm/core';

type Relation = EntityMetadata['relations'][number];

const UNLINKING_DELETE_RULE = 'set null';

const isOwningReference = (property: Relation) =>
	property.kind === ReferenceKind.MANY_TO_ONE ||
	(property.kind === ReferenceKind.ONE_TO_ONE && property.owner);

const blocksDelete = (property: Relation) =>
	property.deleteRule !== UNLINKING_DELETE_RULE;

export function unreferencedGuards(
	metadata: MetadataStorage,
	target: EntityMetadata
): string[] {
	return [...metadata.getAll().values()].flatMap((referrer) =>
		referrer.embeddable || referrer.virtual
			? []
			: referrer.relations.flatMap((property) => {
					if (
						!isOwningReference(property) ||
						!blocksDelete(property) ||
						property.targetMeta?.tableName !== target.tableName
					) {
						return [];
					}
					const join = property.fieldNames
						.map(
							(column, index) =>
								`referrer."${column}" = target."${property.referencedColumnNames[index]}"`
						)
						.join(' AND ');
					return [
						`NOT EXISTS (SELECT 1 FROM "${referrer.tableName}" referrer WHERE ${join})`,
					];
				})
	);
}
