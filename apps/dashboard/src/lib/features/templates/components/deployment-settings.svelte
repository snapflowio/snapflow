<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Template, TemplateDeployment } from '@snapflow/api-client';

const SETTINGS_FORM_ID = 'deployment-settings';
const CHANGE_NOTE =
	'Saving restarts the app with the new settings. Its data and address stay the same.';
const NETWORK_NOTE =
	'Pin a port to a reserved port to keep the same number for good. Changing a port restarts the app.';
const ADVANCED_NOTE =
	'Extra environment variables for the app. Names the template already sets cannot be changed.';
const DELETE_TEXT =
	'The app, its sandbox, ports and address are removed. Its volumes and generated secrets are kept unless you choose otherwise.';
const DELETE_DATA_NOTE =
	'Secrets you entered and licence acceptances are always kept. Deleted data cannot be recovered.';
const DELETE_DATA_DENIED = 'This needs volume and secret delete access.';
const UPGRADE_TEXT =
	'Snapflow backs up the volumes, stops the app gracefully, switches it to the new version and starts it again.';
const ROLLBACK_TEXT =
	'The app is stopped and switched back to the version it ran before the last change. Volumes are not restored.';

interface DeploymentSettingsProps {
	template: Template;
	deployment: TemplateDeployment;
	canWrite: boolean;
	canDelete: boolean;
	canDeleteData: boolean;
}
</script>

<script lang="ts">
import { TEMPLATE_INPUT_MUTABILITY } from '@snapflow/schemas/template/enums/template-input-mutability.enum';
import { formSubmitHandler } from '#lib/components/form/submit.ts';
import PageColumn from '#lib/components/page/page-column.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import SettingsSection from '#lib/components/settings/settings-section.svelte';
import LabeledCheckbox from '#lib/components/ui/checkbox/labeled-checkbox.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipModalConfirm from '#lib/components/ui/chip-modal/chip-modal-confirm.svelte';
import DeploymentCustomDomains from '#lib/features/templates/components/deployment-custom-domains.svelte';
import TemplateEnvControl from '#lib/features/templates/components/template-env-control.svelte';
import TemplateFormCard from '#lib/features/templates/components/template-form-card.svelte';
import TemplateFormSection from '#lib/features/templates/components/template-form-section.svelte';
import TemplateInputControl from '#lib/features/templates/components/template-input-control.svelte';
import TemplatePublicPortControl from '#lib/features/templates/components/template-public-port-control.svelte';
import {
	canChangeDeployment,
	deploymentUpgradeLabel,
} from '#lib/features/templates/lib/template-deployment-phase.ts';
import { templateUserInputs } from '#lib/features/templates/lib/template-input-values.ts';
import { DeploymentSettings } from '#lib/features/templates/state/deployment-settings.svelte.ts';

let {
	template,
	deployment,
	canWrite,
	canDelete,
	canDeleteData,
}: DeploymentSettingsProps = $props();

const settings = new DeploymentSettings(
	() => template,
	() => deployment
);
const form = settings.form;
const inputs = $derived(templateUserInputs(template));
const changeable = $derived(canWrite && canChangeDeployment(deployment));
const upgrade = $derived(deploymentUpgradeLabel(deployment));
</script>

<PageColumn width="settings">
	<form.AppForm>
		<form
			id={SETTINGS_FORM_ID}
			class="flex w-full flex-col"
			novalidate
			onsubmit={formSubmitHandler(form)}
		>
			<TemplateFormCard>
				<TemplateFormSection title="General" description={CHANGE_NOTE}>
					<form.AppField name="name">
						{#snippet children(field)}
							<field.TextField
								label="Name"
								autocomplete="off"
								disabled={!canWrite}
							/>
						{/snippet}
					</form.AppField>
					{#each inputs as input (input.name)}
						<form.AppField name={`inputs.${input.name}`}>
							{#snippet children()}
								<TemplateInputControl
									{input}
									updating
									disabled={!changeable ||
										input.mutability === TEMPLATE_INPUT_MUTABILITY.IMMUTABLE}
								/>
							{/snippet}
						</form.AppField>
					{/each}
				</TemplateFormSection>
				{#if settings.publicPortTargets.length > 0}
					<TemplateFormSection title="Network" description={NETWORK_NOTE}>
						{#each settings.publicPortTargets as target (target.exposure.name)}
							<form.AppField name={`publicPorts.${target.exposure.name}`}>
								{#snippet children()}
									<TemplatePublicPortControl
										{template}
										{target}
										disabled={!changeable}
									/>
								{/snippet}
							</form.AppField>
						{/each}
					</TemplateFormSection>
				{/if}
				<TemplateFormSection title="Advanced" description={ADVANCED_NOTE}>
					{#key settings.formRevision}
						<form.AppField name="env">
							{#snippet children()}
								<TemplateEnvControl disabled={!changeable} />
							{/snippet}
						</form.AppField>
						<form.AppField name="secretEnv">
							{#snippet children()}
								<TemplateEnvControl secret updating disabled={!changeable} />
							{/snippet}
						</form.AppField>
					{/key}
				</TemplateFormSection>
				{#snippet footer()}
					{#if settings.dirty}
						<Chip variant="secondary" onclick={settings.discard}>Discard</Chip>
					{/if}
					<form.SubmitButton
						form={SETTINGS_FORM_ID}
						disabled={!canWrite || !settings.dirty}
					>
						Save
					</form.SubmitButton>
				{/snippet}
			</TemplateFormCard>
		</form>
	</form.AppForm>

	<DeploymentCustomDomains {template} {deployment} {canWrite} />

	<SettingsSection title="Version">
		<SettingsRow
			label="Running"
			description={upgrade ? undefined : 'This is the newest version.'}
		>
			{#snippet control()}
				<span class="font-mono text-(--text-primary) text-xs">
					{deployment.versionKey}
				</span>
			{/snippet}
		</SettingsRow>
		{#if upgrade}
			<SettingsRow
				label={upgrade}
				description={`To ${deployment.deployableVersionKey}. The volumes are backed up first.`}
			>
				{#snippet control()}
					<Chip
						variant="primary"
						disabled={!changeable}
						onclick={() => settings.confirm('upgrade')}
					>
						Upgrade
					</Chip>
				{/snippet}
			</SettingsRow>
		{/if}
		{#if deployment.previousVersionKey}
			<SettingsRow
				label="Roll back"
				description={`Return to ${deployment.previousVersionKey}.`}
			>
				{#snippet control()}
					<Chip
						variant="secondary"
						disabled={!changeable}
						onclick={() => settings.confirm('rollback')}
					>
						Roll back
					</Chip>
				{/snippet}
			</SettingsRow>
		{/if}
	</SettingsSection>

	{#if canDelete}
		<SettingsSection title="Danger zone">
			<SettingsRow label="Delete deployment" description={DELETE_TEXT}>
				{#snippet control()}
					<Chip
						variant="destructive-secondary"
						onclick={() => settings.confirm('delete')}
					>
						Delete
					</Chip>
				{/snippet}
			</SettingsRow>
		</SettingsSection>
	{/if}
</PageColumn>

<ChipModalConfirm
	open={settings.confirming === 'upgrade'}
	onOpenChange={settings.confirmOpenChange}
	onsubmit={settings.upgrade}
	title={upgrade ?? 'Upgrade'}
	text={UPGRADE_TEXT}
	pending={settings.upgrading}
>
	{#each settings.requiredLicences as licence (licence.id)}
		<LabeledCheckbox
			checked={settings.acceptedLicences.has(licence.id)}
			onCheckedChange={(accepted) =>
				settings.setLicenceAccepted(licence.id, accepted)}
		>
			{licence.acceptance.statement}
		</LabeledCheckbox>
	{/each}
	{#snippet confirm()}
		<Chip
			type="submit"
			variant="primary"
			loading={settings.upgrading}
			disabled={!settings.licencesAccepted}
		>
			Upgrade
		</Chip>
	{/snippet}
</ChipModalConfirm>

<ChipModalConfirm
	open={settings.confirming === 'rollback'}
	onOpenChange={settings.confirmOpenChange}
	onsubmit={settings.rollback}
	title="Roll back"
	text={ROLLBACK_TEXT}
	pending={settings.rollingBack}
>
	{#snippet confirm()}
		<Chip type="submit" variant="primary" loading={settings.rollingBack}>
			Roll back
		</Chip>
	{/snippet}
</ChipModalConfirm>

<ChipModalConfirm
	open={settings.confirming === 'delete'}
	onOpenChange={settings.confirmOpenChange}
	onsubmit={settings.remove}
	title={`Delete ${deployment.name}`}
	text={DELETE_TEXT}
	friction="type-name"
	confirmName={deployment.name}
	pending={settings.deleting}
>
	<LabeledCheckbox
		bind:checked={settings.deleteData}
		disabled={!canDeleteData}
		description={canDeleteData ? DELETE_DATA_NOTE : DELETE_DATA_DENIED}
	>
		Also delete its volumes and generated secrets
	</LabeledCheckbox>
	{#snippet confirm(ready)}
		<Chip
			type="submit"
			variant="destructive"
			loading={settings.deleting}
			disabled={!ready}
		>
			Delete
		</Chip>
	{/snippet}
</ChipModalConfirm>
