<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import SwitchField from '#lib/components/form/switch-field.svelte';
import { ALLOW_CONTAINER_ISOLATION_LABEL } from '#lib/features/listings/lib/listing-format.ts';
import ContainerIsolationDescription from './container-isolation-description.svelte';
</script>

{#snippet description()}
	<ContainerIsolationDescription />
{/snippet}

<SwitchField label={ALLOW_CONTAINER_ISOLATION_LABEL} {description} />
