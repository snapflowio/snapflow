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
import { domainUrl } from '#lib/features/domains/lib/domain-form.ts';

let { domain }: { domain: Domain } = $props();
</script>

<a
	href={domainUrl(domain)}
	target="_blank"
	rel="noopener noreferrer"
	class="block min-w-0 truncate rounded-sm text-(--text-primary) underline-offset-4 outline-none hover-hover:underline focus-visible:focus-ring"
	title={domain.host}
	onclick={(event) => event.stopPropagation()}
>
	{domain.host}
</a>
