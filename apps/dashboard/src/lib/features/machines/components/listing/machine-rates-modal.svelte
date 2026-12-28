<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const EDIT_TITLE = 'Edit rates';
const REVIEW_TITLE = 'Publish these rates?';
</script>

<script lang="ts">
import type { CreatePriceCard, HostMachine } from '@snapflow/api-client';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import MachinePriceForm from './machine-price-form.svelte';

interface MachineRatesModalProps {
	machine: HostMachine;
}

let { machine }: MachineRatesModalProps = $props();

let reviewing = $state.raw<CreatePriceCard | null>(null);
const title = $derived(reviewing ? REVIEW_TITLE : EDIT_TITLE);
</script>

<ModalHeader>{title}</ModalHeader>
<MachinePriceForm {machine} bind:reviewing />
