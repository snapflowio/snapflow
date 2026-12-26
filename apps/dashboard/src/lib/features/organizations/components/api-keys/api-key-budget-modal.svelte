<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import {
	type ApiKeyListItem,
	apiKeyBudgetQueryOptions,
} from '#lib/api/organizations/api-keys.ts';
import QueryFeedbackState from '#lib/components/feedback/query-feedback-state.svelte';
import RefreshNotice from '#lib/components/feedback/refresh-notice.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import ApiKeyBudgetForm from './api-key-budget-form.svelte';

interface ApiKeyBudgetModalProps {
	apiKey: ApiKeyListItem;
	canEdit: boolean;
}

let { apiKey, canEdit }: ApiKeyBudgetModalProps = $props();

const budget = createQuery(() => apiKeyBudgetQueryOptions(apiKey.id));
</script>

<ModalHeader>{`Budget · ${apiKey.name ?? apiKey.id}`}</ModalHeader>
{#if budget.data}
	{#if budget.isError}
		<RefreshNotice
			class="px-6 pt-3"
			retrying={budget.isFetching}
			onRetry={budget.refetch}
		/>
	{/if}
	<ApiKeyBudgetForm budget={budget.data} {canEdit} />
{:else}
	<ModalBody>
		<QueryFeedbackState
			query={budget}
			loadingMessage="Loading the budget"
			errorMessage="Couldn't load the budget"
		/>
	</ModalBody>
{/if}
