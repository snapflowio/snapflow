/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { defineTemplate } from '../../src/define-template.js';

const WEB_PORT = 8888;

export const jupyter = defineTemplate({
	id: 'jupyter',
	version: {
		app: '2026-12-07',
		upstream: 'https://github.com/jupyter/docker-stacks',
	},
	image: {
		kind: 'upstream',
		reference:
			'quay.io/jupyter/scipy-notebook:2026-12-07@sha256:f0e5673fea90aeef9e25b8740bca9966cc9e773eed171ff5c4bb27c4eb640f21',
	},
	presentation: {
		name: 'JupyterLab',
		tagline: 'Notebooks for Python, data science and plotting',
		description:
			'JupyterLab from the Jupyter Docker Stacks scipy-notebook image, with pandas, NumPy, SciPy, scikit-learn, matplotlib and more preinstalled. Your notebooks live in the work folder, which is kept and backed up.',
		category: 'developer',
		tags: ['python', 'notebook', 'data-science'],
		links: [
			{ label: 'JupyterLab docs', url: 'https://jupyterlab.readthedocs.io' },
			{
				label: 'Docker Stacks docs',
				url: 'https://jupyter-docker-stacks.readthedocs.io',
			},
		],
		availability: 'published',
		instructions: [
			'Open the web address and sign in with the token shown under credentials.',
			'Save notebooks in the work folder; files elsewhere are lost when the deployment is updated.',
		],
	},
	licences: [
		{
			id: 'jupyterDockerStacks',
			subject: 'image',
			name: 'BSD 3-Clause License',
			spdx: 'BSD-3-Clause',
			url: 'https://github.com/jupyter/docker-stacks/blob/main/LICENSE.md',
			acceptance: { required: false },
		},
	],
	resources: {
		cpu: { minimum: 2, recommended: 4 },
		memoryGiB: { minimum: 4, recommended: 8 },
		diskGiB: { minimum: 10, recommended: 20 },
		gpu: 'none',
	},
	inputs: [
		{
			kind: 'generated',
			name: 'token',
			label: 'Access token',
			mutability: 'immutable',
			alphabet: 'hex',
			length: 48,
			reveal: true,
		},
	],
	runtime: {
		env: {
			JUPYTER_TOKEN: { kind: 'input', input: 'token' },
		},
	},
	volumes: [
		{
			name: 'work',
			mountPath: '/home/jovyan/work',
			sizeGiB: { minimum: 1, default: 20, maximum: 500 },
			description: 'Notebooks and data in the work folder.',
			backup: true,
		},
	],
	exposures: [
		{
			name: 'web',
			label: 'JupyterLab',
			port: WEB_PORT,
			publish: 'always',
			primary: true,
			policy: { protocol: 'http', visibility: 'protected', streaming: true },
		},
	],
	workload: {
		stopSignal: 'SIGTERM',
		stopGracePeriodSeconds: 30,
		restartPolicy: { kind: 'on-failure' },
		readiness: {
			probe: { kind: 'http', port: WEB_PORT, path: '/api', expectStatus: 200 },
			startGraceSeconds: 300,
			intervalSeconds: 5,
		},
		autoStop: 'never',
	},
	externalProbe: { kind: 'route-active' },
	outputs: [
		{
			id: 'webUrl',
			label: 'Web address',
			kind: 'url',
			value: { kind: 'exposure', exposure: 'web', field: 'url' },
			copyable: true,
		},
		{
			id: 'token',
			label: 'Access token',
			kind: 'credential',
			value: { kind: 'input', input: 'token' },
			copyable: true,
		},
	],
	network: { hostAddressAdvertising: 'none' },
	upgrade: { dataCompatibility: 'any' },
});
