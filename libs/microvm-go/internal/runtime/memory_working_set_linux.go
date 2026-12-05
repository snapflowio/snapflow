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

package runtime

import (
	"context"
	"encoding/binary"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"os"
	"path/filepath"
	"time"

	"github.com/snapflowio/microvm-go/hypervisor"
	"github.com/snapflowio/microvm-go/hypervisor/cloudhypervisor"
	"github.com/snapflowio/microvm-go/internal/atomicfile"
	"github.com/snapflowio/microvm-go/internal/resourcecleanup"
	"github.com/snapflowio/microvm-go/types"
	"golang.org/x/sys/unix"
)

const (
	memoryWorkingSetFile     = "memory-working-set.json"
	memoryWorkingSetFileMode = 0o600
	pagemapPathFormat        = "/proc/%d/pagemap"
	pagemapEntryBytes        = 8
	pagemapPresentBit        = 63
	pagemapSwappedBit        = 62
)

var errRestoredProcessReplaced = errors.New("the restored VMM no longer runs this instance")

type memoryWorkingSet struct {
	Ranges []memoryFileRange `json:"ranges"`
}

type memoryFileRange struct {
	Offset int64 `json:"offset"`
	Length int64 `json:"length"`
}

func (workingSet memoryWorkingSet) bytes() int64 {
	total := int64(0)
	for _, memoryRange := range workingSet.Ranges {
		total += memoryRange.Length
	}
	return total
}

func (b *Backend) memoryWorkingSetPath(instanceID string) string {
	return filepath.Join(b.paths.InstanceDir(instanceID), memoryWorkingSetFile)
}

func (b *Backend) startMemoryPrefetch(ctx context.Context, instanceID, snapshotDir string) context.CancelFunc {
	prefetchCtx, cancel := context.WithCancel(context.WithoutCancel(ctx))
	b.background.Go(func() {
		defer cancel()
		startedAt := time.Now()
		workingSet, err := readMemoryWorkingSet(b.memoryWorkingSetPath(instanceID))
		if errors.Is(err, os.ErrNotExist) {
			return
		}
		if err == nil {
			err = adviseMemoryWorkingSet(prefetchCtx, filepath.Join(snapshotDir, cloudhypervisor.SnapshotMemoryFile), workingSet)
		}
		if err != nil {
			if prefetchCtx.Err() == nil {
				slog.WarnContext(prefetchCtx, "could not prefetch the recorded guest memory working set", "instance_id", instanceID, "error", err)
			}
			return
		}
		slog.DebugContext(prefetchCtx, "guest memory working set prefetch issued",
			"instance_id", instanceID,
			"ranges", len(workingSet.Ranges),
			"bytes", workingSet.bytes(),
			"issue_ms", time.Since(startedAt).Milliseconds(),
		)
	})
	return cancel
}

func readMemoryWorkingSet(path string) (memoryWorkingSet, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return memoryWorkingSet{}, fmt.Errorf("read guest memory working set: %w", err)
	}
	workingSet := memoryWorkingSet{}
	if err := json.Unmarshal(data, &workingSet); err != nil {
		return memoryWorkingSet{}, fmt.Errorf("decode guest memory working set: %w", err)
	}
	return workingSet, nil
}

func adviseMemoryWorkingSet(ctx context.Context, memoryPath string, workingSet memoryWorkingSet) (returnErr error) {
	memory, err := os.Open(memoryPath)
	if err != nil {
		return fmt.Errorf("open snapshot memory: %w", err)
	}
	defer func() {
		returnErr = errors.Join(returnErr, resourcecleanup.Close(memory, "snapshot memory"))
	}()
	for _, memoryRange := range workingSet.Ranges {
		if err := ctx.Err(); err != nil {
			return err
		}
		if err := unix.Fadvise(int(memory.Fd()), memoryRange.Offset, memoryRange.Length, unix.FADV_WILLNEED); err != nil {
			return fmt.Errorf("prefetch snapshot memory range at %d: %w", memoryRange.Offset, err)
		}
	}
	return nil
}

func (b *Backend) recordMemoryWorkingSet(ctx context.Context, instanceID string, process hypervisor.Process) {
	recordCtx := context.WithoutCancel(ctx)
	b.background.Go(func() {
		guard, err := b.lifecycle.ReadLock(recordCtx, instanceID)
		if err != nil {
			slog.WarnContext(recordCtx, "could not lock the instance to record its guest memory working set", "instance_id", instanceID, "error", err)
			return
		}
		defer guard.Release()
		startedAt := time.Now()
		workingSet, err := b.captureRestoredWorkingSet(instanceID, process)
		if err == nil {
			err = writeMemoryWorkingSet(b.memoryWorkingSetPath(instanceID), workingSet)
		}
		if errors.Is(err, errRestoredProcessReplaced) {
			slog.DebugContext(recordCtx, "skipped the guest memory working set of a VMM that already stopped", "instance_id", instanceID)
			return
		}
		if err != nil {
			slog.WarnContext(recordCtx, "could not record the restored guest memory working set", "instance_id", instanceID, "error", err)
			return
		}
		slog.DebugContext(recordCtx, "guest memory working set recorded",
			"instance_id", instanceID,
			"ranges", len(workingSet.Ranges),
			"bytes", workingSet.bytes(),
			"capture_ms", time.Since(startedAt).Milliseconds(),
		)
	})
}

func (b *Backend) captureRestoredWorkingSet(instanceID string, process hypervisor.Process) (memoryWorkingSet, error) {
	metadata, err := b.readInstance(instanceID)
	if err != nil {
		return memoryWorkingSet{}, err
	}
	if metadata.State != types.RuntimeStateStarted || metadata.PID != process.PID || !process.Running() {
		return memoryWorkingSet{}, errRestoredProcessReplaced
	}
	mappings, err := vmmMemoryFileMappings(process.PID, cloudhypervisor.SnapshotMemoryFile)
	if err != nil {
		return memoryWorkingSet{}, err
	}
	return captureResidentPages(process.PID, mappings)
}

func captureResidentPages(pid int, mappings []memoryFileMapping) (workingSet memoryWorkingSet, returnErr error) {
	pagemap, err := os.Open(fmt.Sprintf(pagemapPathFormat, pid))
	if err != nil {
		return memoryWorkingSet{}, fmt.Errorf("open VMM page map: %w", err)
	}
	defer func() {
		returnErr = errors.Join(returnErr, resourcecleanup.Close(pagemap, "VMM page map"))
	}()
	pageBytes := uint64(os.Getpagesize())
	entries := make([]byte, pageBytes)
	builder := workingSetBuilder{}
	for _, mapping := range mappings {
		if err := builder.addResidentPages(pagemap, mapping, pageBytes, entries); err != nil {
			return memoryWorkingSet{}, err
		}
	}
	return memoryWorkingSet{Ranges: builder.ranges}, nil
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

func writeMemoryWorkingSet(path string, workingSet memoryWorkingSet) error {
	data, err := json.Marshal(workingSet)
	if err != nil {
		return fmt.Errorf("encode guest memory working set: %w", err)
	}
	if err := atomicfile.Replace(path, data, memoryWorkingSetFileMode); err != nil {
		return fmt.Errorf("write guest memory working set: %w", err)
	}
	if err := atomicfile.CommitReplaced(path); err != nil {
		return fmt.Errorf("commit guest memory working set: %w", err)
	}
	return nil
}
