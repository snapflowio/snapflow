/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { StandardSchemaConverter } from '@nestjs/swagger';
import * as z from 'zod';
import { canonicalJson } from '../../common/utils/canonical-json.util';

const OPENAPI_TARGET = 'openapi-3.0';

function isSchemaMap(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function createContractSchemaConverter(): StandardSchemaConverter {
	const canonicalComponents = new Map<string, string>();
	const assertSingleDefinition = (id: string, definition: unknown) => {
		const canonical = canonicalJson(definition);
		const existing = canonicalComponents.get(id);
		if (existing !== undefined && existing !== canonical) {
			throw new Error(
				`Component "${id}" is defined twice with different schemas`
			);
		}
		canonicalComponents.set(id, canonical);
	};
	return (schema, { schemaType }) => {
		if (!(schema instanceof z.core.$ZodType)) {
			return undefined;
		}
		const { definitions, ...root } = z.toJSONSchema(schema, {
			target: OPENAPI_TARGET,
			io: schemaType,
			override: ({ jsonSchema }) => {
				delete jsonSchema.contentEncoding;
			},
		});
		const components = isSchemaMap(definitions) ? definitions : {};
		for (const [id, definition] of Object.entries(components)) {
			assertSingleDefinition(id, definition);
		}
		return { schema: root, components };
	};
}
