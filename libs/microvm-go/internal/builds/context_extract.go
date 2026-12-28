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
	"io/fs"
	"os"
	"path"
	"strings"

	"github.com/docker/go-units"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/fs/ext4"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
)

const (
	contextSubject archiveSubject = "build context"
	planSubject    archiveSubject = "build plan"
	imageSubject   archiveSubject = "built image"
)

type archiveSubject string

type archiveLimits struct {
	subject      archiveSubject
	bytes        int64
	entries      int
	foreignLinks bool
	namedTops    []string
}

type archiveExpansion struct {
	archiveLimits
	claim           func(bytes int64) error
	expandedBytes   int64
	expandedEntries int
}

func (expansion *archiveExpansion) addEntry() error {
	if expansion.expandedEntries == expansion.entries {
		return expansion.exceeded(fmt.Sprintf("%d files", expansion.entries))
	}
	expansion.expandedEntries++
	return nil
}

func (expansion *archiveExpansion) addFile(size int64) error {
	if size < 0 || size > expansion.bytes-expansion.expandedBytes {
		return expansion.exceeded(units.BytesSize(float64(expansion.bytes)))
	}
	if err := expansion.claim(ext4.AlignToBlock(size)); err != nil {
		return err
	}
	expansion.expandedBytes += size
	return nil
}

func (limits archiveLimits) exceeded(limit string) error {
	if limits.subject == imageSubject {
		return microvm.Errorf(microvm.CodeObjectTooLarge, operationBuildImage, "the %s exceeds %s", limits.subject, limit)
	}
	return invalidContextf("the %s exceeds %s", limits.subject, limit)
}

func extractArchive(archivePath, root string, expansion *archiveExpansion) (returnErr error) {
	file, err := os.Open(archivePath)
	if err != nil {
		return fmt.Errorf("open build context archive: %w", err)
	}
	defer func() {
		if closeErr := file.Close(); closeErr != nil {
			returnErr = errors.Join(returnErr, fmt.Errorf("close build context archive: %w", closeErr))
		}
	}()
	zipped, err := hasArchiveMagic(file, zipMagic)
	if err != nil {
		return err
	}
	if zipped {
		return extractZip(file, root, expansion)
	}
	archiveReader, closeStream, err := openArchiveStream(file)
	if err != nil {
		return err
	}
	defer func() {
		returnErr = errors.Join(returnErr, closeStream())
	}()
	return extractTar(archiveReader, root, expansion)
}

func extractTarStream(stream io.Reader, root string, expansion *archiveExpansion) error {
	if err := extractTar(stream, root, expansion); err != nil {
		return err
	}
	if _, err := io.Copy(io.Discard, stream); err != nil {
		return fmt.Errorf("finish the %s stream: %w", expansion.subject, err)
	}
	return nil
}

func extractTar(stream io.Reader, root string, expansion *archiveExpansion) error {
	return extractInto(root, expansion, func(extractor *contextExtractor) error {
		return extractor.extractTar(tar.NewReader(stream))
	})
}

func extractInto(root string, expansion *archiveExpansion, extract func(*contextExtractor) error) (returnErr error) {
	if err := os.MkdirAll(root, fileio.PrivateDirectory); err != nil {
		return fmt.Errorf("create the %s directory: %w", expansion.subject, err)
	}
	rootFS, err := os.OpenRoot(root)
	if err != nil {
		return fmt.Errorf("open the %s directory: %w", expansion.subject, err)
	}
	defer func() { returnErr = joinClose(returnErr, rootFS, string(expansion.subject)+" directory") }()
	return extract(&contextExtractor{root: rootFS, expansion: expansion})
}

func joinClose(err error, closer io.Closer, name string) error {
	return errors.Join(err, fileio.Close(closer, name))
}

func hasArchiveMagic(file *os.File, magic string) (bool, error) {
	header := make([]byte, len(magic))
	read, err := file.ReadAt(header, 0)
	if err != nil && !errors.Is(err, io.EOF) {
		return false, fmt.Errorf("read build context archive header: %w", err)
	}
	return string(header[:read]) == magic, nil
}

func openArchiveStream(file *os.File) (io.Reader, func() error, error) {
	compressed, err := hasArchiveMagic(file, gzipMagic)
	if err != nil {
		return nil, nil, err
	}
	if !compressed {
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
	root      *os.Root
	expansion *archiveExpansion
}

func (extractor *contextExtractor) extractTar(reader *tar.Reader) error {
	for {
		header, err := reader.Next()
		if errors.Is(err, io.EOF) {
			return nil
		}
		if err != nil {
			return fmt.Errorf("read build context tar entry: %w", err)
		}
		if err := extractor.extractTarEntry(header, reader); err != nil {
			return contextEntryError(err)
		}
	}
}

func (extractor *contextExtractor) extractTarEntry(header *tar.Header, content io.Reader) error {
	if err := extractor.expansion.addEntry(); err != nil {
		return err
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
		return extractor.extractDirectory(name, mode)
	case tar.TypeReg:
		return extractor.extractRegular(name, mode, header.Size, content)
	case tar.TypeSymlink:
		return extractor.extractSymlink(name, header.Linkname)
	default:
		return invalidContextf("unsupported build context entry %s type %d", header.Name, header.Typeflag)
	}
}

func (extractor *contextExtractor) extractDirectory(name string, mode os.FileMode) error {
	if err := makeSharedDirectories(extractor.root, name); err != nil {
		return fmt.Errorf("create context directory %s: %w", name, err)
	}
	if err := extractor.root.Chmod(name, mode); err != nil {
		return fmt.Errorf("set the permissions of context directory %s: %w", name, err)
	}
	return nil
}

func (extractor *contextExtractor) extractSymlink(name, target string) error {
	if !extractor.expansion.foreignLinks {
		if err := safeSymlinkTarget(name, target); err != nil {
			return err
		}
	}
	if err := extractor.ensureParent(name); err != nil {
		return err
	}
	if err := extractor.root.Symlink(target, name); err != nil {
		return fmt.Errorf("create context symlink %s: %w", name, err)
	}
	return nil
}

func makeSharedDirectories(root *os.Root, name string) error {
	info, err := root.Stat(name)
	if err == nil && info.IsDir() {
		return nil
	}
	if err != nil && !errors.Is(err, fs.ErrNotExist) {
		return err
	}
	if parent := path.Dir(name); parent != archiveRootEntry {
		if err := makeSharedDirectories(root, parent); err != nil {
			return err
		}
	}
	if err := root.Mkdir(name, contextParentDirMode); err != nil {
		return err
	}
	return root.Chmod(name, contextParentDirMode)
}

func (extractor *contextExtractor) ensureParent(name string) error {
	parent := path.Dir(name)
	if parent == archiveRootEntry {
		return nil
	}
	if err := makeSharedDirectories(extractor.root, parent); err != nil {
		return fmt.Errorf("create context parent of %s: %w", name, err)
	}
	return nil
}

func (extractor *contextExtractor) extractRegular(name string, mode os.FileMode, size int64, content io.Reader) error {
	if err := extractor.expansion.addFile(size); err != nil {
		return err
	}
	if err := extractor.ensureParent(name); err != nil {
		return err
	}
	file, err := extractor.root.OpenFile(name, os.O_CREATE|os.O_TRUNC|os.O_WRONLY, mode)
	if err != nil {
		return fmt.Errorf("create context file %s: %w", name, err)
	}
	written, copyErr := io.CopyN(file, content, size)
	if copyErr != nil {
		return errors.Join(fmt.Errorf("write context file %s: %w", name, copyErr), file.Close())
	}
	if err := file.Chmod(mode); err != nil {
		return errors.Join(fmt.Errorf("set the permissions of context file %s: %w", name, err), file.Close())
	}
	if written != size {
		return errors.Join(fmt.Errorf("write context file %s: expected %d bytes, wrote %d", name, size, written), file.Close())
	}
	if err := file.Close(); err != nil {
		return fmt.Errorf("close context file %s: %w", name, err)
	}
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
