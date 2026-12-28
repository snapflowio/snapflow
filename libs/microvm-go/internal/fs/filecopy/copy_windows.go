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

//go:build windows

package filecopy

import (
	"context"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"

	"golang.org/x/sys/windows"

	"github.com/snapflowio/microvm-go/internal/fs/fileio"
)

func copyRegularFileReflink(string, string, fs.FileMode) error {
	return ErrReflinkUnsupported
}

func copyRegularFileSparse(ctx context.Context, srcPath, dstPath string, perms fs.FileMode) (retErr error) {
	src, err := os.Open(srcPath)
	if err != nil {
		return err
	}
	defer func() {
		retErr = errors.Join(retErr, fileio.Close(src, "sparse copy source file"))
	}()
	info, err := src.Stat()
	if err != nil {
		return fmt.Errorf("stat source file: %w", err)
	}
	dst, err := os.OpenFile(dstPath, os.O_CREATE|os.O_EXCL|os.O_WRONLY, perms)
	if err != nil {
		return err
	}
	defer func() {
		if cerr := dst.Close(); retErr == nil && cerr != nil {
			retErr = cerr
		}
		if retErr != nil {
			retErr = errors.Join(retErr, fileio.Remove(dstPath, "incomplete destination"))
		}
	}()
	if err := fileio.MarkSparse(dst); err != nil {
		if errors.Is(err, windows.ERROR_INVALID_FUNCTION) {
			return fmt.Errorf("%w: %w", ErrSparseUnsupported, err)
		}
		return err
	}
	size := info.Size()
	if err := dst.Truncate(size); err != nil {
		return fmt.Errorf("size destination file: %w", err)
	}
	return copyAllocatedRanges(ctx, src, dst, size)
}

func copyAllocatedRanges(ctx context.Context, src, dst *os.File, size int64) error {
	for offset := int64(0); offset < size; {
		ranges, more, err := fileio.AllocatedRanges(src, offset, size-offset)
		if err != nil {
			return err
		}
		for _, data := range ranges {
			end := min(data.Offset+data.Length, size)
			if err := copyRange(ctx, src, dst, data.Offset, end-data.Offset); err != nil {
				return err
			}
			offset = end
		}
		if !more {
			return nil
		}
	}
	return nil
}

func copyRange(ctx context.Context, src, dst *os.File, offset, length int64) error {
	copied, err := io.Copy(io.NewOffsetWriter(dst, offset), cancelableReader{ctx: ctx, reader: io.NewSectionReader(src, offset, length)})
	if err != nil {
		return fmt.Errorf("copy allocated range at %d: %w", offset, err)
	}
	if copied != length {
		return fmt.Errorf("copy allocated range at %d: %w", offset, io.ErrUnexpectedEOF)
	}
	return nil
}
