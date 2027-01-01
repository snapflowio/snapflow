// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package release

import (
	"archive/tar"
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"os"
	"path"
	"path/filepath"
	"strings"

	"github.com/klauspost/compress/zstd"
	"github.com/opencontainers/go-digest"
	"github.com/snapflowio/common-go/pkg/trustedpath"
)

const (
	GVisorVersion = "release-20261231.0"

	gvisorReleases       = "https://github.com/google/gvisor/releases/download"
	gvisorRuntime        = "runsc"
	gvisorSidecars       = "gvisor-bin"
	gvisorStagingPattern = ".staging-*"
	gvisorExecutables    = 8
)

type GVisor struct {
	Runtime  string
	Version  string
	Identity string
}

func FetchGVisor(ctx context.Context, architecture, directory string, referenced []string) (GVisor, error) {
	assets, exists := linuxPlatforms()[strings.TrimSpace(architecture)]
	if !exists {
		return GVisor{}, fmt.Errorf("gVisor does not support the architecture %q", architecture)
	}
	installed := filepath.Join(directory, assets.GVisor.SHA256)
	fetched := GVisor{
		Runtime: filepath.Join(installed, gvisorRuntime), Version: GVisorVersion,
		Identity: digest.NewDigestFromEncoded(digest.SHA256, assets.GVisor.SHA256).String(),
	}
	_, err := os.Lstat(installed)
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		return GVisor{}, fmt.Errorf("look for gVisor: %w", err)
	}
	if err != nil {
		if err := installGVisor(ctx, assets.GVisor, directory, installed); err != nil {
			return GVisor{}, err
		}
	}
	return fetched, pruneGVisor(directory, append(referenced, fetched.Runtime))
}

func installGVisor(ctx context.Context, asset upstreamAsset, directory, installed string) (resultErr error) {
	if err := trustedpath.Create(directory, releaseDirectoryMode); err != nil {
		return fmt.Errorf("create the gVisor directory: %w", err)
	}
	archive, err := downloadAsset(ctx, upstreamClient(), asset)
	if err != nil {
		return fmt.Errorf("fetch gVisor %s: %w", GVisorVersion, err)
	}
	staging, err := os.MkdirTemp(directory, gvisorStagingPattern)
	if err != nil {
		return fmt.Errorf("stage gVisor: %w", err)
	}
	defer func() { resultErr = errors.Join(resultErr, os.RemoveAll(staging)) }()
	if err := extractGVisor(archive, staging); err != nil {
		return fmt.Errorf("extract gVisor: %w", err)
	}
	if err := os.Chmod(staging, releaseDirectoryMode); err != nil {
		return fmt.Errorf("open the gVisor directory: %w", err)
	}
	if err := os.Rename(staging, installed); err != nil {
		return fmt.Errorf("install gVisor: %w", err)
	}
	return nil
}

func extractGVisor(contents []byte, destination string) (resultErr error) {
	decoder, err := zstd.NewReader(bytes.NewReader(contents), zstd.WithDecoderConcurrency(1))
	if err != nil {
		return err
	}
	defer decoder.Close()
	root, err := os.OpenRoot(destination)
	if err != nil {
		return err
	}
	defer func() { resultErr = errors.Join(resultErr, root.Close()) }()
	if err := errors.Join(root.Mkdir(gvisorSidecars, releaseDirectoryMode), root.Chmod(gvisorSidecars, releaseDirectoryMode)); err != nil {
		return err
	}
	executables, err := unpackGVisor(tar.NewReader(decoder), root)
	if err != nil {
		return err
	}
	if executables != gvisorExecutables {
		return fmt.Errorf("the archive holds %d executables, want %d", executables, gvisorExecutables)
	}
	return nil
}

func unpackGVisor(archive *tar.Reader, root *os.Root) (int, error) {
	executables := 0
	for {
		header, err := archive.Next()
		if errors.Is(err, io.EOF) {
			return executables, nil
		}
		if err != nil {
			return executables, err
		}
		name := path.Clean(header.Name)
		if header.Typeflag != tar.TypeReg || name != gvisorRuntime && path.Dir(name) != gvisorSidecars {
			continue
		}
		if header.Size > maximumArchiveFileBytes {
			return executables, fmt.Errorf("%s is too large", name)
		}
		if err := writeExecutable(root, name, archive); err != nil {
			return executables, fmt.Errorf("write %s: %w", name, err)
		}
		executables++
	}
}

func writeExecutable(root *os.Root, name string, contents io.Reader) (resultErr error) {
	file, err := root.OpenFile(name, os.O_CREATE|os.O_EXCL|os.O_WRONLY, executableFileMode)
	if err != nil {
		return err
	}
	defer func() { resultErr = errors.Join(resultErr, file.Close()) }()
	if _, err := io.Copy(file, contents); err != nil {
		return err
	}
	if err := file.Chmod(executableFileMode); err != nil {
		return err
	}
	return file.Sync()
}

func pruneGVisor(directory string, referenced []string) error {
	entries, err := os.ReadDir(directory)
	if err != nil {
		return fmt.Errorf("list the installed gVisor releases: %w", err)
	}
	kept := make(map[string]bool, len(referenced))
	for _, asset := range referenced {
		kept[filepath.Dir(asset)] = true
	}
	for _, entry := range entries {
		installed := filepath.Join(directory, entry.Name())
		if kept[installed] {
			continue
		}
		if err := os.RemoveAll(installed); err != nil {
			return fmt.Errorf("remove an unused gVisor release: %w", err)
		}
	}
	return nil
}
