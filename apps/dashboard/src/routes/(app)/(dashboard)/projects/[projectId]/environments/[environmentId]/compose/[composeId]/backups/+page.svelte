<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import DatabaseBackupsView from '#lib/features/backups/components/database-backups-view.svelte';
import { getServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';

const detail = getServiceDetail();
</script>

<DatabaseBackupsView {detail} defaultDatabase="" />
