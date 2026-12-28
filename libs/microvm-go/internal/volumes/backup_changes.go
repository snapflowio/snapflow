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

package volumes

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"os"
	"slices"
	"sync/atomic"

	"golang.org/x/sync/errgroup"
)

var errScratchExceeded = errors.New("the changed volume data exceeds the reserved backup scratch space")

type blockState struct {
	entry     BackupEntry
	holdsData bool
	changed   bool
}

type volumeChanges struct {
	sizeBytes    int64
	changedBytes int64
	blocks       []blockState
}

func (c volumeChanges) maximumPackBytes() int64 {
	var blocks int64
	for _, block := range c.blocks {
		if block.changed {
			blocks++
		}
	}
	return blocks * maxChunkBytes
}

type changeScan struct {
	base       map[int64]BackupEntry
	workers    int
	limitBytes int64
	keep       func(index int64, block []byte) error
}

func (s changeScan) run(ctx context.Context, source *os.File, sizeBytes int64) (volumeChanges, error) {
	indexes, err := dataBlockIndexes(source, sizeBytes)
	if err != nil {
		return volumeChanges{}, err
	}
	pass := &scanPass{
		changeScan: s, source: source, sizeBytes: sizeBytes, indexes: indexes,
		blocks: make([]blockState, len(indexes)), zero: make([]byte, BlockSize),
	}
	group, groupCtx := errgroup.WithContext(ctx)
	for range min(s.workers, len(indexes)) {
		group.Go(func() error { return pass.work(groupCtx) })
	}
	if err := group.Wait(); err != nil {
		return volumeChanges{}, err
	}
	return volumeChanges{
		sizeBytes: sizeBytes, changedBytes: pass.changedBytes.Load(),
		blocks: slices.DeleteFunc(pass.blocks, func(block blockState) bool { return !block.holdsData }),
	}, nil
}

type scanPass struct {
	changeScan
	source       io.ReaderAt
	sizeBytes    int64
	indexes      []int64
	blocks       []blockState
	zero         []byte
	next         atomic.Int64
	changedBytes atomic.Int64
}

func (p *scanPass) work(ctx context.Context) error {
	buffer := make([]byte, BlockSize)
	for {
		position := p.next.Add(1) - 1
		if position >= int64(len(p.indexes)) {
			return nil
		}
		if ctx.Err() != nil {
			return context.Cause(ctx)
		}
		index := p.indexes[position]
		state, err := p.visit(index, buffer[:blockLength(p.sizeBytes, index)])
		if err != nil {
			return err
		}
		p.blocks[position] = state
	}
}

func (p *scanPass) visit(index int64, content []byte) (blockState, error) {
	if _, err := p.source.ReadAt(content, index*BlockSize); err != nil {
		return blockState{}, fmt.Errorf("read volume block %d: %w", index, err)
	}
	if bytes.Equal(content, p.zero[:len(content)]) {
		return blockState{}, nil
	}
	sum := blockDigest(content)
	if previous, exists := p.base[index]; exists && previous.SHA256 == sum {
		return blockState{entry: previous, holdsData: true}, nil
	}
	if p.changedBytes.Add(int64(len(content))) > p.limitBytes {
		return blockState{}, errScratchExceeded
	}
	if err := p.keep(index, content); err != nil {
		return blockState{}, err
	}
	return blockState{entry: BackupEntry{Index: index, SHA256: sum}, holdsData: true, changed: true}, nil
}

func blockDigest(content []byte) string {
	digest := sha256.Sum256(content)
	return hex.EncodeToString(digest[:])
}

func discardBlock(int64, []byte) error { return nil }

func dataBlockIndexes(file *os.File, sizeBytes int64) ([]int64, error) {
	var indexes []int64
	err := forEachDataBlock(file, sizeBytes, func(index int64) error {
		indexes = append(indexes, index)
		return nil
	})
	return indexes, err
}
