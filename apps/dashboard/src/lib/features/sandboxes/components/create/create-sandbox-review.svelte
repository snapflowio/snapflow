<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { SandboxCreation } from '#lib/features/sandboxes/state/sandbox-creation.svelte.ts';

const GENERATED_NAME_LABEL = 'Generated';
const DETAIL_SEPARATOR = ' · ';
</script>

<script lang="ts">
import { gpuCardName } from '@snapflow/schemas/gpu/utils/gpu-catalog.util';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import ModalReviewSection from '#lib/components/ui/modal/modal-review-section.svelte';
import {
	CONTAINER_ISOLATION_INFO,
	CONTAINER_ISOLATION_LABEL,
} from '#lib/features/listings/lib/listing-format.ts';
import SandboxAttentionNotice from '#lib/features/sandboxes/components/sandbox-attention-notice.svelte';
import {
	DEFAULT_SNAPSHOT_LABEL,
	SANDBOX_MODE_LABELS,
} from '#lib/features/sandboxes/lib/create/create-sandbox-options.ts';
import { placementLabel } from '#lib/features/sandboxes/lib/create/create-sandbox-placement.ts';
import { SOURCE } from '#lib/features/sandboxes/lib/create/create-sandbox-schema.ts';
import { placementErrorAttention } from '#lib/features/sandboxes/lib/sandbox-attention.ts';
import { vcpuLabel } from '#lib/features/workloads/lib/cpu-class.ts';
import {
	RENTAL_TYPE_LABELS,
	rentalType,
} from '#lib/features/workloads/lib/gpu.ts';
import SandboxQuoteSummary from './sandbox-quote-summary.svelte';

let { creation }: { creation: SandboxCreation } = $props();

const values = $derived(creation.values);
const source = $derived(
	values.source === SOURCE.IMAGE
		? values.image
		: values.snapshot || DEFAULT_SNAPSHOT_LABEL
);
const runsOn = $derived(
	creation.isolatesWithContainers
		? [placementLabel(values), CONTAINER_ISOLATION_LABEL].join(DETAIL_SEPARATOR)
		: placementLabel(values)
);
const resources = $derived.by(() => {
	if (values.source === SOURCE.IMAGE) {
		return [
			vcpuLabel(Number(values.cpu), creation.cpuClass),
			`${values.memoryGiB} GiB memory`,
			`${values.diskGiB} GiB disk`,
			...(values.gpu
				? [values.gpuType ? gpuCardName(values.gpuType) : 'Any GPU']
				: []),
		].join(DETAIL_SEPARATOR);
	}
	const snapshot = creation.selectedSnapshot;
	return snapshot
		? [
				vcpuLabel(snapshot.cpu, creation.cpuClass),
				`${snapshot.mem} GiB memory`,
			].join(DETAIL_SEPARATOR)
		: null;
});
</script>

<ModalReviewSection title="Sandbox">
	<KeyValueRow
		align="end"
		label="Name"
		value={values.name.trim() || GENERATED_NAME_LABEL}
	/>
	<KeyValueRow align="end" label="Project" value={creation.targetLabel} />
	<KeyValueRow align="end" label="Source" value={source} />
	{#if resources}
		<KeyValueRow align="end" label="Resources" value={resources} />
	{/if}
	<KeyValueRow
		align="end"
		label="Type"
		value={SANDBOX_MODE_LABELS[values.mode]}
	/>
	{#if creation.usesGpu &&
		!creation.joinsNetwork &&
		!creation.rentsWholeMachine}
		<KeyValueRow
			align="end"
			label="Rental type"
			value={RENTAL_TYPE_LABELS[rentalType(values.interruptible)]}
		/>
	{/if}
	<KeyValueRow
		align="end"
		label="Runs on"
		info={creation.isolatesWithContainers
			? CONTAINER_ISOLATION_INFO
			: undefined}
		value={runsOn}
	/>
</ModalReviewSection>
{#if creation.placementFailure}
	<SandboxAttentionNotice
		attention={placementErrorAttention(creation.placementFailure)}
		onUseMachine={creation.useMachine}
	/>
{/if}
{#if creation.hasQuote}
	<SandboxQuoteSummary
		quote={creation.shownQuote}
		wholeMachine={creation.rentsWholeMachine}
		onWholeMachineChange={creation.joinsNetwork
			? undefined
			: creation.rentWholeMachine}
	/>
{/if}
