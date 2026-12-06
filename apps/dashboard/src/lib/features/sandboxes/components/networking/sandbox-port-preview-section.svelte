<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
interface PortPreview {
	port: number;
	url: string;
}
</script>

<script lang="ts">
import SquareArrowUpRight from '@lucide/svelte/icons/square-arrow-up-right';
import { NETWORKING_INPUT_LIMITS } from '@snapflow/schemas/networking/constants/networking.constants';
import { revalidateLogic } from '@tanstack/svelte-form';
import { showApiError } from '#lib/api/errors/show-api-error.ts';
import { requestSandboxPortAccess } from '#lib/api/sandboxes/exposure.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import { formSubmitHandler } from '#lib/components/form/submit.ts';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import SettingsSection from '#lib/components/settings/settings-section.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import CopyableText from '#lib/components/ui/clipboard/copyable-text.svelte';
import {
	DEFAULT_PREVIEW_PORT,
	previewSchema,
} from '#lib/features/sandboxes/lib/sandbox-port-preview.ts';
import { isSandboxInteractive } from '#lib/features/sandboxes/lib/sandbox-state.ts';
import { getSandboxDetail } from '#lib/features/sandboxes/state/sandbox-detail.svelte.ts';
import { openResolvedUrlInNewTab } from '#lib/utils/open-new-tab.ts';

const detail = getSandboxDetail();
const interactive = $derived(isSandboxInteractive(detail.sandbox));
let previews = $state.raw<readonly PortPreview[]>([]);

function remember(port: number, url: string): void {
	previews = [
		{ port, url },
		...previews.filter((preview) => preview.port !== port),
	];
}

const previewForm = createAppForm(() => ({
	defaultValues: { port: DEFAULT_PREVIEW_PORT },
	validationLogic: revalidateLogic(),
	validators: { onDynamic: previewSchema },
	onSubmit: ({ value }) =>
		openResolvedUrlInNewTab(
			async () => {
				const port = Number(value.port);
				const access = await requestSandboxPortAccess(detail.sandbox, port);
				remember(port, access.url);
				return access.url;
			},
			(error) => showApiError(error, 'Failed to open port preview')
		),
}));
</script>

<SettingsSection
	title="Ports"
	description="Opens a signed preview link to a port inside the sandbox."
>
	<form
		data-settings-row=""
		class="flex items-end gap-2"
		novalidate
		onsubmit={formSubmitHandler(previewForm)}
	>
		<previewForm.AppField name="port">
			{#snippet children(field)}
				<field.TextField
					class="flex-1"
					label="Port"
					type="number"
					min={NETWORKING_INPUT_LIMITS.minimumPort}
					max={NETWORKING_INPUT_LIMITS.maximumPort}
				/>
			{/snippet}
		</previewForm.AppField>
		<previewForm.Subscribe
			selector={(state) => [state.canSubmit, state.isSubmitting] as const}
		>
			{#snippet children([canSubmit, isSubmitting])}
				<Chip
					type="submit"
					leftIcon={SquareArrowUpRight}
					disabled={!canSubmit ||
						isSubmitting ||
						!interactive ||
						!detail.canWrite}
				>
					Open preview
				</Chip>
			{/snippet}
		</previewForm.Subscribe>
	</form>
	{#if previews.length > 0}
		<dl data-settings-row="" class="flex flex-col">
			{#each previews as preview (preview.port)}
				<KeyValueRow label={String(preview.port)} mono>
					<CopyableText value={preview.url} label="Copy preview URL" />
				</KeyValueRow>
			{/each}
		</dl>
	{/if}
</SettingsSection>
