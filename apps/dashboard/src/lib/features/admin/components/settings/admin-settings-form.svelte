<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Settings } from '@snapflow/api-client';
import type { ViewedQuery } from '#lib/components/feedback/query-view.svelte';
import type { SettingsRowLayout } from '#lib/components/settings/settings-row.svelte';
import type {
	SettingField,
	SettingsSection,
} from '#lib/features/admin/lib/settings/setting-fields.ts';
import { settingUnitPreview } from '#lib/features/admin/lib/settings/setting-units.ts';
import {
	ADMIN_SETTINGS_TITLES,
	AdminSettingsPage,
} from '#lib/features/admin/lib/settings/settings-pages.ts';
import {
	ABUSE_SECTION,
	FUNDING_SECTION,
	MACHINE_POLICY_SECTION,
	PRICING_SECTION,
	QUOTA_SECTION,
	SETTLEMENT_SECTION,
	SIGNUP_SECTION,
	VERIFICATION_SECTION,
} from '#lib/features/admin/lib/settings/settings-sections.ts';
import { formatDateTime } from '#lib/utils/format.ts';

const PAGE_SECTIONS: Record<AdminSettingsPage, readonly SettingsSection[]> = {
	[AdminSettingsPage.General]: [
		SIGNUP_SECTION,
		QUOTA_SECTION,
		PRICING_SECTION,
		FUNDING_SECTION,
	],
	[AdminSettingsPage.Marketplace]: [VERIFICATION_SECTION, SETTLEMENT_SECTION],
	[AdminSettingsPage.Network]: [ABUSE_SECTION],
	[AdminSettingsPage.Machines]: [MACHINE_POLICY_SECTION],
	[AdminSettingsPage.Operations]: [],
};

function settingsDescription(settings: Settings): string {
	const updated = `Version ${settings.resourceVersion} · Updated ${formatDateTime(settings.updatedAt)}`;
	return settings.updatedBy ? `${updated} by ${settings.updatedBy}` : updated;
}

function fieldCaption(field: SettingField): string | undefined {
	return field.kind === 'choice' ? undefined : field.hint;
}

const FIELD_LAYOUT: Readonly<Record<SettingField['kind'], SettingsRowLayout>> =
	{
		text: 'stacked',
		choice: 'split',
		quantity: 'inline',
	};

function rowLayout(field: SettingField): SettingsRowLayout {
	return FIELD_LAYOUT[field.kind];
}
</script>

<script lang="ts">
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation, useQueryClient } from '@tanstack/svelte-query';
import { watch } from 'runed';
import { updateSettingsMutationOptions } from '#lib/api/admin/platform-settings.ts';
import SectionCard from '#lib/components/detail/section-card.svelte';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import { firstFieldError } from '#lib/components/form/field-errors.ts';
import { FIELD_WIDTH_CLASS } from '#lib/components/form/field-layout.ts';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import { saveDiscardActions } from '#lib/components/page/header-actions.ts';
import SettingsPage from '#lib/components/settings/settings-page.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import ChipDropdown from '#lib/components/ui/chip/chip-dropdown.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import ChipInputSuffix from '#lib/components/ui/chip/chip-input-suffix.svelte';
import {
	changedSettings,
	settingFormValues,
} from '#lib/features/admin/lib/settings/setting-fields.ts';
import { handleSettingsSaveError } from '#lib/features/admin/lib/settings/settings-save-error.ts';
import { settingFormSchema } from '#lib/features/admin/lib/settings/settings-validators.ts';
import OperationsSection from './operations-section.svelte';
import PlatformRegistriesSection from './platform-registries-section.svelte';
import QuotaTiersSection from './quota-tiers-section.svelte';

interface AdminSettingsFormProps {
	settings: Settings;
	section: AdminSettingsPage;
	query: ViewedQuery;
}

let { settings, section, query }: AdminSettingsFormProps = $props();

const formId = $props.id();
const queryClient = useQueryClient();
const updateSettings = createMutation(() =>
	updateSettingsMutationOptions(queryClient)
);
const pageSections = $derived(PAGE_SECTIONS[section]);
const fields = Object.values(PAGE_SECTIONS).flatMap((sections) =>
	sections.flatMap((section) => section.fields)
);
const initialValues = $derived(settingFormValues(settings, fields));

const form = createAppForm(() => ({
	defaultValues: initialValues,
	validationLogic: revalidateLogic(),
	validators: { onDynamic: settingFormSchema(fields) },
	onSubmit: async ({ value }) => {
		const changes = changedSettings(fields, initialValues, value);
		if (Object.keys(changes).length === 0) return;
		const saved = await submitMutation(() =>
			updateSettings.mutateAsync(
				{ changes, settings },
				{ onError: (error) => handleSettingsSaveError(queryClient, error) }
			)
		);
		if (saved) form.reset(value);
	},
}));

watch(
	() => initialValues,
	(next, previous) => {
		if (!previous) return;
		for (const { name } of fields) {
			const value = next[name];
			if (
				value !== undefined &&
				value !== previous[name] &&
				form.getFieldValue(name) === previous[name]
			) {
				form.setFieldValue(name, value, { dontUpdateMeta: true });
			}
		}
	}
);

const status = form.useSelector((state) => ({
	values: state.values,
	submitting: state.isSubmitting,
}));
const dirty = $derived(
	Object.keys(changedSettings(fields, initialValues, status.current.values))
		.length > 0
);
const actions = $derived(
	saveDiscardActions({
		dirty,
		saving: status.current.submitting,
		onDiscard: () => form.reset(initialValues),
		form: formId,
	})
);
</script>

{#snippet settingControl(setting: SettingField)}
	<form.Field name={setting.name}>
		{#snippet children(field)}
			{const controlId = $derived(`${formId}-${setting.name}`)}
			{const labelId = $derived(`${controlId}-label`)}
			{const previewId = $derived(`${controlId}-preview`)}
			{const fieldError = $derived(firstFieldError(field.state.meta.errors))}
			<SettingsRow
				layout={rowLayout(setting)}
				label={setting.label}
				{labelId}
				description={fieldCaption(setting)}
				error={fieldError}
				for={controlId}
			>
				{#snippet control(id, describedBy)}
					{#if setting.kind === 'choice'}
						<ChipDropdown
							{id}
							fullWidth
							align="start"
							labelledBy={labelId}
							aria-describedby={describedBy}
							options={setting.options}
							bind:value={
								() => String(field.state.value),
								(value) => field.handleChange(value ?? '')
							}
						/>
					{:else if setting.kind === 'quantity'}
						{const preview = $derived(
							settingUnitPreview(setting.unit, String(field.state.value))
						)}
						{#snippet unitSuffix()}
							<ChipInputSuffix>{setting.unit.label}</ChipInputSuffix>
						{/snippet}
						<div
							class={[
								'flex flex-col gap-1.5 text-left',
								FIELD_WIDTH_CLASS.medium,
							]}
						>
							<ChipInput
								{id}
								name={field.name}
								aria-describedby={[describedBy, preview && previewId]
									.filter(Boolean)
									.join(' ') || undefined}
								inputmode="numeric"
								value={String(field.state.value)}
								onblur={field.handleBlur}
								oninput={(event) =>
									field.handleChange(event.currentTarget.value)}
								error={Boolean(fieldError)}
								endAdornment={unitSuffix}
							/>
							{#if preview}
								<p id={previewId} class="text-(--text-muted) text-xs">
									{preview}
								</p>
							{/if}
						</div>
					{:else}
						<ChipInput
							{id}
							aria-describedby={describedBy}
							name={field.name}
							placeholder={setting.placeholder}
							value={String(field.state.value)}
							onblur={field.handleBlur}
							oninput={(event) => field.handleChange(event.currentTarget.value)}
							error={Boolean(fieldError)}
						/>
					{/if}
				{/snippet}
			</SettingsRow>
		{/snippet}
	</form.Field>
{/snippet}

<SettingsPage
	title={ADMIN_SETTINGS_TITLES[section]}
	description={settingsDescription(settings)}
	{actions}
	{query}
	{dirty}
	onDiscard={() => form.reset(initialValues)}
>
	{#if pageSections.length > 0}
		<form
			id={formId}
			novalidate
			class="flex flex-col gap-6"
			onsubmit={formSubmitHandler(form)}
		>
			{#each pageSections as group (group.title)}
				<SectionCard title={group.title} description={group.note}>
					{#each group.fields as setting (setting.name)}
						{@render settingControl(setting)}
					{/each}
				</SectionCard>
			{/each}
		</form>
	{/if}
	{#if section === AdminSettingsPage.General}
		<QuotaTiersSection {settings} />
	{:else if section === AdminSettingsPage.Machines}
		<PlatformRegistriesSection />
	{:else if section === AdminSettingsPage.Operations}
		<OperationsSection {settings} />
	{/if}
</SettingsPage>
