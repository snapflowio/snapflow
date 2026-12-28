<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { getDatabaseDetail } from '#lib/features/databases/state/database-detail.svelte.ts';
import ServiceHealthCheckView from '#lib/features/services/components/advanced/service-health-check-view.svelte';

const detail = getDatabaseDetail();
</script>

<ServiceHealthCheckView
	{detail}
	suggestedPort={detail.query.data?.internalPort}
/>
