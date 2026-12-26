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
	"context"
	"encoding/binary"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"time"

	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/vmm/backends/cloudhypervisor"
	"golang.org/x/sys/unix"
)

const (
	workingSetFile     = "memory-working-set.json"
	workingSetFileMode = 0o600
	pagemapPathFormat  = "/proc/%d/pagemap"
	pagemapEntryBytes  = 8
	pagemapPresentBit  = 63
	pagemapSwappedBit  = 62
)

type workingSet struct {
	Ranges []memoryFileRange `json:"ranges"`
}

type memoryFileRange struct {
	Offset int64 `json:"offset"`
	Length int64 `json:"length"`
}

func (set workingSet) bytes() int64 {
	total := int64(0)
	for _, memoryRange := range set.Ranges {
		total += memoryRange.Length
	}
	return total
}

func (l *Launcher) PrefetchWorkingSet(ctx context.Context, instanceID, snapshotDir string) {
	startedAt := time.Now()
	set, err := readWorkingSet(l.workingSetPath(instanceID))
	if errors.Is(err, os.ErrNotExist) {
		return
	}
	if err == nil {
		err = prefetchWorkingSet(ctx, filepath.Join(snapshotDir, cloudhypervisor.SnapshotMemoryFile), set)
	}
	if err != nil {
		if ctx.Err() == nil {
			l.logger.WarnContext(ctx, "could not prefetch the recorded guest memory working set", "instance_id", instanceID, "error", err)
		}
		return
	}
	l.logger.DebugContext(ctx, "guest memory working set prefetch issued",
		"instance_id", instanceID,
		"ranges", len(set.Ranges),
		"bytes", set.bytes(),
		"issue_ms", time.Since(startedAt).Milliseconds(),
	)
}

func (l *Launcher) RecordWorkingSet(ctx context.Context, instanceID string, pid int) {
	startedAt := time.Now()
	set, err := captureWorkingSet(pid)
	if err == nil {
		err = writeWorkingSet(l.workingSetPath(instanceID), set)
	}
	if err != nil {
		l.logger.WarnContext(ctx, "could not record the restored guest memory working set", "instance_id", instanceID, "error", err)
		return
	}
	l.logger.DebugContext(ctx, "guest memory working set recorded",
		"instance_id", instanceID,
		"ranges", len(set.Ranges),
		"bytes", set.bytes(),
		"capture_ms", time.Since(startedAt).Milliseconds(),
	)
}

func (l *Launcher) workingSetPath(instanceID string) string {
	return filepath.Join(l.paths.InstanceDir(instanceID), workingSetFile)
}

func captureWorkingSet(pid int) (workingSet, error) {
	mappings, err := memoryFileMappings(pid)
	if err != nil {
		return workingSet{}, err
	}
	return captureResidentPages(pid, mappings)
}

func readWorkingSet(path string) (workingSet, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return workingSet{}, fmt.Errorf("read guest memory working set: %w", err)
	}
	set := workingSet{}
	if err := json.Unmarshal(data, &set); err != nil {
		return workingSet{}, fmt.Errorf("decode guest memory working set: %w", err)
	}
	return set, nil
}

func prefetchWorkingSet(ctx context.Context, memoryPath string, set workingSet) (returnErr error) {
	memory, err := os.Open(memoryPath)
	if err != nil {
		return fmt.Errorf("open snapshot memory: %w", err)
	}
	defer func() {
		returnErr = errors.Join(returnErr, fileio.Close(memory, "snapshot memory"))
	}()
	for _, memoryRange := range set.Ranges {
		if err := ctx.Err(); err != nil {
			return err
		}
		if err := unix.Fadvise(int(memory.Fd()), memoryRange.Offset, memoryRange.Length, unix.FADV_WILLNEED); err != nil {
			return fmt.Errorf("prefetch snapshot memory range at %d: %w", memoryRange.Offset, err)
		}
	}
	return nil
}

func captureResidentPages(pid int, mappings []memoryFileMapping) (set workingSet, returnErr error) {
	pagemap, err := os.Open(fmt.Sprintf(pagemapPathFormat, pid))
	if err != nil {
		return workingSet{}, fmt.Errorf("open VMM page map: %w", err)
	}
	defer func() {
		returnErr = errors.Join(returnErr, fileio.Close(pagemap, "VMM page map"))
	}()
	pageBytes := uint64(os.Getpagesize())
	entries := make([]byte, pageBytes)
	builder := workingSetBuilder{}
	for _, mapping := range mappings {
		if err := builder.addResidentPages(pagemap, mapping, pageBytes, entries); err != nil {
			return workingSet{}, err
		}
	}
	return workingSet{Ranges: builder.ranges}, nil
}

type workingSetBuilder struct {
	ranges []memoryFileRange
}

func (builder *workingSetBuilder) addResidentPages(pagemap io.ReaderAt, mapping memoryFileMapping, pageBytes uint64, entries []byte) error {
	batchPages := uint64(len(entries)) / pagemapEntryBytes
	for address := mapping.start; address < mapping.end; {
		pages := min(batchPages, (mapping.end-address)/pageBytes)
		if pages == 0 {
			return nil
		}
		batch := entries[:pages*pagemapEntryBytes]
		if _, err := pagemap.ReadAt(batch, int64(address/pageBytes*pagemapEntryBytes)); err != nil {
			return fmt.Errorf("read VMM page map: %w", err)
		}
		for page := range pages {
			entry := binary.NativeEndian.Uint64(batch[page*pagemapEntryBytes:])
			if entry&(1<<pagemapPresentBit|1<<pagemapSwappedBit) == 0 {
				continue
			}
			builder.add(mapping.offset+int64(address-mapping.start+page*pageBytes), int64(pageBytes))
		}
		address += pages * pageBytes
	}
	return nil
}

func (builder *workingSetBuilder) add(offset, length int64) {
	if last := len(builder.ranges) - 1; last >= 0 {
		previous := &builder.ranges[last]
		if previous.Offset+previous.Length == offset {
			previous.Length += length
			return
		}
	}
	builder.ranges = append(builder.ranges, memoryFileRange{Offset: offset, Length: length})
}

func writeWorkingSet(path string, set workingSet) error {
	data, err := json.Marshal(set)
	if err != nil {
		return fmt.Errorf("encode guest memory working set: %w", err)
	}
	if err := fileio.WriteAtomic(path, data, workingSetFileMode); err != nil {
		return fmt.Errorf("write guest memory working set: %w", err)
	}
	if err := fileio.SyncParent(path); err != nil {
		return fmt.Errorf("commit guest memory working set: %w", err)
	}
	return nil
}
