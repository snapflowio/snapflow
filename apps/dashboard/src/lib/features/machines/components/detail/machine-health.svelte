<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import MachineDiagnosticsSection from '#lib/features/machines/components/detail/machine-diagnostics-section.svelte';
import MachineDiskCleanupSection from '#lib/features/machines/components/detail/machine-disk-cleanup-section.svelte';
import MachineLocalBenchmarkPanel from '#lib/features/machines/components/detail/machine-local-benchmark-panel.svelte';
import MachineLocalBenchmarkSection from '#lib/features/machines/components/detail/machine-local-benchmark-section.svelte';
import MachinePageFrame from '#lib/features/machines/components/detail/machine-page-frame.svelte';
import MachinePaymentHoldsSection from '#lib/features/machines/components/detail/machine-payment-holds-section.svelte';
import { MachinePage } from '#lib/features/machines/lib/machine-routes.ts';
import { getMachineDetail } from '#lib/features/machines/state/machine-detail.svelte.ts';

const detail = getMachineDetail();
const machine = $derived(detail.machine);
const holds = $derived(machine.paymentHolds?.holds ?? []);
let benchmarkOpen = $state(false);
</script>

<MachinePageFrame page={MachinePage.Health}>
	<MachineLocalBenchmarkSection
		benchmark={machine.localBenchmark}
		onOpen={() => (benchmarkOpen = true)}
	/>
	<MachineDiagnosticsSection diagnostics={machine.diagnostics} />
	<MachineDiskCleanupSection
		machineId={machine.id}
		canWrite={detail.canWrite}
	/>
	{#if holds.length > 0}
		<MachinePaymentHoldsSection {holds} />
	{/if}
</MachinePageFrame>
<MachineLocalBenchmarkPanel
	benchmark={machine.localBenchmark}
	open={benchmarkOpen}
	onClose={() => (benchmarkOpen = false)}
/>
