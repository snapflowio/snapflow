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
	TargetSerial         = "target"
	ScratchSerial        = "scratch"

	E2fsck    = "e2fsck"
	Resize2fs = "resize2fs"
	Tune2fs   = "tune2fs"
	MkfsErofs = "mkfs.erofs"
	Ldconfig  = "ldconfig"

	erofsCompression   = "-zlz4"
	pathPrefix         = "/maintenance/"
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
	OperationCleanGPU   Operation = "clean-gpu"
)

func (operation Operation) Valid() bool {
	switch operation {
	case OperationRepair, OperationGrow, OperationAddJournal, OperationBuildErofs, OperationCleanGPU:
		return true
	default:
		return false
	}
}

func (operation Operation) UsesScratch() bool {
	return operation == OperationBuildErofs
}

type Result struct {
	Error      string    `json:"error,omitempty"`
	Output     string    `json:"output,omitempty"`
	ImageBytes int64     `json:"imageBytes,omitempty"`
	GPU        GPUReport `json:"gpu,omitzero"`
}

type GPUIdentity struct {
	UUID      string `json:"uuid"`
	Name      string `json:"name"`
	MemoryMiB int64  `json:"memoryMiB"`
	VBIOS     string `json:"vbios"`
	InfoROM   string `json:"infoRom"`
}

type GPUReport struct {
	GPUIdentity
	TotalBytes   uint64 `json:"totalBytes"`
	FreeBytes    uint64 `json:"freeBytes"`
	CleanedBytes uint64 `json:"cleanedBytes"`
	DirtyWords   uint64 `json:"dirtyWords"`
}

func Tools() []string {
	return []string{E2fsck, Resize2fs, Tune2fs, MkfsErofs, Ldconfig}
}

func ToolPath(name string) string {
	return path.Join(ToolsDirectory, name)
}

func MkfsErofsTarArguments(filesystemUUID, target string, compress bool) []string {
	arguments := []string{
		"--tar=f", "--aufs", "--ovlfs-strip=1", "--quiet",
		"-T0", "--mkfs-time", "-U", filesystemUUID,
	}
	if compress {
		arguments = append(arguments, erofsCompression)
	}
	return append(arguments, target)
}
