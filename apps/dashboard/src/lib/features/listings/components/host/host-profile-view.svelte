<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { HOST_PROFILE_LIMITS } from '@snapflow/schemas/marketplace/constants/host-profile.constants';
import SectionCard from '#lib/components/detail/section-card.svelte';
import FeedbackState from '#lib/components/feedback/feedback-state.svelte';
import RefreshNotice from '#lib/components/feedback/refresh-notice.svelte';
import type { HeaderAction } from '#lib/components/page/header-actions.ts';
import SettingsPage from '#lib/components/settings/settings-page.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import ChipTextarea from '#lib/components/ui/chip/chip-textarea.svelte';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import Skeleton, {
	SKELETON_SECTION_ROWS,
} from '#lib/components/ui/skeleton/skeleton.svelte';
import HostProfilePreviewModal from '#lib/features/listings/components/host/host-profile-preview-modal.svelte';
import HostVerificationSection from '#lib/features/listings/components/host/host-verification-section.svelte';
import { HostProfileEditor } from '#lib/features/listings/state/host-profile-editor.svelte.ts';
import HostTaxSection from '#lib/features/tax/components/host-tax-section.svelte';
import Eye from '~icons/keyline-icons/eye-two-tone';

const PREVIEW_OPTIONS = { closeOnOutside: true } as const;

const editor = new HostProfileEditor();
const disabled = $derived(!editor.canWrite || editor.saving);
const writeReason = $derived(
	editor.canWrite ? undefined : 'Ask a member who manages listings'
);
const previewAction: HeaderAction = $derived({
	id: 'preview',
	kind: 'secondary',
	label: 'Preview',
	icon: Eye,
	onSelect: openPreview,
	disabled: editor.query.data === undefined,
});

function openPreview(): void {
	const profile = editor.query.data;
	if (!profile) return;
	void modals.open(
		HostProfilePreviewModal,
		{
			displayName: editor.values.displayName.trim() || profile.displayName,
			description: editor.values.description.trim() || null,
			stats: profile.stats,
		},
		PREVIEW_OPTIONS
	);
}
</script>

<SettingsPage
	title="Host profile"
	description="What renters see about you on your marketplace listings."
	actions={[previewAction, ...editor.actions]}
	dirty={editor.dirty}
	onDiscard={editor.discard}
>
	{#if editor.query.data}
		{#if editor.query.isError}
			<RefreshNotice
				retrying={editor.query.isFetching}
				onRetry={editor.query.refetch}
			/>
		{/if}
		<SectionCard title="Profile">
			<SettingsRow
				label="Display name"
				description="The name renters see on your listings. If you are verified, staff must check a new name before the Verified badge returns."
				layout="split"
				error={editor.errors.displayName}
				disabledReason={writeReason}
			>
				{#snippet control(id, describedBy)}
					<ChipInput
						{id}
						aria-describedby={describedBy}
						bind:value={
							() => editor.values.displayName,
							(displayName) => editor.edit('displayName', displayName)
						}
						maxlength={HOST_PROFILE_LIMITS.DISPLAY_NAME_MAX_LENGTH}
						autocomplete="off"
						aria-invalid={editor.errors.displayName ? true : undefined}
						error={Boolean(editor.errors.displayName)}
						{disabled}
					/>
				{/snippet}
			</SettingsRow>
			<SettingsRow
				label="Description"
				description="A short note about you and your machines. Empty shows none."
				layout="split"
				error={editor.errors.description}
				disabledReason={writeReason}
			>
				{#snippet control(id, describedBy)}
					<ChipTextarea
						{id}
						aria-describedby={describedBy}
						bind:value={
							() => editor.values.description,
							(description) => editor.edit('description', description)
						}
						maxlength={HOST_PROFILE_LIMITS.DESCRIPTION_MAX_LENGTH}
						aria-invalid={editor.errors.description ? true : undefined}
						error={Boolean(editor.errors.description)}
						{disabled}
					/>
				{/snippet}
			</SettingsRow>
		</SectionCard>
		<HostVerificationSection />
		<HostTaxSection />
	{:else if editor.query.isError}
		<FeedbackState
			variant="inline"
			tone="error"
			resource="the host profile"
			retrying={editor.query.isFetching}
			onRetry={() => void editor.query.refetch()}
		/>
	{:else}
		<Skeleton class="h-9" repeat={SKELETON_SECTION_ROWS} fade />
	{/if}
</SettingsPage>
