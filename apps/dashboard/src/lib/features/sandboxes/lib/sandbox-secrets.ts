/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type {
	SandboxSecretBindingMetadata,
	Secret,
	SecretBinding,
} from '@snapflow/api-client';
import {
	filledRows,
	type KeyValueEntry,
	keyValueRowsSchema,
} from '#lib/components/form/key-value-rows.ts';

export function secretsHint(secrets: readonly Secret[] | undefined): string {
	return secrets?.length
		? `Available: ${secrets.map(({ name }) => name).join(', ')}. Each variable uses the secret’s current version.`
		: 'No secrets yet.';
}

export function toSecretBindings(
	rows: readonly KeyValueEntry[],
	secrets: readonly Secret[]
): SecretBinding[] {
	const secretsByName = new Map(secrets.map((secret) => [secret.name, secret]));
	return filledRows(rows).map((row) => {
		const secretName = row.value.trim();
		const secret = secretsByName.get(secretName);
		if (!secret) throw new Error(`Secret ${secretName} was not found`);
		return {
			name: row.key.trim(),
			secretId: secret.id,
			version: secret.currentVersion,
		};
	});
}

export function secretBindingEntries(
	bindings: readonly SandboxSecretBindingMetadata[],
	secrets: readonly Secret[]
): KeyValueEntry[] {
	const names = new Map(secrets.map(({ id, name }) => [id, name]));
	return bindings.map(({ name, secretId }) => ({
		key: name,
		value: names.get(secretId) ?? secretId,
	}));
}

export function hasOutdatedBinding(
	bindings: readonly SandboxSecretBindingMetadata[],
	secrets: readonly Secret[]
): boolean {
	const versions = new Map(
		secrets.map(({ id, currentVersion }) => [id, currentVersion])
	);
	return bindings.some(
		({ secretId, version }) => version !== versions.get(secretId)
	);
}

export function secretBindingRowsSchema(
	secrets: readonly Secret[],
	environment: Readonly<Record<string, string>>
) {
	const names = new Set(secrets.map(({ name }) => name));
	return keyValueRowsSchema('variable').superRefine((rows, context) => {
		for (const [index, { key, value }] of filledRows(rows).entries()) {
			if (Object.hasOwn(environment, key.trim())) {
				context.addIssue({
					code: 'custom',
					message: `Row ${index + 1} duplicates environment variable ${key.trim()}`,
				});
			}
			if (!names.has(value.trim())) {
				context.addIssue({
					code: 'custom',
					message: `Row ${index + 1} needs the name of a secret`,
				});
			}
		}
	});
}
