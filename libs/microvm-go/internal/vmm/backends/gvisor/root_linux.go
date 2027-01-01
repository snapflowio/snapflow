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

package gvisor

import (
	"bufio"
	"compress/gzip"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"strconv"

	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/guest/config"
)

const (
	archiveMagic          = "070701"
	archiveEnd            = "TRAILER!!!"
	archiveFields         = 13
	archiveFieldBytes     = 8
	archiveHeaderBytes    = len(archiveMagic) + archiveFields*archiveFieldBytes
	archiveAlignment      = 4
	archiveModeField      = 1
	archiveSizeField      = 6
	archiveNameField      = 11
	archiveTypeMask       = 0o170000
	archiveDirectory      = 0o040000
	archiveRegular        = 0o100000
	archiveMaximumName    = 4096
	archiveMaximumFile    = 128 << 20
	hexadecimal           = 16
	fieldBits             = 32
	rootPattern           = "unpacking-*"
	publishedRootMode     = 0o755
	unpackedFileOpenFlags = os.O_CREATE | os.O_EXCL | os.O_WRONLY
)

func unpackRoot(initrd, directory string) (_ string, returnErr error) {
	archive, err := os.Open(initrd)
	if err != nil {
		return "", fmt.Errorf("open the guest archive: %w", err)
	}
	defer func() { returnErr = errors.Join(returnErr, fileio.Close(archive, "the guest archive")) }()
	digest := sha256.New()
	if _, err := io.Copy(digest, archive); err != nil {
		return "", fmt.Errorf("read the guest archive: %w", err)
	}
	root := filepath.Join(directory, hex.EncodeToString(digest.Sum(nil)))
	if _, err := os.Stat(root); err == nil {
		return root, nil
	} else if !errors.Is(err, fs.ErrNotExist) {
		return "", fmt.Errorf("inspect the guest root: %w", err)
	}
	if _, err := archive.Seek(0, io.SeekStart); err != nil {
		return "", fmt.Errorf("rewind the guest archive: %w", err)
	}
	if err := os.MkdirAll(directory, publishedRootMode); err != nil {
		return "", fmt.Errorf("create the guest root directory: %w", err)
	}
	staging, err := os.MkdirTemp(directory, rootPattern)
	if err != nil {
		return "", fmt.Errorf("create a staging directory: %w", err)
	}
	if err := unpackInto(staging, archive); err != nil {
		return "", errors.Join(err, os.RemoveAll(staging))
	}
	provided := filepath.Join(staging, guestconfig.ProvidedDirectory)
	if err := errors.Join(os.Mkdir(provided, publishedRootMode), os.Chmod(provided, publishedRootMode)); err != nil {
		return "", errors.Join(fmt.Errorf("prepare the guest root: %w", err), os.RemoveAll(staging))
	}
	if err := publishRoot(staging, root); err != nil {
		return "", errors.Join(err, os.RemoveAll(staging))
	}
	return root, nil
}

func publishRoot(staging, root string) error {
	if err := os.Chmod(staging, publishedRootMode); err != nil {
		return fmt.Errorf("publish the guest root: %w", err)
	}
	err := os.Rename(staging, root)
	if errors.Is(err, fs.ErrExist) {
		return os.RemoveAll(staging)
	}
	if err != nil {
		return fmt.Errorf("publish the guest root: %w", err)
	}
	return nil
}

func unpackInto(directory string, archive io.Reader) (returnErr error) {
	compressed, err := gzip.NewReader(archive)
	if err != nil {
		return fmt.Errorf("decompress the guest archive: %w", err)
	}
	defer func() { returnErr = errors.Join(returnErr, compressed.Close()) }()
	root, err := os.OpenRoot(directory)
	if err != nil {
		return fmt.Errorf("open the staging directory: %w", err)
	}
	defer func() { returnErr = errors.Join(returnErr, root.Close()) }()
	reader := bufio.NewReader(compressed)
	for {
		entry, err := readArchiveEntry(reader)
		if err != nil {
			return fmt.Errorf("read the guest archive: %w", err)
		}
		if entry.name == archiveEnd {
			return nil
		}
		if err := entry.unpack(root, reader); err != nil {
			return fmt.Errorf("unpack %s: %w", entry.name, err)
		}
	}
}

type archiveEntry struct {
	name string
	mode uint32
	size int64
}

func readArchiveEntry(reader *bufio.Reader) (archiveEntry, error) {
	header := make([]byte, archiveHeaderBytes)
	if _, err := io.ReadFull(reader, header); err != nil {
		return archiveEntry{}, err
	}
	if string(header[:len(archiveMagic)]) != archiveMagic {
		return archiveEntry{}, errors.New("the archive has an unknown format")
	}
	var fields [archiveFields]uint32
	for index := range fields {
		start := len(archiveMagic) + index*archiveFieldBytes
		value, err := strconv.ParseUint(string(header[start:start+archiveFieldBytes]), hexadecimal, fieldBits)
		if err != nil {
			return archiveEntry{}, fmt.Errorf("parse an archive header: %w", err)
		}
		fields[index] = uint32(value)
	}
	if fields[archiveNameField] == 0 || fields[archiveNameField] > archiveMaximumName || fields[archiveSizeField] > archiveMaximumFile {
		return archiveEntry{}, errors.New("an archive entry is out of range")
	}
	name := make([]byte, fields[archiveNameField])
	if _, err := io.ReadFull(reader, name); err != nil {
		return archiveEntry{}, err
	}
	if err := skipPadding(reader, archiveHeaderBytes+len(name)); err != nil {
		return archiveEntry{}, err
	}
	return archiveEntry{name: string(name[:len(name)-1]), mode: fields[archiveModeField], size: int64(fields[archiveSizeField])}, nil
}

func (entry archiveEntry) unpack(root *os.Root, reader *bufio.Reader) error {
	permissions := fs.FileMode(entry.mode).Perm()
	switch entry.mode & archiveTypeMask {
	case archiveDirectory:
		if entry.name == "." {
			return nil
		}
		return errors.Join(root.MkdirAll(entry.name, permissions), root.Chmod(entry.name, permissions))
	case archiveRegular:
	default:
		return fmt.Errorf("the archive entry type %o is not supported", entry.mode&archiveTypeMask)
	}
	file, err := root.OpenFile(entry.name, unpackedFileOpenFlags, permissions)
	if err != nil {
		return err
	}
	_, copyErr := io.CopyN(file, reader, entry.size)
	if err := errors.Join(copyErr, file.Chmod(permissions), file.Close()); err != nil {
		return err
	}
	return skipPadding(reader, int(entry.size))
}

func skipPadding(reader *bufio.Reader, length int) error {
	_, err := reader.Discard((archiveAlignment - length%archiveAlignment) % archiveAlignment)
	return err
}
