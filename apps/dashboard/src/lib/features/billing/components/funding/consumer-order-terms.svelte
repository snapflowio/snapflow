<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { IMMEDIATE_PERFORMANCE_REQUEST_TEXT } from '@snapflow/schemas/billing/constants/consumer-statements.constants';
import { WITHDRAWAL_PERIOD_DAYS } from '@snapflow/schemas/billing/constants/customer-type.constants';
import { getWebsiteLinks } from '#lib/api/public-config.ts';
import LabeledCheckbox from '#lib/components/ui/checkbox/labeled-checkbox.svelte';
import LegalLink from '#lib/features/legal/components/legal-link.svelte';

interface ConsumerOrderTermsProps {
	requested: boolean;
	needsRequest: boolean;
	disabled?: boolean;
}

let {
	requested = $bindable(false),
	needsRequest,
	disabled,
}: ConsumerOrderTermsProps = $props();

const { consumerInformationHref, termsHref, cancelHref } = getWebsiteLinks();
</script>

<div class="flex flex-col gap-3">
	{#if needsRequest}
		<p class="text-(--text-secondary) text-sm">
			You have {WITHDRAWAL_PERIOD_DAYS} days to withdraw from the contract.
			Snapflow starts the service as soon as you fund your balance or deploy, so
			we need your request to start now.
		</p>
		<LabeledCheckbox bind:checked={requested} {disabled}>
			{IMMEDIATE_PERFORMANCE_REQUEST_TEXT}
		</LabeledCheckbox>
	{/if}
	<p class="flex flex-wrap gap-4 text-(--text-secondary) text-sm">
		<LegalLink href={termsHref}>Terms of Service</LegalLink>
		<LegalLink href={consumerInformationHref}>Consumer information</LegalLink>
		<LegalLink href={cancelHref}>Withdraw or cancel</LegalLink>
	</p>
</div>
