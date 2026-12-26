/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import {
	tagColorField,
	tagNameField,
} from '@snapflow/schemas/tag/schemas/tag-fields.schema';
import * as z from 'zod';
import { TIMESTAMP_EXAMPLE } from '../../common/dto/fields/timestamp.field';
import type { Tag } from '../entities/tag.entity';
import type { TagUsage } from '../queries/tag-usage.query';

export const createTagSchema = contract(
	'CreateTag',
	z.strictObject({ name: tagNameField, color: tagColorField.optional() })
);

export type CreateTagDto = z.output<typeof createTagSchema>;

export const updateTagSchema = contract(
	'UpdateTag',
	z.strictObject({
		name: tagNameField.optional(),
		color: tagColorField.optional(),
	})
);

export type UpdateTagDto = z.output<typeof updateTagSchema>;

const tagShape = {
	id: z.string().meta({ description: 'Tag ID' }),
	name: z.string().meta({ description: 'Tag name', example: 'backend' }),
	color: z
		.string()
		.nullable()
		.meta({ description: 'Display colour of the tag', example: '#7c3aed' }),
	createdAt: z.iso
		.datetime()
		.meta({ description: 'Creation timestamp', example: TIMESTAMP_EXAMPLE }),
};

export const tagSchema = contract('Tag', z.object(tagShape));

export type TagDto = z.input<typeof tagSchema>;

export const tagListItemSchema = contract(
	'TagListItem',
	z.object({
		...tagShape,
		projectCount: z.int().nonnegative().meta({
			description: 'Number of projects the caller can access that use the tag',
		}),
		serviceCount: z.int().nonnegative().meta({
			description: 'Number of services the caller can access that use the tag',
		}),
	})
);

export type TagListItemDto = z.input<typeof tagListItemSchema>;

export function toTagDto(tag: Tag): TagDto {
	return {
		id: tag.id,
		name: tag.name,
		color: tag.color,
		createdAt: tag.createdAt.toISOString(),
	};
}

export function toTagListItemDto(tag: Tag, usage: TagUsage): TagListItemDto {
	return { ...toTagDto(tag), ...usage };
}
