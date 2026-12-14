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

package fileio

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"syscall"

	"github.com/fsnotify/fsnotify"
)

var errNotificationClosed = errors.New("file notification closed")

func WaitRead(ctx context.Context, path string, validate func([]byte) error) ([]byte, error) {
	if validate == nil {
		return nil, errors.New("file wait validator is required")
	}
	var result []byte
	err := wait(ctx, path, func() (bool, error) {
		data, readErr := os.ReadFile(path)
		if errors.Is(readErr, os.ErrNotExist) {
			return false, nil
		}
		if readErr != nil {
			return false, fmt.Errorf("read %s: %w", path, readErr)
		}
		if err := validate(data); err != nil {
			return false, err
		}
		result = data
		return true, nil
	})
	return result, err
}

func WaitExists(ctx context.Context, path string) error {
	return wait(ctx, path, func() (bool, error) {
		_, err := os.Stat(path)
		if err == nil {
			return true, nil
		}
		if errors.Is(err, os.ErrNotExist) {
			return false, nil
		}
		return false, fmt.Errorf("stat %s: %w", path, err)
	})
}

func wait(ctx context.Context, path string, check func() (bool, error)) (returnErr error) {
	if strings.TrimSpace(path) == "" {
		return errors.New("file wait path is required")
	}
	notifier, err := fsnotify.NewWatcher()
	if err != nil {
		return fmt.Errorf("initialize file notification: %w", err)
	}
	defer func() {
		returnErr = errors.Join(returnErr, notifier.Close())
	}()
	watcher := &fileWatcher{notifier: notifier}
	for {
		ready, checkErr := check()
		if checkErr != nil || ready {
			return checkErr
		}
		if err := ctx.Err(); err != nil {
			return err
		}
		if err := watcher.awaitChange(ctx, path); err != nil {
			return err
		}
	}
}

type fileWatcher struct {
	notifier  *fsnotify.Watcher
	directory string
}

func (watcher *fileWatcher) awaitChange(ctx context.Context, path string) error {
	directory, err := nearestExistingDirectory(filepath.Dir(path))
	if err != nil {
		return err
	}
	moved, err := watcher.watch(directory)
	if err != nil || moved {
		return err
	}
	return watcher.await(ctx)
}

func (watcher *fileWatcher) watch(directory string) (bool, error) {
	if directory == watcher.directory {
		return false, nil
	}
	if watcher.directory != "" {
		if err := watcher.notifier.Remove(watcher.directory); err != nil && !errors.Is(err, fsnotify.ErrNonExistentWatch) && !errors.Is(err, syscall.EINVAL) {
			return false, fmt.Errorf("replace file notification watch for %s: %w", watcher.directory, err)
		}
	}
	watcher.directory = ""
	err := watcher.notifier.Add(directory)
	switch {
	case errors.Is(err, os.ErrNotExist):
	case err != nil:
		return false, fmt.Errorf("watch %s: %w", directory, err)
	default:
		watcher.directory = directory
	}
	return true, nil
}

func (watcher *fileWatcher) await(ctx context.Context) error {
	select {
	case <-ctx.Done():
		return ctx.Err()
	case event, open := <-watcher.notifier.Events:
		if !open {
			return errNotificationClosed
		}
		if event.Name == watcher.directory && event.Has(fsnotify.Remove|fsnotify.Rename) {
			watcher.directory = ""
		}
		return nil
	case err, open := <-watcher.notifier.Errors:
		if !open {
			return errNotificationClosed
		}
		if errors.Is(err, fsnotify.ErrEventOverflow) {
			return nil
		}
		return fmt.Errorf("read file notification: %w", err)
	}
}

func nearestExistingDirectory(path string) (string, error) {
	directory := filepath.Clean(path)
	for {
		info, err := os.Stat(directory)
		if err == nil {
			if !info.IsDir() {
				return "", fmt.Errorf("file wait parent %s is not a directory", directory)
			}
			return directory, nil
		}
		if !errors.Is(err, os.ErrNotExist) {
			return "", fmt.Errorf("inspect file wait directory %s: %w", directory, err)
		}
		parent := filepath.Dir(directory)
		if parent == directory {
			return "", fmt.Errorf("no existing directory contains %s", path)
		}
		directory = parent
	}
}
