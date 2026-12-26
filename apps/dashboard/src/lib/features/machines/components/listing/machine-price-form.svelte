<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { CreatePriceCard, HostMachine } from '@snapflow/api-client';
import { createQuery } from '@tanstack/svelte-query';
import { machineMarketQueryOptions } from '#lib/api/listings.ts';
import QueryFeedbackState from '#lib/components/feedback/query-feedback-state.svelte';
import RefreshNotice from '#lib/components/feedback/refresh-notice.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import ModalFooter, {
	ModalFooterFocus,
} from '#lib/components/ui/modal/modal-footer.svelte';
import MachinePriceEditor from './machine-price-editor.svelte';

interface MachinePriceFormProps {
	machine: HostMachine;
	reviewing?: CreatePriceCard | null;
}

let { machine, reviewing = $bindable(null) }: MachinePriceFormProps = $props();

const marketQuery = createQuery(() =>
	machineMarketQueryOptions(machine.machineId)
);
</script>

{#if marketQuery.data}
	{#if marketQuery.isError}
		<RefreshNotice
			class="px-4 pt-3"
			message="Could not refresh the market rates. They may be out of date."
			retrying={marketQuery.isFetching}
			onRetry={marketQuery.refetch}
		/>
	{/if}
	<MachinePriceEditor {machine} market={marketQuery.data} bind:reviewing />
{:else}
	<ModalBody>
		<QueryFeedbackState
			query={marketQuery}
			errorMessage="Couldn't load market rates"
			loadingMessage="Loading market rates"
			variant="inline"
		/>
	</ModalBody>
	<ModalFooter focus={ModalFooterFocus.Cancel} />
{/if}
