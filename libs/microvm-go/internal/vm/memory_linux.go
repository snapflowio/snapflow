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

//go:build linux

package vm

import (
	"bufio"
	"bytes"
	"context"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/snapflowio/microvm-go/internal/cloudhypervisor"
)

const (
	processMapsPathFormat  = "/proc/%d/maps"
	processMapsPathField   = 5
	processMapsRangeField  = 0
	processMapsOffsetField = 2
	processMapsRangeSplit  = "-"
	deletedMappingSuffix   = " (deleted)"
	hexadecimalBase        = 16
	addressBits            = 64
)

type MemoryMode string

const (
	MemoryCopyOnWrite MemoryMode = "copyonwrite"
	memoryCopy        MemoryMode = "copy"
	memoryUnknown     MemoryMode = "unknown"
)

type memoryFileMapping struct {
	start  uint64
	end    uint64
	offset int64
}

func observeRestoredMemory(ctx context.Context, logger *slog.Logger, instanceID string, process cloudhypervisor.Process) MemoryMode {
	mapped, err := MapsMemoryFile(process.PID)
	if err != nil {
		logger.WarnContext(ctx, "could not inspect how the VMM restored guest memory", "instance_id", instanceID, "error", err)
		return memoryUnknown
	}
	if !mapped {
		logger.WarnContext(ctx, "the VMM copied guest memory instead of mapping the snapshot copy-on-write", "instance_id", instanceID)
		return memoryCopy
	}
	return MemoryCopyOnWrite
}

func MapsMemoryFile(pid int) (bool, error) {
	mappings, err := memoryFileMappings(pid)
	return len(mappings) > 0, err
}

func memoryFileMappings(pid int) ([]memoryFileMapping, error) {
	data, err := os.ReadFile(fmt.Sprintf(processMapsPathFormat, pid))
	if err != nil {
		return nil, fmt.Errorf("read VMM memory mappings: %w", err)
	}
	var mappings []memoryFileMapping
	scanner := bufio.NewScanner(bytes.NewReader(data))
	for scanner.Scan() {
		fields := strings.Fields(scanner.Text())
		if len(fields) <= processMapsPathField {
			continue
		}
		path := strings.TrimSuffix(strings.Join(fields[processMapsPathField:], " "), deletedMappingSuffix)
		if filepath.Base(path) != cloudhypervisor.SnapshotMemoryFile {
			continue
		}
		mapping, err := parseMemoryFileMapping(fields)
		if err != nil {
			return nil, err
		}
		mappings = append(mappings, mapping)
	}
	if err := scanner.Err(); err != nil {
		return nil, fmt.Errorf("scan VMM memory mappings: %w", err)
	}
	return mappings, nil
}

func parseMemoryFileMapping(fields []string) (memoryFileMapping, error) {
	start, end, found := strings.Cut(fields[processMapsRangeField], processMapsRangeSplit)
	if !found {
		return memoryFileMapping{}, fmt.Errorf("parse VMM memory mapping range %q", fields[processMapsRangeField])
	}
	startAddress, err := strconv.ParseUint(start, hexadecimalBase, addressBits)
	if err != nil {
		return memoryFileMapping{}, fmt.Errorf("parse VMM memory mapping start: %w", err)
	}
	endAddress, err := strconv.ParseUint(end, hexadecimalBase, addressBits)
	if err != nil {
		return memoryFileMapping{}, fmt.Errorf("parse VMM memory mapping end: %w", err)
	}
	offset, err := strconv.ParseInt(fields[processMapsOffsetField], hexadecimalBase, addressBits)
	if err != nil {
		return memoryFileMapping{}, fmt.Errorf("parse VMM memory mapping offset: %w", err)
	}
	return memoryFileMapping{start: startAddress, end: endAddress, offset: offset}, nil
}
