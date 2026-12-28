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

type ComposeRequest struct {
	Source             BuildSource
	File               string
	Path               string
	Patches            []BuildPatch
	ProjectName        string
	Variables          map[string]string
	EnvironmentFile    string
	MountedFiles       []ComposeFile
	FilesImage         string
	Registry           *Registry
	MaximumFileBytes   int64
	MaximumSecretBytes int64
	Log                io.Writer
	MirrorRegistry     *Registry
	Tenant             string
	Timeout            time.Duration
	CapacityReserved   bool
}

type ComposeFile struct {
	Path    string
	Content string
}

type ComposeProject struct {
	Config     []byte
	SourceRoot string
	Sources    []ComposeSource
	FilesImage string
	Warnings   []string
}

type ComposeSource struct {
	Path      string
	Directory bool
	Digest    string
	Content   []byte
}
