<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import * as z from 'zod';
import {
	domainAllowListSchema,
	networkAllowListSchema,
} from '#lib/features/sandboxes/lib/sandbox-network-policy.ts';

const networkPolicySchema = z.object({
	blockAll: z.boolean(),
	cidrAllowList: networkAllowListSchema,
	domainAllowList: domainAllowListSchema,
});

const OUTBOUND_INFO =
	'Platform destinations stay reachable. Blocking everything clears both allow lists.';
const RESTRICTED_INFO =
	'Your organization limits outbound access, so a sandbox cannot change it.';
</script>

<script lang="ts">
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import { organizationLimitsQueryOptions } from '#lib/api/organizations/limits.ts';
import { sandboxNetworkPolicyMutationOptions } from '#lib/api/sandboxes/sandbox-lifecycle.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import FormCard from '#lib/components/form/form-card.svelte';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import SandboxPageFrame from '#lib/features/sandboxes/components/sandbox-page-frame.svelte';
import { SandboxPage } from '#lib/features/sandboxes/lib/sandbox-routes.ts';
import { networkPolicyBlockedReason } from '#lib/features/sandboxes/lib/sandbox-state.ts';
import { getSandboxDetail } from '#lib/features/sandboxes/state/sandbox-detail.svelte.ts';

const detail = getSandboxDetail();
const updatePolicy = createMutation(() =>
	sandboxNetworkPolicyMutationOptions(detail.sandbox.id)
);
const limitsQuery = createQuery(() => organizationLimitsQueryOptions());
const blockedReason = $derived.by(() => {
	if (limitsQuery.data?.sandboxLimitedNetworkEgress) return RESTRICTED_INFO;
	return detail.canWrite ? networkPolicyBlockedReason(detail.sandbox) : null;
});

const form = createAppForm(() => ({
	defaultValues: {
		blockAll: detail.sandbox.networkBlockAll,
		cidrAllowList: detail.sandbox.networkAllowList ?? '',
		domainAllowList: detail.sandbox.domainAllowList ?? '',
	},
	validationLogic: revalidateLogic(),
	validators: { onDynamic: networkPolicySchema },
	onSubmit: async ({ value, formApi }) => {
		const saved = await submitMutation(() =>
			updatePolicy.mutateAsync({
				networkBlockAll: value.blockAll,
				networkAllowList: value.cidrAllowList.trim(),
				domainAllowList: value.domainAllowList.trim(),
			})
		);
		if (saved) formApi.reset(value);
	},
}));
const blocksAll = form.useSelector((state) => state.values.blockAll);

function clearAllowListsWhenBlocked({ value }: { value: boolean }): void {
	if (!value) return;
	form.setFieldValue('cidrAllowList', '');
	form.setFieldValue('domainAllowList', '');
}
</script>

<SandboxPageFrame page={SandboxPage.OutboundAccess}>
	<form.AppForm>
		<FormCard
			title="Outbound policy"
			description={OUTBOUND_INFO}
			footerNote={blockedReason ?? undefined}
			canSave={detail.canWrite && blockedReason === null}
			onsubmit={formSubmitHandler(form)}
		>
			<SettingsRows>
				<form.AppField
					name="blockAll"
					listeners={{
						onChange: clearAllowListsWhenBlocked,
						onMount: clearAllowListsWhenBlocked,
					}}
				>
					{#snippet children(field)}
						<field.SwitchField label="Block all outbound access" />
					{/snippet}
				</form.AppField>
				<form.AppField name="cidrAllowList">
					{#snippet children(field)}
						<field.TextField
							disabled={blocksAll.current}
							label="CIDR allow list (optional)"
							monospace
							placeholder="10.0.0.0/8, 192.168.0.0/16"
						/>
					{/snippet}
				</form.AppField>
				<form.AppField name="domainAllowList">
					{#snippet children(field)}
						<field.TextField
							disabled={blocksAll.current}
							label="Domain allow list (optional)"
							monospace
							placeholder="registry.npmjs.org, github.com"
						/>
					{/snippet}
				</form.AppField>
			</SettingsRows>
		</FormCard>
	</form.AppForm>
</SandboxPageFrame>
