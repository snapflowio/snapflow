<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { Domain } from '@snapflow/api-client';
import Badge from '#lib/components/ui/badge.svelte';
import { DOMAIN_STATE } from '#lib/features/domains/lib/domain-form.ts';

let { domain }: { domain: Domain } = $props();

const state = $derived(DOMAIN_STATE[domain.verificationState]);
</script>

<Badge variant={state.variant} size="sm" dot>{state.label}</Badge>
