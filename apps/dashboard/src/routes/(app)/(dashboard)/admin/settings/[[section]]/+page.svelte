<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import { adminSettingsQueryOptions } from '#lib/api/admin/platform-settings.ts';
import QueryFeedbackState from '#lib/components/feedback/query-feedback-state.svelte';
import SettingsPage from '#lib/components/settings/settings-page.svelte';
import AdminSettingsForm from '#lib/features/admin/components/settings/admin-settings-form.svelte';
import { adminLoadErrorMessage } from '#lib/features/admin/lib/admin-load-error.ts';
import { ADMIN_SETTINGS_TITLES } from '#lib/features/admin/lib/settings/settings-pages.ts';
import type { PageProps } from './$types';

let { data }: PageProps = $props();

const title = $derived(ADMIN_SETTINGS_TITLES[data.section]);
const settingsQuery = createQuery(() => adminSettingsQueryOptions());
</script>

<svelte:head>
	<title>{title} · Admin · Snapflow</title>
</svelte:head>

{#if settingsQuery.data}
	<AdminSettingsForm
		settings={settingsQuery.data}
		section={data.section}
		query={settingsQuery}
	/>
{:else}
	<SettingsPage {title}>
		<QueryFeedbackState
			errorMessage={adminLoadErrorMessage(
				settingsQuery.error,
				'platform settings'
			)}
			loadingMessage="Loading settings"
			query={settingsQuery}
		/>
	</SettingsPage>
{/if}
