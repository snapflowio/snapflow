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

import (
	"io"
	"time"
)

type BuildKind string

const (
	BuildKindDockerfile BuildKind = "dockerfile"
	BuildKindStatic     BuildKind = "static"
	BuildKindNixpacks   BuildKind = "nixpacks"
	BuildKindRailpack   BuildKind = "railpack"
	BuildKindHeroku     BuildKind = "heroku"
	BuildKindPaketo     BuildKind = "paketo"
)

type BuildRequest struct {
	Image                  string
	Log                    io.Writer
	Registry               *Registry
	SourceRegistries       []Registry
	Source                 BuildSource
	Patches                []BuildPatch
	Definition             BuildDefinition
	PushToInternalRegistry bool
	MirrorRegistry         *Registry
	Tenant                 string
	Timeout                time.Duration
	CapacityReserved       bool
}

type BuildSource struct {
	Git      *BuildGitSource
	Contexts []BuildContextArchive
}

type BuildPatchType string

const (
	BuildPatchCreate BuildPatchType = "create"
	BuildPatchUpdate BuildPatchType = "update"
	BuildPatchDelete BuildPatchType = "delete"
)

type BuildPatch struct {
	Type    BuildPatchType
	Path    string
	Content string
}

type BuildGitSource struct {
	URL            string
	Commit         string
	Submodules     bool
	LFS            bool
	Authentication *BuildGitHTTPAuthentication
}

type BuildGitHTTPAuthentication struct {
	Username  string
	Password  string
	ExpiresAt *time.Time
}

type BuildDefinition struct {
	Kind             BuildKind
	Directory        string
	Dockerfile       string
	DockerfilePath   string
	ContextPath      string
	Target           string
	EnvironmentFile  string
	Variables        map[string]string
	PublishDirectory string
	SinglePageApp    bool
	Arguments        map[string]string
	Secrets          map[string]string
	SecretsDigest    string
	CacheScope       string
	CleanCache       bool
}

type BuildContextArchive struct {
	Hash        string
	DownloadURL string
}
