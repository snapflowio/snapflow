/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { REDACTED_VALUE } from '../constants/compose.constants';
import type { ComposeConfig } from '../schemas/compose-config.schema';

export function redactedConfig(config: ComposeConfig): ComposeConfig {
	return {
		...config,
		services: mapValues(config.services, (service) => ({
			...service,
			...(service.environment && {
				environment: redactedValues(service.environment),
			}),
			...(service.build?.args && {
				build: { ...service.build, args: redactedValues(service.build.args) },
			}),
		})),
		...(config.secrets && {
			secrets: mapValues(config.secrets, (secret) =>
				secret.content === undefined
					? secret
					: { ...secret, content: REDACTED_VALUE }
			),
		}),
	};
}

function redactedValues(
	values: Readonly<Record<string, string | null>>
): Record<string, string | null> {
	return mapValues(values, (value) => (value === null ? null : REDACTED_VALUE));
}

function mapValues<Value, Result>(
	values: Readonly<Record<string, Value>>,
	map: (value: Value) => Result
): Record<string, Result> {
	return Object.fromEntries(
		Object.entries(values).map(([key, value]) => [key, map(value)])
	);
}
