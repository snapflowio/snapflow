// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0

package microvm

const (
	SystemdSlice        = "snapflow-vms.slice"
	DefaultBuilderImage = "moby/buildkit:v0.35.2@sha256:806a47f64ca083ba5729962932a9a5221cce2caf09948e20e671161835091f0c"

	BuildGitImage              = "docker.io/alpine/git:2.56.1@sha256:af4922c521d27bb75cb34e3c88c763134fec1d454a8e1f857a17558f5ea52fb1"
	BuildStaticServerImage     = "docker.io/library/nginx:1.30.9-alpine@sha256:83cc137be6094da4a311e2882a048eb15d463ff06250f4c05dd611d27468bdce"
	BuildComposeImage          = "docker.io/docker/compose-bin:v5.8.1@sha256:37ba7d58d1177e10aa5a1bd0053aab6b8c4e09f20f24f5f27b5684bd430164cb"
	BuildRailpackFrontendImage = "ghcr.io/railwayapp/railpack-frontend:v0.46.1@sha256:b496b103f716c43992c61bb525411f505942136811c336b30329421a038a59ef"

	BuildHerokuBuilderImage = "docker.io/heroku/builder:24@sha256:c1ad29017d5d697ce650049b63b3017619a7681788fbfa7e16a658e5ac784c52"
	BuildHerokuRunImage     = "docker.io/heroku/heroku:24@sha256:f524456378714a468a87334abd5364ca7bcc81beb6cd19a5a6ec78728207bcdf"
	BuildPaketoBuilderImage = "docker.io/paketobuildpacks/ubuntu-noble-builder:latest@sha256:5cf8c562594762db22a1aaf75e195a53f501b33e09f2512eb92e14a0565f1a5b"
	BuildPaketoRunImage     = "docker.io/paketobuildpacks/ubuntu-noble-run:latest@sha256:0bf782edc320c955df0e7c34dd561d5c14972372420dbb9931a5a652b19d1819"

	BuildNixpacksArchiveURLFormat    = "https://github.com/railwayapp/nixpacks/releases/download/v1.41.0/nixpacks-v1.41.0-%s-unknown-linux-musl.tar.gz"
	BuildNixpacksArchiveDigestAMD64  = "sha256:0f55de7874507b9cf7502113120bd96f2ab6979f78d10eaf2eb2ade9207b3af6"
	BuildNixpacksArchiveDigestARM64  = "sha256:912bd02dd2bb6f9c3a9ed965fe8a68b4aa318dc7a2546e2eca6f2806a894ba39"
	BuildNixpacksUbuntuBaseReference = "ghcr.io/railwayapp/nixpacks:ubuntu-1745885067"
	BuildNixpacksUbuntuBaseDigest    = "sha256:d45c89d80e13d7ad0fd555b5130f22a866d9dd10e861f589932303ef2314c7de"
	BuildNixpacksDebianBaseReference = "ghcr.io/railwayapp/nixpacks:debian-1745885067"
	BuildNixpacksDebianBaseDigest    = "sha256:64db7895a02b2e586dc05a43d02fc5ddcd40f5f87115e9761819229f42d86cbe"
)
