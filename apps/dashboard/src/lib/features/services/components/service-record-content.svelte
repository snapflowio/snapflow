<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" generics="TRecord extends Service">
import type { Service } from '@snapflow/api-client';
import type { Snippet } from 'svelte';
import QueryView from '#lib/components/feedback/query-view.svelte';
import type { ServiceRecordDetail } from '#lib/features/services/lib/service-record.ts';

interface ServiceRecordContentProps {
	detail: ServiceRecordDetail<TRecord>;
	children: Snippet<[TRecord]>;
}

let { detail, children }: ServiceRecordContentProps = $props();
</script>

<QueryView
	query={detail.query}
	errorMessage={`Couldn't load the ${detail.noun}`}
	loadingMessage={`Loading the ${detail.noun}`}
	{children}
/>
