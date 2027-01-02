<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type {
	ApiError,
	Application,
	Compose,
	DeployWebhook,
} from '@snapflow/api-client';
import type {
	CreateMutationResult,
	CreateQueryResult,
} from '@tanstack/svelte-query';
import SectionCard from '#lib/components/detail/section-card.svelte';
import QueryView from '#lib/components/feedback/query-view.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipCopyInput from '#lib/components/ui/chip/chip-copy-input.svelte';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import { webhookSetup } from '#lib/features/auto-deploy/lib/auto-deploy.ts';
import RefreshCw from '~icons/keyline-icons/refresh-cw-two-tone';

interface DeployWebhookCardProps {
	service: Application | Compose;
	query: CreateQueryResult<DeployWebhook, ApiError>;
	refresh: CreateMutationResult<unknown, Error, string>;
	canWrite: boolean;
}

let { service, query, refresh, canWrite }: DeployWebhookCardProps = $props();

function confirmReplace(): void {
	const serviceId = service.id;
	void confirm({
		title: 'Replace webhook URL',
		text: [
			'The current URL of ',
			{ text: service.name, bold: true },
			' stops working right away. Add the new URL everywhere you use it.',
		],
		confirmLabel: 'Replace webhook URL',
		tone: ConfirmTone.Danger,
		action: () => refresh.mutateAsync(serviceId),
	});
}
</script>

{#snippet actions()}
	<Chip
		variant="secondary"
		size="compact"
		leftIcon={RefreshCw}
		onclick={confirmReplace}
	>
		Replace URL
	</Chip>
{/snippet}

<SectionCard
	title="Deploy webhook"
	description={webhookSetup(service.sourceType)}
	actions={canWrite ? actions : undefined}
	body="flush"
>
	<SettingsRows>
		<QueryView
			{query}
			errorMessage="Couldn't load the webhook URL"
			loadingMessage="Loading the webhook URL"
			class="py-4"
		>
			{#snippet children({ url })}
				<SettingsRow
					label="Webhook URL"
					description="Anyone with this URL can deploy this service, so keep it private."
					layout="stacked"
				>
					{#snippet control(id)}
						<ChipCopyInput
							{id}
							value={url}
							concealable
							valueName="webhook URL"
							copyLabel="Copy webhook URL"
						/>
					{/snippet}
				</SettingsRow>
			{/snippet}
		</QueryView>
	</SettingsRows>
</SectionCard>
