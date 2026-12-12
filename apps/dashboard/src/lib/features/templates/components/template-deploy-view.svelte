<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Template } from '@snapflow/api-client';

const DEPLOY_FORM_ID = 'deploy-template';
const NETWORK_NOTE =
	'Players and clients connect on these ports. Pin one to a reserved port to keep the same number for good.';
const ADVANCED_NOTE =
	'Extra environment variables for the app. Names the template already sets cannot be changed.';

interface TemplateDeployViewProps {
	template: Template;
}
</script>

<script lang="ts">
import Rocket from '@lucide/svelte/icons/rocket';
import { formSubmitHandler } from '#lib/components/form/submit.ts';
import PageColumn from '#lib/components/page/page-column.svelte';
import { PAGE_TITLE_CLASS } from '#lib/components/page/page-layout.ts';
import Notice from '#lib/components/ui/notice.svelte';
import DetailDisclosure from '#lib/features/machines/components/detail/detail-disclosure.svelte';
import SandboxQuoteSummary from '#lib/features/sandboxes/components/create/sandbox-quote-summary.svelte';
import TemplateAbout from '#lib/features/templates/components/template-about.svelte';
import TemplateEnvControl from '#lib/features/templates/components/template-env-control.svelte';
import TemplateFinePrint from '#lib/features/templates/components/template-fine-print.svelte';
import TemplateFormCard from '#lib/features/templates/components/template-form-card.svelte';
import TemplateFormSection from '#lib/features/templates/components/template-form-section.svelte';
import TemplateIcon from '#lib/features/templates/components/template-icon.svelte';
import TemplateInputControl from '#lib/features/templates/components/template-input-control.svelte';
import TemplateLicenceField from '#lib/features/templates/components/template-licence-field.svelte';
import TemplatePanelSection from '#lib/features/templates/components/template-panel-section.svelte';
import TemplatePlacementFields from '#lib/features/templates/components/template-placement-fields.svelte';
import TemplatePublicPortControl from '#lib/features/templates/components/template-public-port-control.svelte';
import TemplateResourceFields from '#lib/features/templates/components/template-resource-fields.svelte';
import {
	TEMPLATE_OWNERS_NOTICE,
	templateUnavailableDetail,
	templateUnavailableLabel,
} from '#lib/features/templates/lib/template-catalog.ts';
import { templateUserInputs } from '#lib/features/templates/lib/template-input-values.ts';
import {
	optionalTemplateLicences,
	requiredTemplateLicences,
} from '#lib/features/templates/lib/template-licences.ts';
import { TemplateDeploy } from '#lib/features/templates/state/template-deploy.svelte.ts';
import { resolve } from '$app/paths';
import { page } from '$app/state';

let { template }: TemplateDeployViewProps = $props();

const deploy = new TemplateDeploy(
	() => template,
	() => page.url.searchParams
);
const form = deploy.form;
const inputs = $derived(templateUserInputs(template));
const mainInputs = $derived(inputs.filter((input) => !input.advanced));
const advancedInputs = $derived(inputs.filter((input) => input.advanced));
const requiredLicences = $derived(requiredTemplateLicences(template));
const otherLicences = $derived(optionalTemplateLicences(template));
const unavailable = $derived(templateUnavailableLabel(template));
const disabled = $derived(!deploy.canWrite || unavailable !== null);
</script>

{#snippet heading()}
	<div class="flex min-w-0 flex-col gap-y-4">
		<div class="flex min-w-0 items-center gap-x-4">
			<TemplateIcon {template} size="xl" />
			<div class="flex min-w-0 flex-col gap-y-1">
				<h1 class={PAGE_TITLE_CLASS}>{template.presentation.name}</h1>
				<p class="text-pretty text-(--text-muted) text-base">
					{template.presentation.tagline}
				</p>
			</div>
		</div>
		{#if template.presentation.legalNotice}
			<TemplateFinePrint text={template.presentation.legalNotice} />
		{/if}
	</div>
{/snippet}

{#snippet inputFields(list: typeof inputs)}
	{#each list as input (input.name)}
		<form.AppField name={`inputs.${input.name}`}>
			{#snippet children()}
				<TemplateInputControl {input} {disabled} />
			{/snippet}
		</form.AppField>
	{/each}
{/snippet}

<PageColumn
	back={{ label: 'Templates', href: resolve('/(app)/(dashboard)/templates') }}
	leading={heading}
	class="gap-y-12"
>
	<form.AppForm>
		<div
			class="grid w-full grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_24rem]"
		>
			<form
				id={DEPLOY_FORM_ID}
				class="flex min-w-0 flex-col gap-6"
				novalidate
				onsubmit={formSubmitHandler(form)}
			>
				{#if unavailable}
					<Notice
						tone="warning"
						title={unavailable}
						info={templateUnavailableDetail(template) ?? undefined}
					/>
				{:else if !deploy.canWrite}
					<Notice title={deploy.disabledReason ?? ''} />
				{/if}

				<TemplateFormCard>
					<TemplateFormSection
						title="Configuration"
						description="Name the deployment and set up the app."
					>
						<form.AppField name="name">
							{#snippet children(field)}
								<field.TextField
									label="Name"
									hint="Shown in your dashboard. The address is derived from it."
									autocomplete="off"
									{disabled}
								/>
							{/snippet}
						</form.AppField>
						{@render inputFields(mainInputs)}
						{#if advancedInputs.length > 0}
							<DetailDisclosure
								showLabel="Show advanced settings"
								hideLabel="Hide advanced settings"
							>
								<div class="flex flex-col gap-6 pt-2">
									{@render inputFields(advancedInputs)}
								</div>
							</DetailDisclosure>
						{/if}
					</TemplateFormSection>

					<TemplateFormSection
						title="Resources"
						description="Recommended sizes are filled in. You can go up, or down to the minimum."
					>
						<TemplateResourceFields
							{form}
							{template}
							floors={deploy.floors}
							{disabled}
						/>
					</TemplateFormSection>

					<TemplateFormSection
						title="Placement"
						description="Where the app runs. Leave it empty to use the nearest machine."
					>
						<TemplatePlacementFields
							{form}
							locationOptions={deploy.locationOptions}
							callerLocation={deploy.callerLocation}
							{disabled}
						/>
					</TemplateFormSection>

					{#if deploy.publicPortTargets.length > 0}
						<TemplateFormSection title="Network" description={NETWORK_NOTE}>
							{#each deploy.publicPortTargets as target (target.exposure.name)}
								<form.AppField name={`publicPorts.${target.exposure.name}`}>
									{#snippet children()}
										<TemplatePublicPortControl {template} {target} {disabled} />
									{/snippet}
								</form.AppField>
							{/each}
						</TemplateFormSection>
					{/if}

					<TemplateFormSection title="Advanced" description={ADVANCED_NOTE}>
						<form.AppField name="env">
							{#snippet children()}
								<TemplateEnvControl {disabled} />
							{/snippet}
						</form.AppField>
						<form.AppField name="secretEnv">
							{#snippet children()}
								<TemplateEnvControl secret {disabled} />
							{/snippet}
						</form.AppField>
					</TemplateFormSection>

					{#if requiredLicences.length > 0}
						<TemplateFormSection
							title="Licences"
							description="This app comes with terms you need to accept before it can run."
						>
							{#each requiredLicences as licence (licence.id)}
								<form.AppField name={`licences.${licence.id}`}>
									{#snippet children()}
										<TemplateLicenceField {licence} {disabled} />
									{/snippet}
								</form.AppField>
							{/each}
						</TemplateFormSection>
					{/if}
				</TemplateFormCard>
			</form>

			<aside
				aria-label={template.presentation.name}
				class="flex min-w-0 flex-col divide-y divide-border overflow-hidden rounded-2xl border border-border lg:sticky lg:top-8"
			>
				<TemplatePanelSection>
					{#if !disabled}
						<SandboxQuoteSummary quote={deploy.sandboxQuote} />
					{/if}
					<form.SubmitButton
						form={DEPLOY_FORM_ID}
						leftIcon={Rocket}
						fullWidth
						{disabled}
					>
						Deploy
					</form.SubmitButton>
				</TemplatePanelSection>
				<TemplateAbout {template} licences={otherLicences} />
			</aside>
		</div>
	</form.AppForm>
	<TemplateFinePrint text={TEMPLATE_OWNERS_NOTICE} />
</PageColumn>
