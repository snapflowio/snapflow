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
	OrganizationQuota,
} from '@snapflow/api-client';
import { createMutation } from '@tanstack/svelte-query';
import {
	removeOrganizationQuotaMutationOptions,
	saveOrganizationQuotaMutationOptions,
} from '#lib/api/admin/organizations.ts';
import SectionCard from '#lib/components/detail/section-card.svelte';
import type { ViewedQuery } from '#lib/components/feedback/query-view.svelte';
import {
	type HeaderAction,
	saveDiscardActions,
} from '#lib/components/page/header-actions.ts';
import { useUnsavedChanges } from '#lib/components/settings/unsaved-changes.svelte.ts';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import { createQuantityForm } from '#lib/features/admin/lib/forms/quantity-form.svelte.ts';
import {
	QUOTA_LIMIT_FIELDS,
	QUOTA_TOTAL_FIELDS,
} from '#lib/features/admin/lib/forms/quota-fields.ts';
import { OrganizationPage } from '#lib/features/admin/lib/organization-navigation.ts';
import OrganizationPageFrame from './organization-page-frame.svelte';
import QuantityFields from './quantity-fields.svelte';

interface OrganizationQuotaEditorProps {
	organization: AdminOrganization;
	quota: OrganizationQuota | null;
	query: ViewedQuery;
}

let { organization, quota, query }: OrganizationQuotaEditorProps = $props();

const formId = $props.id();
const save = createMutation(() =>
	saveOrganizationQuotaMutationOptions(organization.id)
);
const remove = createMutation(() =>
	removeOrganizationQuotaMutationOptions(organization.id)
);
const quantityForm = createQuantityForm({
	requiredFields: QUOTA_TOTAL_FIELDS,
	optionalFields: QUOTA_LIMIT_FIELDS,
	initialValues: () => quota ?? {},
	onSubmit: ({ values, changed }) =>
		save.mutateAsync(quota === null ? { create: values } : { update: changed }),
});
const status = quantityForm.form.useSelector((state) => ({
	dirty: !state.isDefaultValue,
	submitting: state.isSubmitting,
}));

const actions: HeaderAction[] = $derived([
	{
		id: 'delete',
		kind: 'delete',
		label: 'Remove quota',
		onSelect: confirmRemove,
		visible: quota !== null,
	},
	...saveDiscardActions({
		dirty: status.current.dirty,
		saving: status.current.submitting,
		onDiscard: () => quantityForm.form.reset(),
		form: formId,
	}),
]);

function confirmRemove(): void {
	void confirm({
		title: 'Remove quota',
		text: [
			'Are you sure you want to remove the quota? ',
			{
				text: 'The organization cannot create sandboxes on marketplace machines until a new quota is set.',
				error: true,
			},
		],
		confirmLabel: 'Remove quota',
		tone: ConfirmTone.Danger,
		action: () => remove.mutateAsync(),
	});
}

useUnsavedChanges(() => ({
	dirty: status.current.dirty,
	discard: () => quantityForm.form.reset(),
}));
</script>

<OrganizationPageFrame
	page={OrganizationPage.Quotas}
	{organization}
	{actions}
	{query}
>
	<SectionCard
		body="flush"
		title="Marketplace quota"
		description="Totals and per-workload limits for workloads on marketplace machines. A value above the quota tier of the organization raises it; a lower or empty value leaves the tier as it is."
	>
		<QuantityFields id={formId} {quantityForm} />
	</SectionCard>
</OrganizationPageFrame>
