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
	"encoding/binary"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"

	"github.com/snapflowio/microvm-go/internal/atomicfile"
	"github.com/snapflowio/microvm-go/internal/filemode"
	"github.com/snapflowio/microvm-go/internal/hosttool"
	"github.com/snapflowio/microvm-go/internal/resourcecleanup"
)

const (
	BlockSize              int64  = 4096
	blockSizeArgument             = "4096"
	fsckMaxCorrectedExit          = 1
	stagingSuffix                 = ".staging"
	superblockOffset              = 1024
	superblockMagicOffset         = 0x38
	superblockCompatOffset        = 0x5C
	superblockCompatBytes         = 4
	superblockReadBytes           = superblockCompatOffset + superblockCompatBytes
	superblockMagic        uint16 = 0xEF53
	compatHasJournal       uint32 = 0x4
	hasJournalFeature             = "has_journal"
)

func AlignToBlock(size int64) int64 {
	if size%BlockSize == 0 {
		return size
	}
	return ((size / BlockSize) + 1) * BlockSize
}

func Format(ctx context.Context, path string, sizeBytes int64) error {
	file, err := os.OpenFile(path, os.O_CREATE|os.O_TRUNC|os.O_WRONLY, filemode.PrivateFile)
	if err != nil {
		return fmt.Errorf("create ext4 disk: %w", err)
	}
	if err := file.Truncate(sizeBytes); err != nil {
		return errors.Join(fmt.Errorf("size ext4 disk: %w", err), resourcecleanup.Close(file, "ext4 disk"))
	}
	if err := file.Close(); err != nil {
		return fmt.Errorf("close ext4 disk: %w", err)
	}
	mkfsPath, err := MkfsPath()
	if err != nil {
		return err
	}
	output, err := exec.CommandContext(context.WithoutCancel(ctx), mkfsPath, "-q", "-b", blockSizeArgument, "-F", path).CombinedOutput()
	if err != nil {
		return fmt.Errorf("format ext4 disk: %w", hosttool.Failure(err, string(output)))
	}
	return nil
}

func Create(ctx context.Context, path string, sizeBytes int64, prepare func(string) error) (returnErr error) {
	if sizeBytes <= 0 {
		return errors.New("ext4 disk size must be positive")
	}
	directory := filepath.Dir(path)
	if err := os.MkdirAll(directory, filemode.SharedDirectory); err != nil {
		return fmt.Errorf("create ext4 disk directory: %w", err)
	}
	staging := path + stagingSuffix
	installed := false
	defer func() {
		if !installed {
			returnErr = errors.Join(returnErr, resourcecleanup.Remove(staging, "ext4 disk staging file"))
		}
	}()
	if err := Format(ctx, staging, AlignToBlock(sizeBytes)); err != nil {
		return err
	}
	if prepare != nil {
		if err := prepare(staging); err != nil {
			return err
		}
	}
	if err := atomicfile.Commit(staging); err != nil {
		return fmt.Errorf("commit ext4 disk: %w", err)
	}
	if err := os.Rename(staging, path); err != nil {
		return fmt.Errorf("install ext4 disk: %w", err)
	}
	installed = true
	if err := atomicfile.Commit(path); err != nil {
		return fmt.Errorf("commit installed ext4 disk: %w", err)
	}
	return nil
}

func Grow(ctx context.Context, path string) error {
	detached := context.WithoutCancel(ctx)
	fsckPath, err := FsckPath()
	if err != nil {
		return err
	}
	fsckOutput, fsckErr := exec.CommandContext(detached, fsckPath, "-f", "-p", path).CombinedOutput()
	if fsckErr != nil {
		var exitError *exec.ExitError
		if !errors.As(fsckErr, &exitError) || exitError.ExitCode() > fsckMaxCorrectedExit {
			return fmt.Errorf("check ext4 filesystem before growth: %w", hosttool.Failure(fsckErr, string(fsckOutput)))
		}
	}
	resizePath, err := ResizePath()
	if err != nil {
		return err
	}
	resizeOutput, err := exec.CommandContext(detached, resizePath, path).CombinedOutput()
	if err != nil {
		return fmt.Errorf("grow ext4 filesystem: %w", hosttool.Failure(err, string(resizeOutput)))
	}
	return nil
}

func EnsureJournal(ctx context.Context, path string) error {
	journaled, err := hasJournal(path)
	if err != nil || journaled {
		return err
	}
	tunePath, err := TunePath()
	if err != nil {
		return err
	}
	output, err := exec.CommandContext(context.WithoutCancel(ctx), tunePath, "-O", hasJournalFeature, path).CombinedOutput()
	if err != nil {
		return fmt.Errorf("add a journal to ext4 filesystem: %w", hosttool.Failure(err, string(output)))
	}
	return nil
}

func hasJournal(path string) (journaled bool, returnErr error) {
	file, err := os.Open(path)
	if err != nil {
		return false, fmt.Errorf("open ext4 disk: %w", err)
	}
	defer func() {
		returnErr = errors.Join(returnErr, resourcecleanup.Close(file, "ext4 disk"))
	}()
	superblock := make([]byte, superblockReadBytes)
	if _, err := io.ReadFull(io.NewSectionReader(file, superblockOffset, superblockReadBytes), superblock); err != nil {
		return false, fmt.Errorf("read ext4 superblock: %w", err)
	}
	if binary.LittleEndian.Uint16(superblock[superblockMagicOffset:]) != superblockMagic {
		return false, errors.New("disk does not contain an ext4 filesystem")
	}
	return binary.LittleEndian.Uint32(superblock[superblockCompatOffset:])&compatHasJournal != 0, nil
}
