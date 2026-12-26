<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type {
	OrganizationLimits,
	OrganizationUsageOverview,
	Snapshot,
} from '@snapflow/api-client';
import type { CreateQueryResult } from '@tanstack/svelte-query';
import type { ModalResult } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import type {
	SANDBOX_CREATED,
	SandboxCreationSetup,
} from '#lib/features/sandboxes/state/sandbox-creation.svelte.ts';

interface CreateSandboxModalProps
	extends SandboxCreationSetup,
		ModalResult<typeof SANDBOX_CREATED> {
	limitsQuery: CreateQueryResult<OrganizationLimits, Error>;
	snapshotsQuery: CreateQueryResult<Snapshot[], Error>;
	usageQuery: CreateQueryResult<OrganizationUsageOverview, Error>;
}

const TITLE = 'New sandbox';
</script>

<script lang="ts">
import QueryFeedbackState from '#lib/components/feedback/query-feedback-state.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import { SANDBOX_WRITE_PERMISSION_REASON } from '#lib/features/sandboxes/lib/sandbox-state.ts';
import CreateSandboxFlow from './create-sandbox-flow.svelte';

let {
	limitsQuery,
	snapshotsQuery,
	usageQuery,
	...setup
}: CreateSandboxModalProps = $props();

const permission = getOrganizationPermission();
const permissionPending = $derived(permission.isPending);
const canWrite = $derived(permission.can({ sandboxes: ['write'] }));
const presetPending = $derived(
	setup.presetSnapshot !== null && snapshotsQuery.isPending
);
</script>

{#if limitsQuery.data && !permissionPending && !presetPending && canWrite}
	<CreateSandboxFlow
		{...setup}
		limits={limitsQuery.data}
		snapshots={snapshotsQuery.data ?? []}
		usage={usageQuery.data}
	/>
{:else}
	<ModalHeader>{TITLE}</ModalHeader>
	<ModalBody>
		{#if !permissionPending && !canWrite}
			<Notice tone="warning" title={SANDBOX_WRITE_PERMISSION_REASON} />
		{:else}
			<QueryFeedbackState
				query={limitsQuery}
				errorMessage="Organization limits couldn't load"
				loadingMessage="Loading limits"
			/>
		{/if}
	</ModalBody>
	<ModalFooter />
{/if}
