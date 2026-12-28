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
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"syscall"
)

const (
	archiveRootEntry      = "."
	pathSeparator         = "/"
	volumeRestorePrefix   = volumeInternalPrefix + "restore-"
	hardLinkMinimumLinks  = 2
	unarchivableFileTypes = fs.ModeSocket | fs.ModeNamedPipe | fs.ModeDevice | fs.ModeIrregular
)

type archivedInode struct {
	device uint64
	inode  uint64
}

type volumeArchiver struct {
	ctx    context.Context
	root   *os.Root
	writer *tar.Writer
	links  map[archivedInode]string
}

func ArchiveDirectory(ctx context.Context, volume *os.Root, directory string, sink io.Writer) error {
	root, err := volume.OpenRoot(directory)
	if err != nil {
		return fmt.Errorf("open the volume directory %q: %w", directory, err)
	}
	archiver := &volumeArchiver{
		ctx:    ctx,
		root:   root,
		writer: tar.NewWriter(sink),
		links:  make(map[archivedInode]string),
	}
	walkErr := fs.WalkDir(root.FS(), archiveRootEntry, archiver.add)
	if walkErr == nil {
		walkErr = archiver.writer.Close()
	}
	if err := errors.Join(walkErr, root.Close()); err != nil {
		return fmt.Errorf("archive the volume directory %q: %w", directory, err)
	}
	return nil
}

func (a *volumeArchiver) add(name string, entry fs.DirEntry, walkErr error) error {
	if err := context.Cause(a.ctx); err != nil {
		return err
	}
	if name != archiveRootEntry && errors.Is(walkErr, fs.ErrNotExist) {
		return nil
	}
	if walkErr != nil {
		return walkErr
	}
	info, err := entry.Info()
	if errors.Is(err, fs.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	if info.Mode()&unarchivableFileTypes != 0 {
		return nil
	}
	if info.Mode().IsRegular() {
		return a.addFile(name)
	}
	link := ""
	if info.Mode()&fs.ModeSymlink != 0 {
		if link, err = a.root.Readlink(name); err != nil {
			return err
		}
	}
	return a.writeHeader(name, info, link)
}

func (a *volumeArchiver) addFile(name string) (returnErr error) {
	file, err := a.root.Open(name)
	if errors.Is(err, fs.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	defer func() { returnErr = errors.Join(returnErr, file.Close()) }()
	info, err := file.Stat()
	if err != nil {
		return err
	}
	if !info.Mode().IsRegular() {
		return fmt.Errorf("%s changed while it was archived", name)
	}
	if first, linked := a.firstLink(name, info); linked {
		return a.writeLink(name, first, info)
	}
	if err := a.writeHeader(name, info, ""); err != nil {
		return err
	}
	written, err := io.Copy(a.writer, io.LimitReader(contextReader{ctx: a.ctx, source: file}, info.Size()))
	if err != nil {
		return fmt.Errorf("archive %s: %w", name, err)
	}
	if written != info.Size() {
		return fmt.Errorf("%s shrank while it was archived; stop the service during the backup", name)
	}
	return nil
}

func (a *volumeArchiver) firstLink(name string, info fs.FileInfo) (string, bool) {
	stat, ok := info.Sys().(*syscall.Stat_t)
	if !ok || stat.Nlink < hardLinkMinimumLinks {
		return "", false
	}
	key := archivedInode{device: stat.Dev, inode: stat.Ino}
	if first, seen := a.links[key]; seen {
		return first, true
	}
	a.links[key] = name
	return "", false
}

func (a *volumeArchiver) writeLink(name, first string, info fs.FileInfo) error {
	header, err := archiveHeader(name, info, "")
	if err != nil {
		return err
	}
	header.Typeflag, header.Linkname, header.Size = tar.TypeLink, first, 0
	return a.write(header)
}

func (a *volumeArchiver) writeHeader(name string, info fs.FileInfo, link string) error {
	header, err := archiveHeader(name, info, link)
	if err != nil {
		return err
	}
	return a.write(header)
}

func (a *volumeArchiver) write(header *tar.Header) error {
	if err := a.writer.WriteHeader(header); err != nil {
		return fmt.Errorf("write the archive entry %s: %w", header.Name, err)
	}
	return nil
}

func archiveHeader(name string, info fs.FileInfo, link string) (*tar.Header, error) {
	header, err := tar.FileInfoHeader(numericOwner{info}, link)
	if err != nil {
		return nil, fmt.Errorf("describe the archive entry %s: %w", name, err)
	}
	header.Name = name
	header.Format = tar.FormatPAX
	if info.IsDir() {
		header.Name += pathSeparator
	}
	return header, nil
}

type numericOwner struct{ fs.FileInfo }

func (numericOwner) Uname() (string, error) { return "", nil }

func (numericOwner) Gname() (string, error) { return "", nil }

type contextReader struct {
	ctx    context.Context
	source io.Reader
}

func (r contextReader) Read(destination []byte) (int, error) {
	if err := context.Cause(r.ctx); err != nil {
		return 0, err
	}
	return r.source.Read(destination)
}
