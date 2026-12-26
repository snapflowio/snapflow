<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { ComponentProps } from 'svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import HostProfileCard from '#lib/features/listings/components/host/host-profile-card.svelte';

let props: ComponentProps<typeof HostProfileCard> = $props();
</script>

<ModalHeader>Host profile preview</ModalHeader>
<ModalBody>
	<HostProfileCard {...props} />
</ModalBody>
<ModalFooter cancelLabel="Done" />
