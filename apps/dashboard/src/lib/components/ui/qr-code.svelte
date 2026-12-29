<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { encode } from 'uqr';

const DEFAULT_SIZE_PX = 160;
const ERROR_CORRECTION = 'M';
const QUIET_ZONE_MODULES = 0;

function modulesPath(modules: readonly (readonly boolean[])[]): string {
	return modules
		.flatMap((row, y) =>
			row.flatMap((dark, x) => (dark ? [`M${x} ${y}h1v1h-1z`] : []))
		)
		.join('');
}

interface QrCodeProps {
	value: string;
	label: string;
	size?: number;
}
</script>

<script lang="ts">
let { value, label, size = DEFAULT_SIZE_PX }: QrCodeProps = $props();

const code = $derived(
	encode(value, { ecc: ERROR_CORRECTION, border: QUIET_ZONE_MODULES })
);
</script>

<div
	class="ph-no-capture w-fit rounded-lg bg-white p-3"
	role="img"
	aria-label={label}
>
	<svg
		aria-hidden="true"
		class="block fill-black"
		width={size}
		height={size}
		viewBox={`0 0 ${code.size} ${code.size}`}
		shape-rendering="crispEdges"
	>
		<path d={modulesPath(code.data)} />
	</svg>
</div>
