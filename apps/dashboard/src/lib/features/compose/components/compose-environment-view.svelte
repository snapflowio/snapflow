<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const ENV_FILE_DESCRIPTION =
	'Writes these variables to an .env file next to the Compose file, so env_file: .env passes them to a container.';
</script>

<script lang="ts">
import { createMutation } from '@tanstack/svelte-query';
import { saveComposeEnvironmentMutationOptions } from '#lib/api/compose.ts';
import { useUnsavedChanges } from '#lib/components/settings/unsaved-changes.svelte.ts';
import { getComposeDetail } from '#lib/features/compose/state/compose-detail.svelte.ts';
import EnvFileCard from '#lib/features/services/components/env/env-file-card.svelte';
import ServiceEnvCard from '#lib/features/services/components/env/service-env-card.svelte';
import ServicePageFrame from '#lib/features/services/components/service-page-frame.svelte';
import ServiceRecordContent from '#lib/features/services/components/service-record-content.svelte';
import { ServicePage } from '#lib/features/services/lib/navigation/service-routes.ts';
import { getServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';
import { createServiceEnvEditor } from '#lib/features/services/state/service-env-editor.svelte.ts';

const service = getServiceDetail();
const detail = getComposeDetail();
const save = createMutation(() =>
	saveComposeEnvironmentMutationOptions(service.serviceId)
);
const variables = createServiceEnvEditor({
	query: detail.query,
	saved: ({ env }) => env,
	onSave: (env, expectedEnv) => save.mutateAsync({ env, expectedEnv }),
});

useUnsavedChanges(() => ({
	dirty: variables.dirty,
	discard: variables.discard,
}));
</script>

<ServicePageFrame page={ServicePage.Environment}>
	<ServiceRecordContent {detail}>
		{#snippet children(compose)}
			<ServiceEnvCard detail={service} editor={variables}>
				<EnvFileCard
					createEnvFile={compose.createEnvFile}
					description={ENV_FILE_DESCRIPTION}
					readOnly={variables.readOnly}
					saving={save.isPending}
					onChange={(createEnvFile) => save.mutate({ createEnvFile })}
				/>
			</ServiceEnvCard>
		{/snippet}
	</ServiceRecordContent>
</ServicePageFrame>
