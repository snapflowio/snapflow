<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ServiceListItem } from '@snapflow/api-client';
import { ServiceBulkAction } from '#lib/api/services/services.ts';

interface ChangeServicesModalProps {
	action: ServiceBulkAction;
	environmentId: string;
	services: readonly ServiceListItem[];
	onChanged: (failedIds: readonly string[]) => void;
}

const CLOSE_LABEL = 'Close';

const ACTION_COPY = {
	[ServiceBulkAction.Deploy]: {
		verb: 'Deploy',
		done: 'queued for deployment',
		description:
			'Each service deploys its saved source and settings. Running ones keep serving until the new version is ready.',
	},
	[ServiceBulkAction.Start]: {
		verb: 'Start',
		done: 'started',
		description:
			'Running services stay as they are. A service needs a successful deployment to start.',
	},
	[ServiceBulkAction.Stop]: {
		verb: 'Stop',
		done: 'stopped',
		description:
			'They stop answering requests until you start them again. Data volumes are kept.',
	},
} as const;
</script>

<script lang="ts">
import { createMutation } from '@tanstack/svelte-query';
import { changeServicesMutationOptions } from '#lib/api/services/services.ts';
import IconTile from '#lib/components/ui/avatar/icon-tile.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import { toast } from '#lib/components/ui/toast/toasts.svelte.ts';
import ServiceStateBadge from '#lib/features/services/components/service-state-badge.svelte';
import { serviceTile } from '#lib/features/services/lib/service-kind.ts';
import { pluralize } from '#lib/utils/text.ts';
import CircleCheck from '~icons/keyline-icons/circle-check-two-tone';
import CircleX from '~icons/keyline-icons/circle-x-two-tone';

let { action, environmentId, services, onChanged }: ChangeServicesModalProps =
	$props();

const modal = useModal();

const change = createMutation(() => changeServicesMutationOptions());
const copy = $derived(ACTION_COPY[action]);
const title = $derived(
	`${copy.verb} ${services.length === 1 ? 'service' : pluralize(services.length, 'service')}`
);
const outcomes = $derived(
	new Map(change.data?.map(({ service, error }) => [service.id, error]))
);
const failedIds = $derived(
	[...outcomes].filter(([, error]) => error !== null).map(([id]) => id)
);

async function submit(): Promise<void> {
	if (change.data) return;
	const results = await modal.run(
		() => change.mutateAsync({ action, environmentId, services }),
		null
	);
	if (!results) return;
	const failed = results.flatMap(({ service, error }) =>
		error === null ? [] : [service.id]
	);
	onChanged(failed);
	if (failed.length > 0) return;
	toast.success(`${pluralize(results.length, 'service')} ${copy.done}`);
	modal.settle();
}
</script>

<ModalHeader>{title}</ModalHeader>
<ModalBody>
	{#if failedIds.length > 0}
		<Notice
			tone="error"
			title={`${failedIds.length} of ${pluralize(services.length, 'service')} failed`}
			description="The failed ones stay selected so you can try again."
		/>
	{:else}
		<p class="text-pretty text-(--text-muted) text-sm">{copy.description}</p>
	{/if}
	<ul
		class="rows-inset flex max-h-80 flex-col overflow-y-auto surface-card rounded-xl [--card-padding:--spacing(4)]"
	>
		{#each services as service (service.id)}
			{const failure = $derived(outcomes.get(service.id))}
			<li class="flex min-w-0 items-start gap-3 px-4 py-2.5 text-sm">
				<IconTile size="sm" {...serviceTile(service)} />
				<div class="flex min-w-0 flex-1 flex-col gap-0.5 self-center">
					<span class="truncate font-medium">{service.name}</span>
					{#if failure}
						<span class="text-pretty text-(--text-error) text-xs">
							{failure}
						</span>
					{/if}
				</div>
				<span class="flex h-8 shrink-0 items-center">
					{#if failure === undefined}
						<ServiceStateBadge {service} />
					{:else if failure === null}
						<CircleCheck
							class="size-4 text-(--success)"
							role="img"
							aria-hidden={false}
							aria-label="Succeeded"
						/>
					{:else}
						<CircleX
							class="size-4 text-(--text-error)"
							role="img"
							aria-hidden={false}
							aria-label="Failed"
						/>
					{/if}
				</span>
			</li>
		{/each}
	</ul>
</ModalBody>
<ModalFooter cancel={failedIds.length === 0}>
	{#snippet primary()}
		<Chip
			variant="primary"
			loading={modal.pending}
			onclick={() => {
				if (failedIds.length > 0) modal.settle();
				else void submit();
			}}
		>
			{failedIds.length > 0 ? CLOSE_LABEL : copy.verb}
		</Chip>
	{/snippet}
</ModalFooter>
