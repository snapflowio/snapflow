/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { posix } from 'node:path';
import type { WorkloadContainer } from '../../machine/dto/contract/workload-pod.dto';
import type { SealedEnv } from '../../service/utils/env/env-resolution.util';
import { mountPathCovers } from '../../service/utils/mount-path.util';
import type { ComposeEnvFile } from './compose-env-file.util';

const SECRET_KEY_PREFIX = 'VALUE_';

const SECRET_FIELDS: ReadonlySet<string> = new Set([
	'command',
	'entrypoint',
	'secretArguments',
	'secretEnv',
] satisfies (keyof WorkloadContainer)[]);

export class ComposeSecretEnv {
	private readonly keys = new Map<string, string>();

	constructor(private readonly secrets: SealedEnv['secrets']) {}

	get env(): Record<string, string> {
		return Object.fromEntries(
			[...this.keys].map(([value, key]) => [key, value])
		);
	}

	environment(
		variables: Readonly<Record<string, string | null>>
	): Record<string, string> {
		return Object.fromEntries(
			Object.entries(variables).flatMap(([name, value]) =>
				value === null
					? []
					: [[name, this.key(openSecrets(value, this.secrets))]]
			)
		);
	}

	arguments(
		words: readonly string[]
	): Pick<WorkloadContainer, 'secretArguments'> {
		const used = Object.entries(this.secrets).filter(([placeholder]) =>
			words.some((word) => word.includes(placeholder))
		);
		return used.length > 0
			? {
					secretArguments: Object.fromEntries(
						used.map(([placeholder, value]) => [placeholder, this.key(value)])
					),
				}
			: {};
	}

	misplaced(
		container: WorkloadContainer,
		environmentFile: ComposeEnvFile | undefined
	): string[] {
		const fields = Object.entries(container).flatMap(([field, value]) =>
			!SECRET_FIELDS.has(field) && this.holdsSecret(value) ? [field] : []
		);
		const environmentFileMounted =
			environmentFile &&
			this.holdsSecret(environmentFile.content) &&
			container.mounts?.some(
				({ imageFiles }) =>
					imageFiles &&
					mountPathCovers(
						posix.resolve(posix.sep, imageFiles.path),
						posix.resolve(posix.sep, environmentFile.path)
					)
			);
		return [
			...fields,
			...(environmentFileMounted ? [environmentFile.path] : []),
		].map((use) => `${use} of ${container.name}`);
	}

	private holdsSecret(value: unknown): boolean {
		const text = JSON.stringify(value) ?? '';
		return Object.keys(this.secrets).some((placeholder) =>
			text.includes(placeholder)
		);
	}

	private key(value: string): string {
		const key = this.keys.get(value) ?? `${SECRET_KEY_PREFIX}${this.keys.size}`;
		this.keys.set(value, key);
		return key;
	}
}

export function openSecrets(
	text: string,
	secrets: SealedEnv['secrets']
): string {
	return Object.entries(secrets).reduce(
		(opened, [placeholder, value]) =>
			opened.replaceAll(placeholder, () => value),
		text
	);
}
