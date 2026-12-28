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
	AdminOrganization,
	OrganizationLimits,
} from '@snapflow/api-client';
import { createMutation } from '@tanstack/svelte-query';
import { updateOrganizationLimitsMutationOptions } from '#lib/api/admin/organizations.ts';
import SectionCard from '#lib/components/detail/section-card.svelte';
import type { ViewedQuery } from '#lib/components/feedback/query-view.svelte';
import { saveDiscardActions } from '#lib/components/page/header-actions.ts';
import { useUnsavedChanges } from '#lib/components/settings/unsaved-changes.svelte.ts';
import { createQuantityForm } from '#lib/features/admin/lib/forms/quantity-form.svelte.ts';
import {
	ORGANIZATION_LIMIT_FIELDS,
	ORGANIZATION_RATE_LIMIT_FIELDS,
	ORGANIZATION_STORAGE_FIELDS,
} from '#lib/features/admin/lib/forms/quota-fields.ts';
import { OrganizationPage } from '#lib/features/admin/lib/organization-navigation.ts';
import OrganizationEgressTierCard from './organization-egress-tier-card.svelte';
import OrganizationPageFrame from './organization-page-frame.svelte';
import QuantityFields from './quantity-fields.svelte';

interface OrganizationLimitsEditorProps {
	organization: AdminOrganization;
	limits: OrganizationLimits;
	query: ViewedQuery;
}

let { organization, limits, query }: OrganizationLimitsEditorProps = $props();

const formId = $props.id();
const rateLimitsFormId = `${formId}-rate-limits`;
const updateLimits = createMutation(() =>
	updateOrganizationLimitsMutationOptions(organization.id)
);
const quantityForm = createQuantityForm({
	requiredFields: ORGANIZATION_LIMIT_FIELDS,
	optionalFields: [
		...ORGANIZATION_STORAGE_FIELDS,
		...ORGANIZATION_RATE_LIMIT_FIELDS,
	],
	initialValues: () => limits,
	onSubmit: ({ changed }) => updateLimits.mutateAsync(changed),
});
const status = quantityForm.form.useSelector((state) => ({
	dirty: !state.isDefaultValue,
	submitting: state.isSubmitting,
}));
const actions = $derived(
	saveDiscardActions({
		dirty: status.current.dirty,
		saving: status.current.submitting,
		onDiscard: () => quantityForm.form.reset(),
		form: formId,
	})
);

useUnsavedChanges(() => ({
	dirty: status.current.dirty,
	discard: () => quantityForm.form.reset(),
}));
</script>

<OrganizationPageFrame
	page={OrganizationPage.Limits}
	{organization}
	{actions}
	{query}
>
	<SectionCard
		body="flush"
		title="Sandbox limits"
		description="Applies to sandboxes and storage the organization creates after saving."
	>
		<QuantityFields
			id={formId}
			{quantityForm}
			fields={[...ORGANIZATION_LIMIT_FIELDS, ...ORGANIZATION_STORAGE_FIELDS]}
		/>
	</SectionCard>
	<SectionCard
		body="flush"
		title="Rate limits"
		description="Requests the organization may make per window. Leave a field empty for the platform default."
	>
		<QuantityFields
			id={rateLimitsFormId}
			{quantityForm}
			fields={ORGANIZATION_RATE_LIMIT_FIELDS}
		/>
	</SectionCard>
	<OrganizationEgressTierCard organizationId={organization.id} />
</OrganizationPageFrame>
