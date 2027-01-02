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
	"sync"

	"github.com/snapflowio/microvm-go/internal/fs/cpio"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/guest/config"
	"golang.org/x/sys/unix"
)

const (
	rootPattern           = "unpacking-*"
	publishedRootMode     = 0o755
	unpackedFileOpenFlags = os.O_CREATE | os.O_EXCL | os.O_WRONLY
	rootLockFlags         = unix.O_RDONLY | unix.O_DIRECTORY | unix.O_CLOEXEC
)

type guestRoots struct {
	mutex     sync.Mutex
	directory string
}

func (roots *guestRoots) provide(initrd string) (_ string, returnErr error) {
	roots.mutex.Lock()
	defer roots.mutex.Unlock()
	archive, err := os.Open(initrd)
	if err != nil {
		return "", fmt.Errorf("open the guest archive: %w", err)
	}
	defer func() { returnErr = errors.Join(returnErr, fileio.Close(archive, "the guest archive")) }()
	digest := sha256.New()
	if _, err := io.Copy(digest, archive); err != nil {
		return "", fmt.Errorf("read the guest archive: %w", err)
	}
	root := filepath.Join(roots.directory, hex.EncodeToString(digest.Sum(nil)))
	if _, err := os.Stat(root); err == nil {
		return root, nil
	} else if !errors.Is(err, fs.ErrNotExist) {
		return "", fmt.Errorf("inspect the guest root: %w", err)
	}
	if _, err := archive.Seek(0, io.SeekStart); err != nil {
		return "", fmt.Errorf("rewind the guest archive: %w", err)
	}
	if err := os.MkdirAll(roots.directory, publishedRootMode); err != nil {
		return "", fmt.Errorf("create the guest root directory: %w", err)
	}
	if err := roots.discardUnused(); err != nil {
		return "", err
	}
	staging, err := os.MkdirTemp(roots.directory, rootPattern)
	if err != nil {
		return "", fmt.Errorf("create a staging directory: %w", err)
	}
	if err := publishRoot(archive, staging, root); err != nil {
		return "", errors.Join(err, fileio.RemoveAll(staging, "the staging directory"))
	}
	return root, nil
}

func (roots *guestRoots) discardUnused() error {
	entries, err := os.ReadDir(roots.directory)
	if err != nil {
		return fmt.Errorf("list the guest roots: %w", err)
	}
	for _, entry := range entries {
		root := filepath.Join(roots.directory, entry.Name())
		if err := roots.discard(root); err != nil {
			return fmt.Errorf("discard the guest root %s: %w", root, err)
		}
	}
	return nil
}

func (roots *guestRoots) discard(root string) (returnErr error) {
	lock, err := lockRoot(root, unix.LOCK_EX)
	if errors.Is(err, unix.EWOULDBLOCK) {
		return nil
	}
	if err != nil {
		return err
	}
	defer func() { returnErr = errors.Join(returnErr, unix.Close(lock)) }()
	staging, err := os.MkdirTemp(roots.directory, rootPattern)
	if err != nil {
		return fmt.Errorf("create a staging directory: %w", err)
	}
	if err := unix.Rename(root, staging); err != nil {
		return errors.Join(fmt.Errorf("take the guest root out of use: %w", err), os.Remove(staging))
	}
	if err := fileio.SyncParent(staging); err != nil {
		return err
	}
	return os.RemoveAll(staging)
}

func lockRoot(root string, mode int) (int, error) {
	descriptor, err := unix.Open(root, rootLockFlags, 0)
	if err != nil {
		return 0, fmt.Errorf("open the guest root: %w", err)
	}
	if err := unix.Flock(descriptor, mode|unix.LOCK_NB); err != nil {
		return 0, errors.Join(fmt.Errorf("lock the guest root: %w", err), unix.Close(descriptor))
	}
	return descriptor, nil
}

func publishRoot(archive io.Reader, staging, root string) error {
	if err := unpackInto(staging, archive); err != nil {
		return err
	}
	provided := filepath.Join(staging, guestconfig.ProvidedDirectory)
	if err := os.Mkdir(provided, publishedRootMode); err != nil {
		return fmt.Errorf("prepare the guest root: %w", err)
	}
	if err := errors.Join(os.Chmod(provided, publishedRootMode), os.Chmod(staging, publishedRootMode)); err != nil {
		return fmt.Errorf("open the guest root to sandboxes: %w", err)
	}
	if err := fileio.SyncTree(staging); err != nil {
		return fmt.Errorf("store the guest root: %w", err)
	}
	if err := os.Rename(staging, root); err != nil {
		return fmt.Errorf("publish the guest root: %w", err)
	}
	return fileio.SyncParent(root)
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
	entries := cpio.NewReader(bufio.NewReader(compressed))
	for {
		entry, err := entries.Next()
		if errors.Is(err, io.EOF) {
			return nil
		}
		if err != nil {
			return fmt.Errorf("read the guest archive: %w", err)
		}
		if err := unpackEntry(root, entry, entries); err != nil {
			return fmt.Errorf("unpack %s: %w", entry.Name, err)
		}
	}
}

func unpackEntry(root *os.Root, entry cpio.Header, content io.Reader) error {
	permissions := entry.Mode.Perm()
	if entry.Mode.IsDir() {
		return errors.Join(root.MkdirAll(entry.Name, permissions), root.Chmod(entry.Name, permissions))
	}
	file, err := root.OpenFile(entry.Name, unpackedFileOpenFlags, permissions)
	if err != nil {
		return err
	}
	_, copyErr := io.Copy(file, content)
	return errors.Join(copyErr, file.Chmod(permissions), file.Close())
}
