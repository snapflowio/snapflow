<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	composeDeployWebhookQueryOptions,
	refreshComposeDeployWebhookMutationOptions,
} from '#lib/api/compose.ts';
import ServiceAutoDeployView from '#lib/features/auto-deploy/components/service-auto-deploy-view.svelte';
import { getComposeDetail } from '#lib/features/compose/state/compose-detail.svelte.ts';
import { getServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';

const service = getServiceDetail();
const detail = getComposeDetail();
const webhook = createQuery(() => ({
	...composeDeployWebhookQueryOptions(service.serviceId),
	enabled: service.canDeploy,
}));
const refresh = createMutation(() =>
	refreshComposeDeployWebhookMutationOptions()
);
</script>

<ServiceAutoDeployView {detail} {webhook} {refresh} />
