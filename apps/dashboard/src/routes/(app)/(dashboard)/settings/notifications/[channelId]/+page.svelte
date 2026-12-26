<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import NotificationChannelView from '#lib/features/notifications/components/notification-channel-view.svelte';
import type { PageProps } from './$types';

let { params }: PageProps = $props();
</script>

<svelte:head>
	<title>Notification channel · Settings · Snapflow</title>
</svelte:head>

<NotificationChannelView channelId={params.channelId} />
