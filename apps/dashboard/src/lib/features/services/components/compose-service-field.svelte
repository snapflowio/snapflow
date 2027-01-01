<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const READING_LABEL = 'Reading the Compose file...';

interface ComposeServiceFieldProps {
	composeId: string;
	hint: string;
}
</script>

<script lang="ts">
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	composeServicesQueryOptions,
	readLatestComposeServicesMutationOptions,
} from '#lib/api/compose.ts';
import { useFieldContext } from '#lib/components/form/form-context.ts';
import SelectField from '#lib/components/form/select-field.svelte';
import IconButton from '#lib/components/ui/icon-button.svelte';
import RefreshCw from '~icons/keyline-icons/refresh-cw-two-tone';

let { composeId, hint }: ComposeServiceFieldProps = $props();

const field = useFieldContext<string | null>();
const query = createQuery(() => composeServicesQueryOptions(composeId));
const latest = createMutation(() =>
	readLatestComposeServicesMutationOptions(composeId)
);
const options = $derived.by(() => {
	const services = (query.data?.services ?? []).map(({ name, image }) => ({
		value: name,
		label: name,
		description: image ?? undefined,
	}));
	const current = field.state.value;
	return !current || services.some(({ value }) => value === current)
		? services
		: [...services, { value: current, label: current }];
});
const message = $derived(query.error?.message ?? hint);
</script>

<div class="flex items-start gap-2">
	<SelectField
		class="min-w-0 flex-1"
		label="Compose service"
		{options}
		placeholder={query.isPending ? READING_LABEL : 'Choose a service'}
		disabled={query.isPending}
		hint={message}
	/>
	<IconButton
		class="mt-7"
		label="Read the latest Compose file"
		icon={RefreshCw}
		disabledReason={latest.isPending || query.isPending
			? READING_LABEL
			: undefined}
		onclick={() => latest.mutate()}
	/>
</div>
