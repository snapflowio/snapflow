<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { createMutation } from '@tanstack/svelte-query';
import { saveDatabaseEnvironmentMutationOptions } from '#lib/api/databases.ts';
import { useUnsavedChanges } from '#lib/components/settings/unsaved-changes.svelte.ts';
import Notice from '#lib/components/ui/notice.svelte';
import { getDatabaseDetail } from '#lib/features/databases/state/database-detail.svelte.ts';
import ServiceEnvCard from '#lib/features/services/components/env/service-env-card.svelte';
import ServicePageFrame from '#lib/features/services/components/service-page-frame.svelte';
import ServiceRecordContent from '#lib/features/services/components/service-record-content.svelte';
import { ServicePage } from '#lib/features/services/lib/navigation/service-routes.ts';
import { getServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';
import { createServiceEnvEditor } from '#lib/features/services/state/service-env-editor.svelte.ts';

const detail = getServiceDetail();
const save = createMutation(() =>
	saveDatabaseEnvironmentMutationOptions(detail.serviceId)
);
const database = getDatabaseDetail();
const editor = createServiceEnvEditor({
	query: database.query,
	saved: ({ env }) => env,
	onSave: (env, expectedEnv) => save.mutateAsync({ env, expectedEnv }),
});

useUnsavedChanges(() => ({ dirty: editor.dirty, discard: editor.discard }));
</script>

<ServicePageFrame page={ServicePage.Environment}>
	<ServiceRecordContent detail={database}>
		{#snippet children()}
			<ServiceEnvCard {detail} {editor}>
				<Notice
					announce={false}
					title="Snapflow sets the variables that hold the credentials."
					description="You can't replace them here. Change the password under General."
				/>
			</ServiceEnvCard>
		{/snippet}
	</ServiceRecordContent>
</ServicePageFrame>
