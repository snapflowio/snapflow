/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { type Configuration, rspack } from '@rspack/core';
import { resolveBuildProvenance } from './build-provenance.mts';
import apiPackage from './package.json' with { type: 'json' };

const appDirectory = import.meta.dirname;
const workspaceDirectory = join(appDirectory, '../..');
const sourceDirectory = join(appDirectory, 'src');
const bundledLibraries = [
	'contracts',
	'legal',
	'organization-access',
	'schemas',
	'templates',
	'toolbox-api-client',
];
const templateBlueprintsDirectory = join(
	workspaceDirectory,
	'libs/templates/blueprints'
);
const templateLicenseFile = join(
	workspaceDirectory,
	'libs/templates/DOKPLOY-LICENSE.txt'
);
const localModuleDirectories = [
	appDirectory,
	...bundledLibraries.map((library) =>
		join(workspaceDirectory, 'libs', library)
	),
].map((directory) => join(directory, 'node_modules'));
const bareImportPattern = /^(@[^/]+\/)?[^./][^/]*/;
const workspacePackagePattern = /^@snapflow\//;
const dataFilePattern = /\.(?:json|ttf)$/;

function isExternal(request: string): boolean {
	if (dataFilePattern.test(request)) return false;
	const packageName = bareImportPattern.exec(request)?.[0];
	if (!packageName || workspacePackagePattern.test(packageName)) return false;
	return !localModuleDirectories.some((directory) =>
		existsSync(join(directory, packageName))
	);
}

export default function createConfiguration(
	defaults: Configuration
): Configuration {
	const production = process.env.NODE_ENV === 'production';
	return {
		...defaults,
		mode: production ? 'production' : 'development',
		target: 'node',
		context: workspaceDirectory,
		entry: {
			main: join(sourceDirectory, 'main.ts'),
			instrumentation: join(sourceDirectory, 'instrumentation.ts'),
			cli: join(sourceDirectory, 'cli.ts'),
			'generate-openapi': join(sourceDirectory, 'generate-openapi.ts'),
			'generate-alert-email': join(sourceDirectory, 'generate-alert-email.ts'),
			'migrations/data-source': join(
				sourceDirectory,
				'migrations/data-source.ts'
			),
		},
		devtool: 'source-map',
		output: {
			path: join(
				workspaceDirectory,
				'dist/apps',
				production ? 'api' : 'api-development'
			),
			clean: true,
			filename: '[name].mjs',
			chunkFilename: '[name].[contenthash].mjs',
			asyncChunks: production,
			module: true,
			chunkFormat: 'module',
			chunkLoading: 'import',
			library: { type: 'module' },
		},
		plugins: [
			...(defaults.plugins ?? []),
			new rspack.CopyRspackPlugin({
				patterns: [
					{ from: templateBlueprintsDirectory, to: 'blueprints' },
					{ from: templateLicenseFile },
				],
			}),
			new rspack.DefinePlugin({
				SNAPFLOW_BUILD: JSON.stringify(
					resolveBuildProvenance(apiPackage.version)
				),
			}),
		],
		externalsPresets: { node: true },
		externalsType: 'module',
		externals: [
			async ({ request }) =>
				request && isExternal(request) ? request : undefined,
		],
		module: {
			rules: [
				{
					test: /\.[cm]?[jt]sx?$/,
					exclude: /[\\/]node_modules[\\/]/,
					type: 'javascript/auto',
					loader: 'builtin:swc-loader',
					options: {
						isModule: 'unknown',
						sourceMaps: true,
						jsc: {
							target: 'es2023',
							parser: { syntax: 'typescript', tsx: true, decorators: true },
							transform: {
								decoratorMetadata: true,
								legacyDecorator: true,
								react: { runtime: 'automatic' },
							},
						},
					},
				},
			],
		},
		resolve: {
			extensions: ['.ts', '.tsx', '.mts', '.mjs', '.js', '.jsx', '.json'],
			fullySpecified: false,
		},
		optimization: {
			...defaults.optimization,
			avoidEntryIife: true,
			concatenateModules: false,
			minimize: false,
		},
		cache: false,
		infrastructureLogging: { level: 'warn' },
		stats: 'errors-warnings',
	};
}
