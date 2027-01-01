<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import SectionCard from '#lib/components/detail/section-card.svelte';
import FeedbackState from '#lib/components/feedback/feedback-state.svelte';
import RefreshNotice from '#lib/components/feedback/refresh-notice.svelte';
import type { HeaderAction } from '#lib/components/page/header-actions.ts';
import ResourceStateBadge from '#lib/components/resource/resource-state-badge.svelte';
import SettingsPage from '#lib/components/settings/settings-page.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import Skeleton, {
	SKELETON_SECTION_ROWS,
} from '#lib/components/ui/skeleton/skeleton.svelte';
import { countryName } from '#lib/features/locations/lib/countries.ts';
import {
	isSigned,
	maskedTin,
	TAX_FORM_KIND_LABELS,
	TAX_PROFILE_STATUS_LABELS,
	TAX_PROFILE_STATUS_STATES,
	taxFormLastValidDay,
	taxFormNotice,
} from '#lib/features/tax/lib/tax-profile.ts';
import { TaxProfilePage } from '#lib/features/tax/state/tax-profile-page.svelte.ts';
import { formatDate } from '#lib/utils/format.ts';
import Download from '~icons/keyline-icons/download-two-tone';
import FilePen from '~icons/keyline-icons/file-pen-two-tone';

const page = new TaxProfilePage();
const profile = $derived(page.query.data);
const signed = $derived(profile !== undefined && isSigned(profile));
const notice = $derived(
	profile?.formRequired ? taxFormNotice(profile.status) : null
);
const actions: HeaderAction[] = $derived([
	{
		id: 'sign',
		kind: 'primary',
		label: signed ? 'Replace form' : 'Fill in form',
		icon: FilePen,
		onSelect: page.openForm,
		disabled: profile === undefined,
		disabledReason: page.manageReason,
	},
]);
</script>

<SettingsPage
	title="Tax form"
	description="The IRS form Snapflow keeps on file to pay out your earnings."
	{actions}
>
	{#if profile}
		{#if page.query.isError}
			<RefreshNotice
				retrying={page.query.isFetching}
				onRetry={page.query.refetch}
			/>
		{/if}
		{#if notice}
			<Notice
				tone="warning"
				title={notice.title}
				description={notice.description}
			/>
		{/if}
		<SectionCard title="Form on file">
			<SettingsRow
				label="Status"
				description="Earnings past the yearly reporting threshold wait until a valid form is on file."
				layout="inline"
			>
				<ResourceStateBadge
					state={TAX_PROFILE_STATUS_STATES[profile.status]}
					label={TAX_PROFILE_STATUS_LABELS[profile.status]}
				/>
			</SettingsRow>
			{#if profile.formKind}
				<SettingsRow label="Form" layout="inline">
					{TAX_FORM_KIND_LABELS[profile.formKind]}
				</SettingsRow>
			{/if}
			{#if profile.legalName}
				<SettingsRow label="Name" layout="inline">
					{profile.legalName}
				</SettingsRow>
			{/if}
			{#if profile.country}
				<SettingsRow label="Country" layout="inline">
					{countryName(profile.country)}
				</SettingsRow>
			{/if}
			{#if maskedTin(profile)}
				<SettingsRow label="Taxpayer ID" layout="inline">
					{maskedTin(profile)}
				</SettingsRow>
			{/if}
			{#if profile.signedAt}
				<SettingsRow label="Signed" layout="inline">
					{formatDate(profile.signedAt)}
				</SettingsRow>
			{/if}
			{#if profile.expiresAt}
				<SettingsRow
					label="Valid until"
					description="A Form W-8 stays valid until the end of the third year after you sign it."
					layout="inline"
				>
					{taxFormLastValidDay(profile.expiresAt)}
				</SettingsRow>
			{/if}
			{#if signed && page.canManage}
				<SettingsRow
					label="Signed copy"
					description="The form as you signed it, with your taxpayer ID masked."
					layout="inline"
				>
					<Chip
						size="compact"
						leftIcon={Download}
						loading={page.downloadingForm}
						aria-label="Download PDF of the signed copy"
						onclick={page.downloadForm}
					>
						Download PDF
					</Chip>
				</SettingsRow>
			{/if}
		</SectionCard>
		<SectionCard
			title="Tax documents"
			description="Snapflow issues a Form 1099 by January 31 for each year it has to report your earnings."
		>
			{#each profile.recipientCopyYears as year (year)}
				<SettingsRow label={`Form 1099 for ${year}`} layout="inline">
					{#if page.canManage}
						<Chip
							size="compact"
							leftIcon={Download}
							loading={page.downloadingYear === year}
							aria-label={`Download PDF of Form 1099 for ${year}`}
							onclick={() => page.downloadRecipientCopy(year)}
						>
							Download PDF
						</Chip>
					{:else}
						<span class="text-(--text-muted) text-sm">
							{page.manageReason}
						</span>
					{/if}
				</SettingsRow>
			{:else}
				<p class="text-(--text-muted) text-sm">No tax documents yet.</p>
			{/each}
		</SectionCard>
	{:else if page.query.isError}
		<FeedbackState
			variant="inline"
			tone="error"
			resource="the tax form"
			retrying={page.query.isFetching}
			onRetry={() => void page.query.refetch()}
		/>
	{:else}
		<Skeleton class="h-9" repeat={SKELETON_SECTION_ROWS} fade />
	{/if}
</SettingsPage>
