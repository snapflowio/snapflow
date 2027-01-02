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

package sourcetree

import (
	"archive/zip"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"math"
	"os"
	"slices"
	"strings"

	"github.com/docker/go-units"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
)

const (
	zipMagic                    = "PK\x03\x04"
	zipEncryptedFlag            = 0x1
	zipCreatorSystemShift       = 8
	zipCreatorUnix              = 3
	zipCreatorMacOS             = 19
	zipMetadataDirectory        = "__MACOSX"
	maxZipDirectoryBytes  int64 = 32 * units.MiB
	maxSymlinkTargetBytes       = 4096
	zipExecutableBits           = 0o111
	zipFileMode                 = 0o644
	zipExecutableFileMode       = 0o755
)

type zipEntry struct {
	file *zip.File
	name string
}

func extractZip(file *os.File, root string, expansion *ArchiveExpansion) error {
	reader, err := openZip(file, expansion)
	if err != nil {
		return err
	}
	entries, err := zipEntries(reader.File, expansion.NamedTops)
	if err != nil {
		return err
	}
	return extractInto(root, expansion, func(extractor *contextExtractor) error {
		for _, entry := range entries {
			if err := expansion.addEntry(); err != nil {
				return err
			}
			if err := extractor.extractZipEntry(entry); err != nil {
				return contextEntryError(err)
			}
		}
		return nil
	})
}

type zipDirectoryReader struct {
	source    io.ReaderAt
	remaining int64
	opened    bool
}

var errZipDirectoryTooLarge = errors.New("its list of files is too large")

func (reader *zipDirectoryReader) ReadAt(buffer []byte, offset int64) (int, error) {
	if !reader.opened {
		reader.remaining -= int64(len(buffer))
		if reader.remaining < 0 {
			return 0, errZipDirectoryTooLarge
		}
	}
	return reader.source.ReadAt(buffer, offset)
}

func openZip(file *os.File, expansion *ArchiveExpansion) (*zip.Reader, error) {
	info, err := file.Stat()
	if err != nil {
		return nil, fmt.Errorf("inspect the zip file: %w", err)
	}
	source := &zipDirectoryReader{source: file, remaining: maxZipDirectoryBytes}
	reader, err := zip.NewReader(source, info.Size())
	if err != nil {
		return nil, InvalidContextf("the zip file cannot be opened: %w", err)
	}
	source.opened = true
	return reader, nil
}

func zipEntries(files []*zip.File, namedTops []string) ([]zipEntry, error) {
	entries := make([]zipEntry, 0, len(files))
	for _, file := range files {
		name, err := safeArchivePath(strings.ReplaceAll(file.Name, `\`, "/"))
		if err != nil {
			return nil, err
		}
		if TopDirectory(name) != zipMetadataDirectory {
			entries = append(entries, zipEntry{file: file, name: name})
		}
	}
	return withoutSharedDirectory(entries, namedTops), nil
}

func TopDirectory(name string) string {
	top, _, _ := strings.Cut(name, "/")
	return top
}

func withoutSharedDirectory(entries []zipEntry, namedTops []string) []zipEntry {
	if len(entries) == 0 {
		return entries
	}
	shared := TopDirectory(entries[0].name)
	if slices.Contains(namedTops, shared) {
		return entries
	}
	for _, entry := range entries {
		if TopDirectory(entry.name) != shared || (entry.name == shared && !entry.isDirectory()) {
			return entries
		}
	}
	nested := make([]zipEntry, 0, len(entries))
	for _, entry := range entries {
		if name, found := strings.CutPrefix(entry.name, shared+"/"); found {
			nested = append(nested, zipEntry{file: entry.file, name: name})
		}
	}
	return nested
}

func (entry zipEntry) isDirectory() bool {
	return entry.file.Mode().IsDir() || strings.HasSuffix(entry.file.Name, `\`)
}

func (entry zipEntry) permissions() os.FileMode {
	switch entry.file.CreatorVersion >> zipCreatorSystemShift {
	case zipCreatorUnix, zipCreatorMacOS:
		if entry.file.Mode().Perm()&zipExecutableBits != 0 {
			return zipExecutableFileMode
		}
	}
	return zipFileMode
}

func (extractor *contextExtractor) extractZipEntry(entry zipEntry) error {
	mode := entry.file.Mode()
	switch {
	case entry.name == ArchiveRootEntry:
		return nil
	case entry.file.Flags&zipEncryptedFlag != 0:
		return InvalidContextf("the zip file is protected with a password; upload one without a password")
	case entry.isDirectory():
		return extractor.extractDirectory(entry.name, contextParentDirMode)
	case mode.IsRegular():
		return entry.read(func(content io.Reader) error {
			return extractor.extractZipFile(entry, content)
		})
	case mode.Type() == fs.ModeSymlink:
		return entry.read(func(content io.Reader) error {
			return extractor.extractZipSymlink(entry, content)
		})
	default:
		return InvalidContextf("the zip file contains the special file %q", entry.name)
	}
}

func (extractor *contextExtractor) extractZipFile(entry zipEntry, content io.Reader) error {
	size := entry.file.UncompressedSize64
	if size > math.MaxInt64 {
		return extractor.expansion.exceeded(units.BytesSize(float64(extractor.expansion.Bytes)))
	}
	if err := extractor.extractRegular(entry.name, entry.permissions(), int64(size), content); err != nil {
		return err
	}
	if _, err := io.Copy(io.Discard, content); err != nil {
		return fmt.Errorf("verify context file %s: %w", entry.name, err)
	}
	return nil
}

func (extractor *contextExtractor) extractZipSymlink(entry zipEntry, content io.Reader) error {
	if entry.file.UncompressedSize64 > maxSymlinkTargetBytes {
		return InvalidContextf("the target of the symlink %s is too long", entry.name)
	}
	target, err := io.ReadAll(content)
	if err != nil {
		return fmt.Errorf("read the target of the symlink %s: %w", entry.name, err)
	}
	return extractor.extractSymlink(entry.name, string(target))
}

type zipContent struct {
	reader io.Reader
	name   string
}

func (content zipContent) Read(buffer []byte) (int, error) {
	read, err := content.reader.Read(buffer)
	if err != nil && !errors.Is(err, io.EOF) {
		return read, content.damaged(err)
	}
	return read, err
}

func (content zipContent) damaged(err error) error {
	return InvalidContextf("the file %s in the zip file cannot be read: %w", content.name, err)
}

func (entry zipEntry) read(extract func(io.Reader) error) (returnErr error) {
	reader, err := entry.file.Open()
	content := zipContent{reader: reader, name: entry.name}
	if err != nil {
		return content.damaged(err)
	}
	defer func() { returnErr = errors.Join(returnErr, fileio.Close(reader, "zip file entry")) }()
	return extract(content)
}
