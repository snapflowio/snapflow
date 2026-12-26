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

package hcs

import (
	"bytes"
	"encoding/binary"
	"errors"
	"fmt"
	"io"
	"os"
	"time"
)

type diskFormat int

const (
	rawDisk diskFormat = iota
	footedDisk
)

func EnsureVirtualDisk(path string) error {
	format, size, err := inspectDisk(path)
	if err != nil || format != rawDisk {
		return err
	}
	footer, err := newDiskFooter(size, time.Now())
	if err != nil {
		return fmt.Errorf("describe disk %s: %w", path, err)
	}
	return editDisk(path, func(file *os.File) error {
		_, err := file.WriteAt(footer, size)
		return err
	})
}

func RemoveDiskFooter(path string) error {
	format, size, err := inspectDisk(path)
	if err != nil || format != footedDisk {
		return err
	}
	return editDisk(path, func(file *os.File) error { return file.Truncate(size) })
}

func DiskBytes(path string) (int64, error) {
	_, size, err := inspectDisk(path)
	return size, err
}

func inspectDisk(path string) (format diskFormat, size int64, returnErr error) {
	file, err := os.Open(path)
	if err != nil {
		return rawDisk, 0, fmt.Errorf("open disk %s: %w", path, err)
	}
	defer func() { returnErr = errors.Join(returnErr, file.Close()) }()
	information, err := file.Stat()
	if err != nil {
		return rawDisk, 0, fmt.Errorf("inspect disk %s: %w", path, err)
	}
	format, err = detectFormat(file, information.Size())
	if err != nil {
		return rawDisk, 0, fmt.Errorf("inspect disk %s: %w", path, err)
	}
	if format == footedDisk {
		return format, information.Size() - diskFooterBytes, nil
	}
	return format, information.Size(), nil
}

func detectFormat(file io.ReaderAt, size int64) (diskFormat, error) {
	if size%diskAlignmentBytes != diskFooterBytes {
		return rawDisk, nil
	}
	footer := make([]byte, diskFooterBytes)
	if _, err := file.ReadAt(footer, size-diskFooterBytes); err != nil && !errors.Is(err, io.EOF) {
		return rawDisk, err
	}
	if !bytes.HasPrefix(footer, []byte(diskFooterCookie)) {
		return rawDisk, errors.New("the disk length leaves room for a virtual disk footer but none is present")
	}
	if binary.BigEndian.Uint32(footer[footerChecksum:]) != diskChecksum(footer) {
		return rawDisk, errors.New("the virtual disk footer has a wrong checksum")
	}
	return footedDisk, nil
}

func editDisk(path string, edit func(*os.File) error) (returnErr error) {
	file, err := os.OpenFile(path, os.O_RDWR, 0)
	if err != nil {
		return fmt.Errorf("open disk %s for writing: %w", path, err)
	}
	defer func() { returnErr = errors.Join(returnErr, file.Close()) }()
	if err := edit(file); err != nil {
		return fmt.Errorf("convert disk %s: %w", path, err)
	}
	if err := file.Sync(); err != nil {
		return fmt.Errorf("sync disk %s: %w", path, err)
	}
	return nil
}
