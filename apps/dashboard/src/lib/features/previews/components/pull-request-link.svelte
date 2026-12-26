<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { PreviewDeployment } from '@snapflow/api-client';

let { preview }: { preview: PreviewDeployment } = $props();
</script>

<a
	href={preview.pullRequestUrl}
	target="_blank"
	rel="noopener noreferrer"
	aria-label={`Pull request #${preview.pullRequestNumber} of ${preview.repository}`}
	class="rounded-sm text-link outline-none focus-visible:focus-ring"
	onclick={(event) => event.stopPropagation()}
>
	#{preview.pullRequestNumber}
</a>
