/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createMutation } from '@tanstack/svelte-query';
import { saveApplicationEnvironmentMutationOptions } from '#lib/api/applications.ts';
import type { ApplicationDetail } from '#lib/features/applications/state/application-detail.svelte.ts';
import type { EnvTabs } from '#lib/features/services/components/env/env-card.svelte';
import type { ServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';
import { createServiceEnvEditor } from '#lib/features/services/state/service-env-editor.svelte.ts';

const PreviewEnvTab = {
	Variables: 'variables',
	BuildArguments: 'build-arguments',
	BuildSecrets: 'build-secrets',
} as const;

const APPLIES_NOTE = 'Applies when a preview deploys again';
const VARIABLES_DESCRIPTION =
	'Previews use only these variables, never the service variables. Code in a pull request can read them, so leave production secrets out. SNAPFLOW_DEPLOY_URL holds the address of the preview.';
const BUILD_ARGUMENTS_DESCRIPTION =
	'Build arguments for previews only. They can stay visible in the image.';
const BUILD_SECRETS_DESCRIPTION =
	'Build secrets for previews only. They stay out of the image, but code in a pull request can read them.';

export function createPreviewEnvTabs(
	detail: ServiceDetail,
	source: ApplicationDetail
): EnvTabs {
	const save = createMutation(() =>
		saveApplicationEnvironmentMutationOptions(detail.serviceId)
	);
	return [
		{
			value: PreviewEnvTab.Variables,
			label: 'Variables',
			description: VARIABLES_DESCRIPTION,
			note: APPLIES_NOTE,
			editor: createServiceEnvEditor({
				query: source.query,
				saved: ({ previewEnv }) => previewEnv,
				onSave: (previewEnv, expectedPreviewEnv) =>
					save.mutateAsync({ previewEnv, expectedPreviewEnv }),
			}),
		},
		{
			value: PreviewEnvTab.BuildArguments,
			label: 'Build arguments',
			description: BUILD_ARGUMENTS_DESCRIPTION,
			note: APPLIES_NOTE,
			editor: createServiceEnvEditor({
				query: source.query,
				saved: ({ previewBuildArgs }) => previewBuildArgs,
				onSave: (previewBuildArgs, expectedPreviewBuildArgs) =>
					save.mutateAsync({ previewBuildArgs, expectedPreviewBuildArgs }),
			}),
		},
		{
			value: PreviewEnvTab.BuildSecrets,
			label: 'Build secrets',
			description: BUILD_SECRETS_DESCRIPTION,
			note: APPLIES_NOTE,
			editor: createServiceEnvEditor({
				query: source.query,
				saved: ({ previewBuildSecrets }) => previewBuildSecrets,
				onSave: (previewBuildSecrets, expectedPreviewBuildSecrets) =>
					save.mutateAsync({
						previewBuildSecrets,
						expectedPreviewBuildSecrets,
					}),
			}),
		},
	];
}
