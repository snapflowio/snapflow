<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import RouteError from '#lib/components/app/route-error.svelte';
import { Path, resolvePath } from '#lib/routing/paths.ts';
</script>

<RouteError
	title="Settings couldn't load"
	backHref={resolvePath(Path.SETTINGS)}
	backLabel="Back to settings"
/>
