<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import type { MachineEnrollment } from '#lib/features/machines/state/machine-enrollment.svelte.ts';
import EnrollmentKeyForm from './enrollment-key-form.svelte';
import EnrollmentKeysSection from './enrollment-keys-section.svelte';

interface ManageEnrollmentKeysModalProps {
	enrollment: MachineEnrollment;
}

let { enrollment }: ManageEnrollmentKeysModalProps = $props();

const modal = useModal();

function close(): void {
	modal.settle();
}
</script>

<ModalHeader>Enrollment keys</ModalHeader>
<ModalBody class="gap-8">
	{#if enrollment.canWrite}
		<EnrollmentKeyForm {enrollment} onCreated={close} />
	{/if}
	<EnrollmentKeysSection {enrollment} onWatch={close} />
</ModalBody>
<ModalFooter cancelLabel="Done" />
