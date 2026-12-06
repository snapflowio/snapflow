/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import * as z from 'zod';

const COMPONENT_REF_PREFIX = '#/components/schemas/';

export function contract<Schema extends z.ZodType>(
	id: string,
	schema: Schema
): Schema {
	return schema.meta({ id });
}

export function contractId(schema: z.ZodType): string {
	const id = z.globalRegistry.get(schema)?.id;
	if (id === undefined) {
		throw new Error('Schema has no contract id');
	}
	return id;
}

type DiscriminatedMember<Key extends string> = z.ZodObject<
	Record<Key, z.ZodLiteral<string>>
>;

export function discriminatedContract<
	const Key extends string,
	const Members extends readonly [
		DiscriminatedMember<Key>,
		...DiscriminatedMember<Key>[],
	],
>(key: Key, members: Members) {
	const mapping = Object.fromEntries(
		members.flatMap((member) =>
			[...member.shape[key].values].map((value) => [
				value,
				`${COMPONENT_REF_PREFIX}${contractId(member)}`,
			])
		)
	);
	return z
		.discriminatedUnion(key, members)
		.meta({ discriminator: { propertyName: key, mapping } });
}
