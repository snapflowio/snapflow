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

package volume

import (
	"archive/tar"
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"slices"
	"strings"
	"time"

	"github.com/docker/go-units"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"golang.org/x/sys/unix"
)

const (
	stagedContentName       = "incoming"
	archivedModeBits        = fs.ModePerm | fs.ModeSetuid | fs.ModeSetgid | fs.ModeSticky
	archiveParentEntry      = ".."
	volumeFreeSpaceFraction = 20
	volumeFullCode          = "VOLUME_FULL"
)

type Restore struct {
	volume  *os.Root
	target  string
	staging string
}

func StageRestore(ctx context.Context, volume *os.Root, target string, source io.Reader) (*Restore, error) {
	if err := DiscardAbandonedRestores(volume); err != nil {
		return nil, err
	}
	restore := &Restore{volume: volume, target: target, staging: volumeRestorePrefix + strings.ToLower(rand.Text())}
	if err := restore.stage(ctx, source); err != nil {
		return nil, errors.Join(fmt.Errorf("extract the volume archive: %w", err), restore.Discard())
	}
	return restore, nil
}

func DiscardAbandonedRestores(volume *os.Root) error {
	names, err := directoryNames(volume, archiveRootEntry)
	if err != nil {
		return err
	}
	for _, name := range names {
		if strings.HasPrefix(name, volumeRestorePrefix) {
			if err := volume.RemoveAll(name); err != nil {
				return fmt.Errorf("remove an abandoned restore: %w", err)
			}
		}
	}
	return nil
}

func (r *Restore) stage(ctx context.Context, source io.Reader) error {
	for _, name := range []string{r.staging, r.stagedContent()} {
		if err := r.volume.Mkdir(name, fileio.PrivateDirectory); err != nil {
			return fmt.Errorf("create the restore directory: %w", err)
		}
	}
	root, err := r.volume.OpenRoot(r.stagedContent())
	if err != nil {
		return fmt.Errorf("open the restore directory: %w", err)
	}
	extractor := &volumeExtractor{root: root, reader: tar.NewReader(contextReader{ctx: ctx, source: source})}
	extractErr := extractor.run()
	if extractErr == nil {
		_, extractErr = io.Copy(io.Discard, source)
	}
	if err := errors.Join(extractErr, root.Close()); err != nil {
		return err
	}
	return r.prepareTarget(extractor.rootEntry)
}

func (r *Restore) prepareTarget(archived *tar.Header) error {
	if err := r.volume.MkdirAll(r.target, fileio.SharedDirectory); err != nil {
		return fmt.Errorf("create the volume directory %q: %w", r.target, err)
	}
	if archived == nil {
		current, err := r.volume.Stat(r.target)
		if err != nil {
			return fmt.Errorf("inspect the volume directory %q: %w", r.target, err)
		}
		if archived, err = tar.FileInfoHeader(current, ""); err != nil {
			return fmt.Errorf("read the metadata of the volume directory %q: %w", r.target, err)
		}
	}
	return applyEntryMetadata(r.volume, r.stagedContent(), archived)
}

func (r *Restore) stagedContent() string {
	return path.Join(r.staging, stagedContentName)
}

func (r *Restore) Exchange() (returnErr error) {
	staging, err := r.volume.Open(r.staging)
	if err != nil {
		return fmt.Errorf("open the restore directory: %w", err)
	}
	defer func() { returnErr = errors.Join(returnErr, staging.Close()) }()
	parent, err := r.volume.Open(path.Dir(r.target))
	if err != nil {
		return fmt.Errorf("open the parent of the volume directory %q: %w", r.target, err)
	}
	defer func() { returnErr = errors.Join(returnErr, parent.Close()) }()
	err = unix.Renameat2(int(staging.Fd()), stagedContentName, int(parent.Fd()), path.Base(r.target), unix.RENAME_EXCHANGE)
	if err != nil {
		return fmt.Errorf("replace the volume directory %q: %w", r.target, err)
	}
	return nil
}

func (r *Restore) Discard() error {
	if err := r.volume.RemoveAll(r.staging); err != nil {
		return fmt.Errorf("remove the restore directory: %w", err)
	}
	return nil
}

func directoryNames(root *os.Root, name string) ([]string, error) {
	directory, err := root.Open(name)
	if err != nil {
		return nil, fmt.Errorf("open the volume directory %q: %w", name, err)
	}
	names, readErr := directory.Readdirnames(-1)
	if err := errors.Join(readErr, directory.Close()); err != nil {
		return nil, fmt.Errorf("read the volume directory %q: %w", name, err)
	}
	return names, nil
}

type volumeExtractor struct {
	root        *os.Root
	reader      *tar.Reader
	rootEntry   *tar.Header
	directories []*tar.Header
}

func (e *volumeExtractor) run() error {
	for {
		header, err := e.reader.Next()
		if errors.Is(err, io.EOF) {
			return e.finishDirectories()
		}
		if err != nil {
			return fmt.Errorf("read the archive: %w", err)
		}
		if err := e.extract(header); err != nil {
			return fmt.Errorf("restore %q: %w", header.Name, err)
		}
	}
}

func (e *volumeExtractor) extract(header *tar.Header) error {
	name := path.Clean(header.Name)
	if path.IsAbs(name) || name == archiveParentEntry || strings.HasPrefix(name, archiveParentEntry+pathSeparator) {
		return errors.New("the path leaves the volume")
	}
	header.Name = name
	if name == archiveRootEntry {
		if header.Typeflag != tar.TypeDir {
			return errors.New("the archive root is not a directory")
		}
		e.rootEntry = header
		return nil
	}
	if err := e.root.MkdirAll(path.Dir(name), fileio.SharedDirectory); err != nil {
		return err
	}
	switch header.Typeflag {
	case tar.TypeDir:
		e.directories = append(e.directories, header)
		return e.root.MkdirAll(name, fileio.PrivateDirectory)
	case tar.TypeReg:
		return e.extractFile(header)
	case tar.TypeSymlink:
		if err := e.root.Symlink(header.Linkname, name); err != nil {
			return err
		}
		return e.root.Lchown(name, header.Uid, header.Gid)
	case tar.TypeLink:
		return e.root.Link(filepath.Clean(header.Linkname), name)
	default:
		return fmt.Errorf("unsupported archive entry type %d", header.Typeflag)
	}
}

func (e *volumeExtractor) extractFile(header *tar.Header) error {
	file, err := e.root.OpenFile(header.Name, os.O_CREATE|os.O_EXCL|os.O_WRONLY, fileio.PrivateFile)
	if err != nil {
		return err
	}
	copyErr := e.reserve(file, header.Size)
	if copyErr == nil {
		_, copyErr = io.Copy(file, e.reader)
	}
	if err := errors.Join(copyErr, file.Close()); err != nil {
		return err
	}
	return applyEntryMetadata(e.root, header.Name, header)
}

func (e *volumeExtractor) reserve(file *os.File, size int64) error {
	if size == 0 {
		return nil
	}
	var filesystem unix.Statfs_t
	if err := unix.Fstatfs(int(file.Fd()), &filesystem); err != nil {
		return fmt.Errorf("inspect the free space of the volume: %w", err)
	}
	available := int64(filesystem.Bavail) * filesystem.Bsize
	kept := int64(filesystem.Blocks) * filesystem.Bsize / volumeFreeSpaceFraction
	if size > available-kept {
		return volumeFull(size, max(0, available-kept))
	}
	if err := unix.Fallocate(int(file.Fd()), 0, 0, size); err != nil {
		if errors.Is(err, unix.ENOSPC) {
			return volumeFull(size, 0)
		}
		return fmt.Errorf("reserve %d bytes: %w", size, err)
	}
	return nil
}

func volumeFull(size, free int64) error {
	return &guest.ControlProblem{
		Status: http.StatusInsufficientStorage,
		Code:   volumeFullCode,
		Message: fmt.Sprintf(
			"The volume is too full to unpack the backup next to the current files: the next file needs %s and %s can be used. Free some space or enlarge the disk, then try again",
			units.BytesSize(float64(size)), units.BytesSize(float64(free)),
		),
	}
}

func (e *volumeExtractor) finishDirectories() error {
	for _, header := range slices.Backward(e.directories) {
		if err := applyEntryMetadata(e.root, header.Name, header); err != nil {
			return fmt.Errorf("restore %q: %w", header.Name, err)
		}
	}
	return nil
}

func applyEntryMetadata(root *os.Root, name string, header *tar.Header) error {
	if err := root.Lchown(name, header.Uid, header.Gid); err != nil {
		return err
	}
	if err := root.Chmod(name, header.FileInfo().Mode()&archivedModeBits); err != nil {
		return err
	}
	return root.Chtimes(name, time.Time{}, header.ModTime)
}
