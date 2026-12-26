/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { revalidateLogic } from '@tanstack/svelte-form';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import type {
	newRegistrySchema,
	RegistryValues,
	savedRegistrySchema,
} from '#lib/features/registries/lib/registry-form.ts';

interface RegistryFormOptions {
	defaultValues: RegistryValues;
	schema:
		| ReturnType<typeof newRegistrySchema>
		| ReturnType<typeof savedRegistrySchema>;
	save: (values: RegistryValues) => Promise<void>;
}

export function createRegistryForm(options: () => RegistryFormOptions) {
	return createAppForm(() => {
		const { defaultValues, schema, save } = options();
		return {
			defaultValues,
			validationLogic: revalidateLogic(),
			validators: { onDynamic: schema },
			onSubmit: ({ value }) => save(schema.parse(value)),
		};
	});
}

export type RegistryForm = ReturnType<typeof createRegistryForm>;
