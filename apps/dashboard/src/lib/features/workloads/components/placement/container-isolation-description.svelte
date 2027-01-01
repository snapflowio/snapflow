<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { getWebsiteLinks } from '#lib/api/public-config.ts';
import { CONTAINER_ISOLATION_LIMITS } from '#lib/features/listings/lib/listing-format.ts';

const { isolationDocsHref } = getWebsiteLinks();
</script>

Also use machines without hardware virtualization. Your work then runs in gVisor
containers next to the work of other customers, not in its own virtual machine,
which is weaker isolation. {CONTAINER_ISOLATION_LIMITS}
<a
	href={isolationDocsHref}
	target="_blank"
	rel="noopener noreferrer"
	class="rounded-sm text-link underline underline-offset-2 outline-none focus-visible:focus-ring"
	>Compare with virtual machines</a
>
