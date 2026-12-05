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

package templates

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"runtime"
	"sort"
	"strings"

	"github.com/google/uuid"

	"github.com/snapflowio/microvm-go/preflight"
)

const (
	keySchemaVersion          = 1
	snapshotFormat            = "cloud-hypervisor-copy-on-write-v1"
	cpuInfoPath               = "/proc/cpuinfo"
	cpuInfoFieldSeparator     = ":"
	cpuSignatureFieldJoiner   = "="
	cpuSignatureArchSeparator = ":"
)

type Key struct {
	SchemaVersion         int      `json:"schemaVersion"`
	SnapshotFormat        string   `json:"snapshotFormat"`
	ImageDigest           string   `json:"imageDigest"`
	ImageCacheFormat      string   `json:"imageCacheFormat"`
	VMMDigest             string   `json:"vmmDigest"`
	KernelDigest          string   `json:"kernelDigest"`
	InitrdDigest          string   `json:"initrdDigest"`
	PlatformBundleDigests []string `json:"platformBundleDigests,omitempty"`
	GuestConfigDigest     string   `json:"guestConfigDigest"`
	NetworkDigest         string   `json:"networkDigest"`
	CPUSignature          string   `json:"cpuSignature"`
	MachineKernelRelease  string   `json:"machineKernelRelease"`
	Platform              string   `json:"platform"`
	CPUVCPUs              int64    `json:"cpuVcpus"`
	MemoryGiB             int64    `json:"memoryGiB"`
	StorageGiB            int64    `json:"storageGiB"`
}

type machineFingerprint struct {
	CPUSignature  string
	KernelRelease string
}

func KeyID(key Key) (string, error) {
	data, err := json.Marshal(key)
	if err != nil {
		return "", fmt.Errorf("encode template key: %w", err)
	}
	digest := sha256.Sum256(data)
	return hex.EncodeToString(digest[:]), nil
}

func seedIDFor(keyID string) string {
	return uuid.NewSHA1(uuid.NameSpaceOID, []byte(keyID)).String()
}

func readMachineFingerprint() (machineFingerprint, error) {
	cpuSignature, err := machineCPUSignature()
	if err != nil {
		return machineFingerprint{}, fmt.Errorf("identify template machine CPU: %w", err)
	}
	kernelRelease, err := preflight.KernelRelease()
	if err != nil {
		return machineFingerprint{}, fmt.Errorf("identify template machine kernel: %w", err)
	}
	return machineFingerprint{CPUSignature: cpuSignature, KernelRelease: kernelRelease}, nil
}

func machineCPUSignature() (string, error) {
	data, err := os.ReadFile(cpuInfoPath)
	if err != nil {
		return "", err
	}
	selected := make(map[string]struct{})
	for line := range strings.SplitSeq(string(data), "\n") {
		name, value, found := strings.Cut(line, cpuInfoFieldSeparator)
		if !found {
			continue
		}
		normalizedName := strings.TrimSpace(name)
		switch normalizedName {
		case "vendor_id", "cpu family", "model", "stepping", "microcode", "flags",
			"CPU implementer", "CPU architecture", "CPU variant", "CPU part", "CPU revision", "Features":
			selected[normalizedName+cpuSignatureFieldJoiner+strings.TrimSpace(value)] = struct{}{}
		}
	}
	if len(selected) == 0 {
		return "", errors.New("machine CPU identity fields are unavailable")
	}
	values := make([]string, 0, len(selected))
	for value := range selected {
		values = append(values, value)
	}
	sort.Strings(values)
	digest := sha256.Sum256([]byte(strings.Join(values, "\n")))
	return runtime.GOARCH + cpuSignatureArchSeparator + hex.EncodeToString(digest[:]), nil
}
