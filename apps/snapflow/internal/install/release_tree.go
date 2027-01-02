// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package install

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/opencontainers/go-digest"
	"github.com/snapflowio/common-go/pkg/atomicfile"
	"github.com/snapflowio/snapflow/internal/supplychain/release"
)

const (
	releaseDirectoryMode = 0o755
	stagingPattern       = ".staging-*"
)

type ReleaseTree struct {
	root string
}

func NewReleaseTree(root string) ReleaseTree {
	return ReleaseTree{root: root}
}

func (tree ReleaseTree) Directory(identity string) (string, error) {
	parsed, err := release.ParseSHA256(strings.TrimSpace(identity))
	if err != nil {
		return "", fmt.Errorf("release identity is not a SHA-256 digest: %w", err)
	}
	return filepath.Join(tree.releasesRoot(), parsed.Encoded()), nil
}

func (tree ReleaseTree) Present(identity string) (bool, error) {
	directory, err := tree.Directory(identity)
	if err != nil {
		return false, err
	}
	if _, err := os.Lstat(directory); errors.Is(err, os.ErrNotExist) {
		return false, nil
	} else if err != nil {
		return false, fmt.Errorf("inspect retained release: %w", err)
	}
	return true, nil
}

func (tree ReleaseTree) Stage(identity string, populate func(staging string) error) (resultErr error) {
	directory, err := tree.Directory(identity)
	if err != nil {
		return err
	}
	releasesRoot := tree.releasesRoot()
	if err := os.MkdirAll(releasesRoot, releaseDirectoryMode); err != nil {
		return fmt.Errorf("create release directory: %w", err)
	}
	staging, err := os.MkdirTemp(releasesRoot, stagingPattern)
	if err != nil {
		return fmt.Errorf("create release staging directory: %w", err)
	}
	committed := false
	defer func() {
		if committed {
			return
		}
		if cleanupErr := os.RemoveAll(staging); cleanupErr != nil {
			resultErr = errors.Join(resultErr, fmt.Errorf("remove release staging directory: %w", cleanupErr))
		}
	}()
	if err := os.Chmod(staging, releaseDirectoryMode); err != nil {
		return fmt.Errorf("set release staging directory mode: %w", err)
	}
	if err := populate(staging); err != nil {
		return err
	}
	if err := os.Rename(staging, directory); err != nil {
		return fmt.Errorf("commit release directory: %w", err)
	}
	committed = true
	return atomicfile.SyncDirectory(releasesRoot)
}

func (tree ReleaseTree) Activate(identity string) error {
	directory, err := tree.Directory(identity)
	if err != nil {
		return err
	}
	return replaceLink(tree.root, release.CurrentLinkName, filepath.Join(release.ReleasesDirectoryName, filepath.Base(directory)))
}

func (tree ReleaseTree) Linked() (string, error) {
	target, err := os.Readlink(filepath.Join(tree.root, release.CurrentLinkName))
	if errors.Is(err, os.ErrNotExist) {
		return "", nil
	}
	if err != nil {
		return "", fmt.Errorf("read the active release link: %w", err)
	}
	directory, name := filepath.Split(target)
	parsed, err := digest.Parse(digest.SHA256.String() + ":" + name)
	if err != nil || filepath.Clean(directory) != release.ReleasesDirectoryName {
		return "", errors.New("the active release link does not name a digest release directory")
	}
	return parsed.String(), nil
}

func (tree ReleaseTree) Prune(inUse []string, keep ...string) error {
	releasesRoot := tree.releasesRoot()
	retained := referencedReleases(releasesRoot, inUse)
	for _, identity := range keep {
		directory, err := tree.Directory(identity)
		if err != nil {
			return err
		}
		retained[filepath.Base(directory)] = struct{}{}
	}
	entries, err := os.ReadDir(releasesRoot)
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return fmt.Errorf("list installed releases: %w", err)
	}
	for _, entry := range entries {
		if _, kept := retained[entry.Name()]; kept || !prunable(entry.Name()) {
			continue
		}
		if err := release.Discard(filepath.Join(releasesRoot, entry.Name())); err != nil {
			return fmt.Errorf("remove inactive release %q: %w", entry.Name(), err)
		}
	}
	return atomicfile.SyncDirectory(releasesRoot)
}

func (tree ReleaseTree) releasesRoot() string {
	return filepath.Join(tree.root, release.ReleasesDirectoryName)
}

func referencedReleases(releasesRoot string, inUse []string) map[string]struct{} {
	referenced := make(map[string]struct{}, len(inUse))
	for _, path := range inUse {
		relative, err := filepath.Rel(releasesRoot, filepath.Clean(path))
		if err != nil || !filepath.IsLocal(relative) {
			continue
		}
		name, _, nested := strings.Cut(filepath.ToSlash(relative), "/")
		if nested {
			referenced[name] = struct{}{}
		}
	}
	return referenced
}

func replaceLink(root, name, target string) (resultErr error) {
	if err := os.MkdirAll(root, releaseDirectoryMode); err != nil {
		return fmt.Errorf("create link directory: %w", err)
	}
	temporary, err := os.CreateTemp(root, "."+name+"-*")
	if err != nil {
		return fmt.Errorf("reserve activation pointer: %w", err)
	}
	temporaryPath := temporary.Name()
	if err := temporary.Close(); err != nil {
		return errors.Join(err, os.Remove(temporaryPath))
	}
	if err := os.Remove(temporaryPath); err != nil {
		return fmt.Errorf("prepare activation pointer: %w", err)
	}
	if err := os.Symlink(target, temporaryPath); err != nil {
		return fmt.Errorf("create activation pointer: %w", err)
	}
	cleanup := true
	defer func() {
		if cleanup {
			if removeErr := os.Remove(temporaryPath); removeErr != nil && !errors.Is(removeErr, os.ErrNotExist) {
				resultErr = errors.Join(resultErr, fmt.Errorf("remove temporary activation pointer: %w", removeErr))
			}
		}
	}()
	if err := replaceEntry(root, filepath.Base(temporaryPath), name); err != nil {
		return fmt.Errorf("activate release: %w", err)
	}
	cleanup = false
	return atomicfile.SyncDirectory(root)
}

func prunable(name string) bool {
	if matched, err := filepath.Match(stagingPattern, name); err == nil && matched {
		return true
	}
	return digest.SHA256.Validate(name) == nil
}

func replaceEntry(root, source, destination string) error {
	directory, err := os.OpenRoot(root)
	if err != nil {
		return err
	}
	return errors.Join(directory.Rename(source, destination), directory.Close())
}
