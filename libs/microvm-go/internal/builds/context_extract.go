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

package builds

import (
	"archive/tar"
	"compress/gzip"
	"errors"
	"fmt"
	"io"
	"os"
	"path"
	"strings"

	"github.com/snapflowio/microvm-go/internal/fileio"
)

func extractTarArchive(archivePath, root string, maxExpandedBytes int64, maxEntries int) (returnErr error) {
	file, err := os.Open(archivePath)
	if err != nil {
		return fmt.Errorf("open build context archive: %w", err)
	}
	defer func() {
		if closeErr := file.Close(); closeErr != nil {
			returnErr = errors.Join(returnErr, fmt.Errorf("close build context archive: %w", closeErr))
		}
	}()
	archiveReader, closeStream, err := openArchiveStream(file)
	if err != nil {
		return err
	}
	defer func() {
		returnErr = errors.Join(returnErr, closeStream())
	}()
	rootFS, err := os.OpenRoot(root)
	if err != nil {
		return fmt.Errorf("open build context root: %w", err)
	}
	defer func() {
		if closeErr := rootFS.Close(); closeErr != nil {
			returnErr = errors.Join(returnErr, fmt.Errorf("close build context root: %w", closeErr))
		}
	}()
	extractor := contextExtractor{
		root:             rootFS,
		reader:           tar.NewReader(archiveReader),
		maxExpandedBytes: maxExpandedBytes,
		maxEntries:       maxEntries,
	}
	return extractor.extractAll()
}

func openArchiveStream(file *os.File) (io.Reader, func() error, error) {
	magic := make([]byte, len(gzipMagic))
	read, err := io.ReadFull(file, magic)
	if err != nil && !errors.Is(err, io.ErrUnexpectedEOF) {
		return nil, nil, fmt.Errorf("read build context archive header: %w", err)
	}
	if _, err := file.Seek(0, io.SeekStart); err != nil {
		return nil, nil, fmt.Errorf("rewind build context archive: %w", err)
	}
	if read != len(gzipMagic) || string(magic) != gzipMagic {
		return file, func() error { return nil }, nil
	}
	gzipReader, err := gzip.NewReader(file)
	if err != nil {
		return nil, nil, fmt.Errorf("open compressed build context stream: %w", err)
	}
	return gzipReader, func() error {
		return fileio.Close(gzipReader, "compressed build context stream")
	}, nil
}

type contextExtractor struct {
	root             *os.Root
	reader           *tar.Reader
	maxExpandedBytes int64
	maxEntries       int
	expandedBytes    int64
	entries          int
}

func (extractor *contextExtractor) extractAll() error {
	for {
		header, err := extractor.reader.Next()
		if errors.Is(err, io.EOF) {
			return nil
		}
		if err != nil {
			return fmt.Errorf("read build context tar entry: %w", err)
		}
		if err := extractor.extractEntry(header); err != nil {
			return contextEntryError(err)
		}
	}
}

func (extractor *contextExtractor) extractEntry(header *tar.Header) error {
	extractor.entries++
	if extractor.entries > extractor.maxEntries {
		return invalidContextf("build context contains more than %d entries", extractor.maxEntries)
	}
	name, err := safeArchivePath(header.Name)
	if err != nil {
		return err
	}
	if name == archiveRootEntry {
		if header.Typeflag != tar.TypeDir {
			return invalidContextf("unsafe build context path %q", header.Name)
		}
		return nil
	}
	mode := os.FileMode(header.Mode).Perm()
	switch header.Typeflag {
	case tar.TypeDir:
		if err := extractor.root.MkdirAll(name, mode); err != nil {
			return fmt.Errorf("create context directory %s: %w", name, err)
		}
		return nil
	case tar.TypeReg:
		return extractor.extractRegular(name, mode, header.Size)
	case tar.TypeSymlink:
		return extractor.extractSymlink(name, header.Linkname)
	default:
		return invalidContextf("unsupported build context entry %s type %d", header.Name, header.Typeflag)
	}
}

func (extractor *contextExtractor) extractSymlink(name, target string) error {
	if err := safeSymlinkTarget(name, target); err != nil {
		return err
	}
	if err := extractor.ensureParent(name); err != nil {
		return err
	}
	if err := extractor.root.Symlink(target, name); err != nil {
		return fmt.Errorf("create context symlink %s: %w", name, err)
	}
	return nil
}

func (extractor *contextExtractor) ensureParent(name string) error {
	parent := path.Dir(name)
	if parent == archiveRootEntry {
		return nil
	}
	if err := extractor.root.MkdirAll(parent, contextParentDirMode); err != nil {
		return fmt.Errorf("create context parent of %s: %w", name, err)
	}
	return nil
}

func (extractor *contextExtractor) extractRegular(name string, mode os.FileMode, size int64) error {
	if size < 0 || size > extractor.maxExpandedBytes-extractor.expandedBytes {
		return invalidContextf("build context exceeds %d byte expanded limit", extractor.maxExpandedBytes)
	}
	if err := extractor.ensureParent(name); err != nil {
		return err
	}
	file, err := extractor.root.OpenFile(name, os.O_CREATE|os.O_TRUNC|os.O_WRONLY, mode)
	if err != nil {
		return fmt.Errorf("create context file %s: %w", name, err)
	}
	written, copyErr := io.CopyN(file, extractor.reader, size)
	if copyErr != nil {
		return errors.Join(fmt.Errorf("write context file %s: %w", name, copyErr), file.Close())
	}
	if written != size {
		return errors.Join(fmt.Errorf("write context file %s: expected %d bytes, wrote %d", name, size, written), file.Close())
	}
	if err := file.Close(); err != nil {
		return fmt.Errorf("close context file %s: %w", name, err)
	}
	extractor.expandedBytes += written
	return nil
}

func safeArchivePath(name string) (string, error) {
	if strings.ContainsRune(name, '\x00') || strings.Contains(name, `\`) || strings.HasPrefix(name, "/") {
		return "", invalidContextf("unsafe build context path %q", name)
	}
	clean := path.Clean(name)
	if escapesArchiveRoot(clean) {
		return "", invalidContextf("unsafe build context path %q", name)
	}
	return clean, nil
}

func safeSymlinkTarget(name, target string) error {
	if target == "" || strings.ContainsRune(target, '\x00') || strings.Contains(target, `\`) || path.IsAbs(target) {
		return invalidContextf("build context symlink %s must point to a relative path inside the context", name)
	}
	if escapesArchiveRoot(path.Join(path.Dir(name), target)) {
		return invalidContextf("build context symlink %s points outside the context", name)
	}
	return nil
}

func escapesArchiveRoot(clean string) bool {
	return clean == ".." || strings.HasPrefix(clean, "../")
}
