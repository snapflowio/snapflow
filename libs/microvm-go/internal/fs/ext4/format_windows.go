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

package ext4

import (
	"context"
	"errors"
	"fmt"
	"os"

	"github.com/diskfs/go-diskfs/backend/file"
	"github.com/diskfs/go-diskfs/filesystem/ext4"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
)

const (
	sectorBytes         int64 = 512
	sectorsPerBlock           = uint8(BlockSize / sectorBytes)
	blocksPerGroup      int64 = 8 * BlockSize
	minimumGroupBlocks  int64 = 4096
	filesystemDiskStart int64 = 0
)

func writeFilesystem(ctx context.Context, path string, sizeBytes int64) (returnErr error) {
	if err := ctx.Err(); err != nil {
		return err
	}
	disk, err := os.OpenFile(path, os.O_RDWR, 0)
	if err != nil {
		return fmt.Errorf("open blank disk: %w", err)
	}
	defer func() { returnErr = errors.Join(returnErr, fileio.Close(disk, "ext4 disk")) }()
	storage := &blankDisk{Storage: file.New(disk, false), written: make(map[int64]struct{})}
	_, err = ext4.Create(storage, usableBytes(sizeBytes), filesystemDiskStart, sectorBytes, &ext4.Params{
		SectorsPerBlock: sectorsPerBlock,
		Features: []ext4.FeatureOpt{
			ext4.WithFeatureMetadataChecksums(true),
			ext4.WithFeatureDirectoryIndices(true),
			ext4.WithFeatureLargeSubdirectoryCount(true),
			ext4.WithFeatureLargeInodes(true),
			ext4.WithFeatureReservedGDTBlocksForExpansion(false),
		},
	})
	return err
}

func usableBytes(sizeBytes int64) int64 {
	blocks := sizeBytes / BlockSize
	lastGroup := blocks % blocksPerGroup
	if blocks > blocksPerGroup && lastGroup < minimumGroupBlocks {
		blocks -= lastGroup
	}
	return blocks * BlockSize
}
