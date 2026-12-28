/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { GitProviderType } from '@snapflow/api-client';
import { revalidateLogic } from '@tanstack/svelte-form';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import { submitMutation } from '#lib/components/form/submit.ts';
import type { GitSourceService } from '#lib/features/git-sources/lib/git-source.ts';
import {
	type GitSourcePath,
	type GitSourceSubmission,
	gitSourceFormSchema,
	gitSourceFormValues,
} from '#lib/features/git-sources/lib/git-source-form.ts';

interface GitSourceFormOptions {
	service: GitSourceService;
	provider: GitProviderType | null;
	path: GitSourcePath;
	onlyProviderId: string;
	save: (submission: GitSourceSubmission) => Promise<unknown>;
}

export function createGitSourceForm(options: () => GitSourceFormOptions) {
	return createAppForm(() => {
		const { service, provider, path, onlyProviderId, save } = options();
		return {
			defaultValues: gitSourceFormValues(
				service,
				provider,
				path,
				onlyProviderId
			),
			validationLogic: revalidateLogic(),
			validators: { onDynamic: gitSourceFormSchema(provider, path) },
			onSubmit: async ({ value, formApi }) => {
				const saved = await submitMutation(() =>
					save({ provider, values: value })
				);
				if (saved) formApi.reset(value);
			},
		};
	});
}

export type GitSourceForm = ReturnType<typeof createGitSourceForm>;
