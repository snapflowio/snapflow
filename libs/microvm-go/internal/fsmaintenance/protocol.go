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

package fsmaintenance

import "path"

const (
	Port                 = 2225
	FilesystemUUIDHeader = "X-Snapflow-Filesystem-Uuid"
	ToolsDirectory       = "/bin"
	TargetDevice         = "/dev/vdb"
	ScratchDevice        = "/dev/vdc"

	E2fsck    = "e2fsck"
	Resize2fs = "resize2fs"
	Tune2fs   = "tune2fs"
	MkfsErofs = "mkfs.erofs"

	pathPrefix         = "/v1/maintenance/"
	operationPattern   = pathPrefix + "{operation}"
	requestHost        = "guest"
	resultContentType  = "application/json"
	contentTypeHeader  = "Content-Type"
	progressMarker     = "\n"
	maximumResultBytes = 1 << 20
	MaximumOutputBytes = 64 << 10
)

type Operation string

const (
	OperationRepair     Operation = "repair"
	OperationGrow       Operation = "grow"
	OperationAddJournal Operation = "add-journal"
	OperationBuildErofs Operation = "build-erofs"
)

func (operation Operation) Valid() bool {
	switch operation {
	case OperationRepair, OperationGrow, OperationAddJournal, OperationBuildErofs:
		return true
	default:
		return false
	}
}

func (operation Operation) UsesScratch() bool {
	return operation == OperationBuildErofs
}

type Result struct {
	Error      string `json:"error,omitempty"`
	Output     string `json:"output,omitempty"`
	ImageBytes int64  `json:"imageBytes,omitempty"`
}

func Tools() []string {
	return []string{E2fsck, Resize2fs, Tune2fs, MkfsErofs}
}

func ToolPath(name string) string {
	return path.Join(ToolsDirectory, name)
}

func MkfsErofsTarArguments(filesystemUUID, target string) []string {
	return []string{
		"--tar=f", "--aufs", "--ovlfs-strip=1", "--quiet",
		"-zlz4", "-T0", "--mkfs-time", "-U", filesystemUUID,
		target,
	}
}
