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

package rootfsexport

import (
	"archive/tar"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
	"syscall"

	"github.com/klauspost/compress/zstd"
	"github.com/snapflowio/microvm-go/internal/resourcecleanup"
	"golang.org/x/sys/unix"
)

const (
	paxXattrPrefix   = "SCHILY.xattr."
	singleLinkCount  = 1
	xattrNameDivider = "\x00"
	tarBlockBytes    = 512
	ustarMaximumSize = 1<<33 - 1
)

type inodeKey struct {
	device uint64
	inode  uint64
}

type rootfsArchive struct {
	root      string
	writer    *tar.Writer
	links     map[inodeKey]string
	measuring bool
	dataBytes int64
}

type byteCounter struct {
	written int64
}

func (counter *byteCounter) Write(content []byte) (int, error) {
	counter.written += int64(len(content))
	return len(content), nil
}

func WriteArchive(root string, destination io.Writer) error {
	encoder, err := zstd.NewWriter(destination, zstd.WithEncoderLevel(zstd.SpeedFastest))
	if err != nil {
		return fmt.Errorf("create root filesystem archive compressor: %w", err)
	}
	archive := &rootfsArchive{root: root, writer: tar.NewWriter(encoder), links: make(map[inodeKey]string)}
	walkErr := filepath.Walk(root, archive.add)
	if err := errors.Join(walkErr, archive.writer.Close(), encoder.Close()); err != nil {
		return fmt.Errorf("write root filesystem archive: %w", err)
	}
	return nil
}

func MeasureArchive(root string) (int64, error) {
	counter := &byteCounter{}
	archive := &rootfsArchive{root: root, writer: tar.NewWriter(counter), links: make(map[inodeKey]string), measuring: true}
	walkErr := filepath.Walk(root, archive.add)
	if err := errors.Join(walkErr, archive.writer.Close()); err != nil {
		return 0, fmt.Errorf("measure root filesystem archive: %w", err)
	}
	return counter.written + archive.dataBytes, nil
}

func (archive *rootfsArchive) add(path string, info os.FileInfo, walkErr error) error {
	if walkErr != nil {
		return walkErr
	}
	rel, err := filepath.Rel(archive.root, path)
	if err != nil {
		return fmt.Errorf("compute archive relative path: %w", err)
	}
	if rel == "." || info.Mode()&os.ModeSocket != 0 {
		return nil
	}
	header, err := rootfsEntryHeader(path, rel, info)
	if err != nil {
		return err
	}
	linked := archive.hardLink(header, info)
	if archive.measuring {
		return archive.measure(header)
	}
	if err := archive.writer.WriteHeader(header); err != nil {
		return fmt.Errorf("write tar header %s: %w", path, err)
	}
	if linked || !info.Mode().IsRegular() {
		return nil
	}
	return archive.copyFile(path)
}

func (archive *rootfsArchive) measure(header *tar.Header) error {
	if header.Size > ustarMaximumSize {
		archive.dataBytes += tarBlockBytes
	}
	archive.dataBytes += (header.Size + tarBlockBytes - 1) / tarBlockBytes * tarBlockBytes
	header.Size = 0
	if err := archive.writer.WriteHeader(header); err != nil {
		return fmt.Errorf("measure tar header %s: %w", header.Name, err)
	}
	return nil
}

func (archive *rootfsArchive) hardLink(header *tar.Header, info os.FileInfo) bool {
	stat, ok := info.Sys().(*syscall.Stat_t)
	if !ok || !info.Mode().IsRegular() || stat.Nlink <= singleLinkCount {
		return false
	}
	key := inodeKey{device: stat.Dev, inode: stat.Ino}
	if first, seen := archive.links[key]; seen {
		header.Typeflag = tar.TypeLink
		header.Linkname = first
		header.Size = 0
		return true
	}
	archive.links[key] = header.Name
	return false
}

func (archive *rootfsArchive) copyFile(path string) error {
	source, err := os.Open(path)
	if err != nil {
		return fmt.Errorf("open archive file %s: %w", path, err)
	}
	if _, err := io.Copy(archive.writer, source); err != nil {
		return errors.Join(fmt.Errorf("write archive file %s: %w", path, err), resourcecleanup.Close(source, path))
	}
	if err := source.Close(); err != nil {
		return fmt.Errorf("close archive file %s: %w", path, err)
	}
	return nil
}

func rootfsEntryHeader(path, rel string, info os.FileInfo) (*tar.Header, error) {
	var link string
	if info.Mode()&os.ModeSymlink != 0 {
		target, err := os.Readlink(path)
		if err != nil {
			return nil, fmt.Errorf("read archive symlink %s: %w", path, err)
		}
		link = target
	}
	header, err := tar.FileInfoHeader(info, link)
	if err != nil {
		return nil, fmt.Errorf("create tar header %s: %w", path, err)
	}
	header.Name = filepath.ToSlash(rel)
	xattrs, err := readExtendedAttributes(path)
	if err != nil {
		return nil, fmt.Errorf("read extended attributes for %s: %w", path, err)
	}
	if len(xattrs) > 0 {
		header.Format = tar.FormatPAX
		header.PAXRecords = make(map[string]string, len(xattrs))
		for name, value := range xattrs {
			header.PAXRecords[paxXattrPrefix+name] = string(value)
		}
	}
	return header, nil
}

func readExtendedAttributes(path string) (map[string][]byte, error) {
	bufferSize, err := unix.Llistxattr(path, nil)
	if errors.Is(err, unix.ENOTSUP) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	if bufferSize == 0 {
		return nil, nil
	}
	namesBuffer := make([]byte, bufferSize)
	readSize, err := unix.Llistxattr(path, namesBuffer)
	if err != nil {
		return nil, err
	}
	attributes := make(map[string][]byte)
	for _, name := range strings.Split(string(namesBuffer[:readSize]), xattrNameDivider) {
		if name == "" {
			continue
		}
		valueSize, err := unix.Lgetxattr(path, name, nil)
		if err != nil {
			return nil, fmt.Errorf("size attribute %s: %w", name, err)
		}
		value := make([]byte, valueSize)
		if valueSize > 0 {
			actualSize, err := unix.Lgetxattr(path, name, value)
			if err != nil {
				return nil, fmt.Errorf("read attribute %s: %w", name, err)
			}
			value = value[:actualSize]
		}
		attributes[name] = value
	}
	return attributes, nil
}
