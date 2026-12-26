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
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"maps"
	"os"
	"path"
	"slices"
	"strings"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
)

const (
	anyExecutableBit       = 0o111
	tarBlockBytes          = 512
	tarEntryOverheadBytes  = 2 * tarBlockBytes
	namedSkippedLinks      = 5
	skippedSourceLinksNote = "%d links in the files mounted from the repository were left out, because they lead outside the repository or to nothing in it: %s"
)

var (
	errSourceFilesTooLarge   = errors.New("the mounted files are too large")
	errSourceFilesTooMany    = errors.New("the mounted directories hold too many files")
	errSourceSecretsTooLarge = errors.New("the build secrets are too large")
)

type sourceLimits struct {
	bytes       int64
	entries     int
	secretBytes int64
}

type sourceUse struct {
	path        string
	mounted     bool
	buildSecret bool
}

type sourceEntry struct {
	path       string
	directory  bool
	executable bool
	digest     []byte
}

type sourceFiles struct {
	root      *os.Root
	archive   *tar.Writer
	remaining sourceLimits
	claim     func(bytes int64) error
	entries   map[string]sourceEntry
	skipped   []string
}

type collectedSources struct {
	sources  []microvm.ComposeSource
	archived bool
	warnings []string
}

func (tree sourceTree) collect(
	ctx context.Context, uses []sourceUse, limits sourceLimits, claim func(bytes int64) error, archive io.Writer,
) (collectedSources, error) {
	compressed, err := gzip.NewWriterLevel(archive, gzip.BestSpeed)
	if err != nil {
		return collectedSources{}, err
	}
	collected := sourceFiles{
		archive: tar.NewWriter(compressed), remaining: limits, claim: claim, entries: make(map[string]sourceEntry),
	}
	var sources []microvm.ComposeSource
	err = tree.within(func(root *os.Root) error {
		collected.root = root
		for _, use := range uses {
			source, err := collected.add(ctx, use)
			if err != nil {
				return explainSourceLimit(err, use.path, limits)
			}
			if source != nil {
				sources = append(sources, *source)
			}
		}
		return nil
	})
	if err := errors.Join(err, collected.archive.Close(), compressed.Close()); err != nil {
		return collectedSources{}, err
	}
	archived := slices.SortedFunc(maps.Values(collected.entries), func(left, right sourceEntry) int {
		return strings.Compare(left.path, right.path)
	})
	for index, source := range sources {
		if source.Digest == "" {
			sources[index].Digest = sourceDigest(source.Path, archived)
		}
	}
	return collectedSources{sources: sources, archived: len(archived) > 0, warnings: collected.warnings()}, nil
}

func explainSourceLimit(err error, name string, limits sourceLimits) error {
	switch {
	case errors.Is(err, errSourceFilesTooLarge):
		return invalidContextf("the files mounted from the repository hold more than %d bytes together, reached in %q; mount fewer files or copy them into an image", limits.bytes, name)
	case errors.Is(err, errSourceFilesTooMany):
		return invalidContextf("the directories mounted from the repository hold more than %d files together, reached in %q; mount fewer files or copy them into an image", limits.entries, name)
	case errors.Is(err, errSourceSecretsTooLarge):
		return invalidContextf("the files used as build secrets hold more than %d bytes together, reached in %q", limits.secretBytes, name)
	default:
		return err
	}
}

func sourceDigest(name string, entries []sourceEntry) string {
	digest := sha256.New()
	for _, entry := range entries {
		relative, covered := entry.path, name == archiveRootEntry
		if !covered {
			relative, covered = strings.CutPrefix(entry.path, name)
			covered = covered && (relative == "" || relative[0] == '/')
		}
		if covered {
			fmt.Fprintf(digest, "%q %t %t %x\n", relative, entry.directory, entry.executable, entry.digest)
		}
	}
	return hex.EncodeToString(digest.Sum(nil))
}

func (collected *sourceFiles) warnings() []string {
	if len(collected.skipped) == 0 {
		return nil
	}
	named := collected.skipped[:min(len(collected.skipped), namedSkippedLinks)]
	return []string{fmt.Sprintf(skippedSourceLinksNote, len(collected.skipped), strings.Join(named, ", "))}
}

func (collected *sourceFiles) add(ctx context.Context, use sourceUse) (*microvm.ComposeSource, error) {
	info, err := collected.root.Stat(use.path)
	switch {
	case errors.Is(err, fs.ErrNotExist):
		return nil, nil
	case leadsOutside(err):
		collected.skipped = append(collected.skipped, use.path)
		return nil, nil
	case err != nil:
		return nil, fmt.Errorf("read %s from the source: %w", use.path, err)
	case !info.IsDir() && !info.Mode().IsRegular():
		return nil, nil
	}
	source := &microvm.ComposeSource{Path: use.path, Directory: info.IsDir()}
	if use.buildSecret && !source.Directory {
		if err := collected.readSecret(source, info); err != nil {
			return nil, err
		}
	}
	switch {
	case !use.mounted && source.Content == nil:
		return nil, nil
	case !use.mounted:
		return source, nil
	case source.Directory:
		return source, collected.walk(ctx, use.path)
	default:
		return source, collected.archiveFile(ctx, use.path, info)
	}
}

func (collected *sourceFiles) readSecret(source *microvm.ComposeSource, info fs.FileInfo) error {
	if collected.remaining.secretBytes -= info.Size(); collected.remaining.secretBytes < 0 {
		return errSourceSecretsTooLarge
	}
	content, err := collected.root.ReadFile(source.Path)
	if err != nil {
		return fmt.Errorf("read %s from the source: %w", source.Path, err)
	}
	digest := sha256.Sum256(content)
	source.Content = content
	source.Digest = sourceDigest(source.Path, []sourceEntry{{path: source.Path, executable: executableFile(info), digest: digest[:]}})
	return nil
}

func (collected *sourceFiles) walk(ctx context.Context, directory string) error {
	return fs.WalkDir(collected.root.FS(), directory, func(child string, entry fs.DirEntry, err error) error {
		if err != nil {
			return fmt.Errorf("list %s in the source: %w", child, err)
		}
		if collected.remaining.entries--; collected.remaining.entries < 0 {
			return errSourceFilesTooMany
		}
		if entry.IsDir() {
			return collected.enterDirectory(child, child == directory)
		}
		if entry.Type()&fs.ModeSymlink != 0 {
			return collected.follow(ctx, child)
		}
		info, err := collected.root.Stat(child)
		if err != nil {
			return fmt.Errorf("read %s from the source: %w", child, err)
		}
		return collected.archiveFile(ctx, child, info)
	})
}

func (collected *sourceFiles) follow(ctx context.Context, link string) error {
	info, err := collected.root.Stat(link)
	switch {
	case errors.Is(err, fs.ErrNotExist), leadsOutside(err):
		collected.skipped = append(collected.skipped, link)
		return nil
	case err != nil:
		return fmt.Errorf("read %s from the source: %w", link, err)
	case !info.IsDir():
		return collected.archiveFile(ctx, link, info)
	}
	loops, err := collected.leadsToParent(link, info)
	if err != nil || loops {
		return err
	}
	return collected.walk(ctx, link)
}

func (collected *sourceFiles) leadsToParent(link string, target fs.FileInfo) (bool, error) {
	for parent := path.Dir(link); ; parent = path.Dir(parent) {
		info, err := collected.root.Stat(parent)
		if err != nil {
			return false, fmt.Errorf("read %s from the source: %w", parent, err)
		}
		if os.SameFile(info, target) {
			return true, nil
		}
		if parent == archiveRootEntry {
			return false, nil
		}
	}
}

func leadsOutside(err error) bool {
	return microvm.HasCode(contextEntryError(err), microvm.CodeInvalidBuildContext)
}

func (collected *sourceFiles) enterDirectory(name string, requested bool) error {
	git := path.Base(name) == gitDirectory
	if git && !requested {
		return fs.SkipDir
	}
	if err := collected.archiveDirectory(name); err != nil || !git {
		return err
	}
	return fs.SkipDir
}

func (collected *sourceFiles) archiveDirectory(name string) error {
	if _, known := collected.entries[name]; known {
		return nil
	}
	if name != archiveRootEntry {
		if err := collected.archiveDirectory(path.Dir(name)); err != nil {
			return err
		}
	}
	if err := collected.archive.WriteHeader(&tar.Header{Typeflag: tar.TypeDir, Name: name + "/", Mode: int64(fileio.SharedDirectory)}); err != nil {
		return fmt.Errorf("archive %s from the source: %w", name, err)
	}
	collected.entries[name] = sourceEntry{path: name, directory: true}
	return nil
}

func (collected *sourceFiles) archiveFile(ctx context.Context, name string, info fs.FileInfo) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	if _, known := collected.entries[name]; known || !info.Mode().IsRegular() {
		return nil
	}
	if collected.remaining.bytes -= info.Size(); collected.remaining.bytes < 0 {
		return errSourceFilesTooLarge
	}
	if err := collected.claim(info.Size() + tarEntryOverheadBytes); err != nil {
		return err
	}
	if err := collected.archiveDirectory(path.Dir(name)); err != nil {
		return err
	}
	entry := sourceEntry{path: name, executable: executableFile(info)}
	header := &tar.Header{Typeflag: tar.TypeReg, Name: name, Size: info.Size(), Mode: int64(fileio.SharedFile)}
	if entry.executable {
		header.Mode = int64(fileio.SharedExecutable)
	}
	digest, err := collected.copyFile(header)
	if err != nil {
		return fmt.Errorf("archive %s from the source: %w", name, err)
	}
	entry.digest = digest
	collected.entries[name] = entry
	return nil
}

func (collected *sourceFiles) copyFile(header *tar.Header) ([]byte, error) {
	file, err := collected.root.Open(header.Name)
	if err != nil {
		return nil, err
	}
	digest := sha256.New()
	err = collected.archive.WriteHeader(header)
	if err == nil {
		_, err = io.Copy(io.MultiWriter(collected.archive, digest), file)
	}
	return digest.Sum(nil), errors.Join(err, file.Close())
}

func executableFile(info fs.FileInfo) bool {
	return info.Mode()&anyExecutableBit != 0
}
