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
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"strings"
	"time"

	"github.com/klauspost/compress/zstd"
	"github.com/opencontainers/go-digest"
	"github.com/snapflowio/common-go/pkg/atomicfile"
	"github.com/snapflowio/common-go/pkg/trustedpath"
	"github.com/snapflowio/tunnel-go/canonicaljson"
	"github.com/snapflowio/tunnel-go/reconnect"
)

const (
	GVisorVersion = "release-20261231.0"

	gvisorArchitecture = "amd64"
	gvisorArchiveURL   = "https://github.com/google/gvisor/releases/download/" + GVisorVersion + "/gvisor-x86_64.tar.zstd"
	gvisorArchiveHash  = "f1346018cb01f52c412548a429525a3dbe4bf20a95dafbfc7ae428f0e973e585"

	gvisorDirectoryName  = "gvisor"
	gvisorRuntime        = "runsc"
	gvisorSidecars       = "gvisor-bin"
	gvisorStagingPattern = ".staging-*"

	gvisorDownloadAttempts = 4
	gvisorMinimumRetry     = 2 * time.Second
	gvisorMaximumRetry     = 30 * time.Second
	gvisorRetryFactor      = 2
	gvisorRetryJitter      = 0.2

	RoleGVisor FileRole = "gvisor"
)

type GVisor struct {
	Runtime  string
	Version  string
	Identity string
}

func InstallGVisor(ctx context.Context, architecture, stateRoot string) (GVisor, error) {
	if architecture != gvisorArchitecture {
		return GVisor{}, fmt.Errorf("container isolation works only on x86_64 machines, and this one is %s", architecture)
	}
	installed := filepath.Join(stateRoot, gvisorDirectoryName, gvisorArchiveHash)
	archive := upstreamAsset{URL: gvisorArchiveURL, SHA256: gvisorArchiveHash}
	if verifyGVisor(installed) != nil {
		if err := installGVisor(ctx, upstreamClient(), archive, installed); err != nil {
			return GVisor{}, err
		}
	}
	return GVisor{
		Runtime: filepath.Join(installed, gvisorRuntime), Version: GVisorVersion,
		Identity: digest.NewDigestFromEncoded(digest.SHA256, gvisorArchiveHash).String(),
	}, nil
}

func PruneGVisor(stateRoot string, kept []string) error {
	directory := filepath.Join(stateRoot, gvisorDirectoryName)
	entries, err := os.ReadDir(directory)
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return fmt.Errorf("list the installed gVisor releases: %w", err)
	}
	inUse := make(map[string]bool, len(kept))
	for _, file := range kept {
		inUse[filepath.Dir(file)] = true
	}
	for _, entry := range entries {
		installed := filepath.Join(directory, entry.Name())
		if inUse[installed] {
			continue
		}
		if err := Discard(installed); err != nil {
			return fmt.Errorf("remove an unused gVisor release: %w", err)
		}
	}
	return nil
}

func installGVisor(ctx context.Context, client *http.Client, asset upstreamAsset, installed string) (resultErr error) {
	directory := filepath.Dir(installed)
	if err := trustedpath.Create(directory, releaseDirectoryMode); err != nil {
		return fmt.Errorf("create the gVisor directory: %w", err)
	}
	archive, err := downloadGVisor(ctx, client, asset)
	if err != nil {
		return fmt.Errorf("download gVisor %s: %w", GVisorVersion, err)
	}
	staging, err := os.MkdirTemp(directory, gvisorStagingPattern)
	if err != nil {
		return fmt.Errorf("stage gVisor: %w", err)
	}
	defer func() { resultErr = errors.Join(resultErr, os.RemoveAll(staging)) }()
	if err := os.Chmod(staging, releaseDirectoryMode); err != nil {
		return fmt.Errorf("open the gVisor directory: %w", err)
	}
	files, err := extractGVisor(archive, staging)
	if err != nil {
		return fmt.Errorf("extract gVisor: %w", err)
	}
	if err := recordGVisor(staging, files); err != nil {
		return fmt.Errorf("record the gVisor files: %w", err)
	}
	if err := Discard(installed); err != nil {
		return fmt.Errorf("remove a damaged gVisor release: %w", err)
	}
	if err := os.Rename(staging, installed); err != nil {
		return fmt.Errorf("install gVisor: %w", err)
	}
	return atomicfile.SyncDirectory(directory)
}

func downloadGVisor(ctx context.Context, client *http.Client, asset upstreamAsset) ([]byte, error) {
	backoff := reconnect.Backoff{
		Minimum: gvisorMinimumRetry, Maximum: gvisorMaximumRetry, Factor: gvisorRetryFactor, Jitter: gvisorRetryJitter,
	}
	for attempt := 1; ; attempt++ {
		archive, err := downloadAsset(ctx, client, asset)
		if err == nil {
			return archive, nil
		}
		if attempt == gvisorDownloadAttempts || !reconnect.Wait(ctx, backoff.Next()) {
			return nil, err
		}
	}
}

func extractGVisor(contents []byte, destination string) (files []File, resultErr error) {
	decoder, err := zstd.NewReader(bytes.NewReader(contents), zstd.WithDecoderConcurrency(1))
	if err != nil {
		return nil, err
	}
	defer decoder.Close()
	root, err := os.OpenRoot(destination)
	if err != nil {
		return nil, err
	}
	defer func() { resultErr = errors.Join(resultErr, root.Close()) }()
	if err := errors.Join(root.Mkdir(gvisorSidecars, releaseDirectoryMode), root.Chmod(gvisorSidecars, releaseDirectoryMode)); err != nil {
		return nil, err
	}
	return unpackGVisor(tar.NewReader(decoder), root)
}

func unpackGVisor(archive *tar.Reader, root *os.Root) (files []File, err error) {
	for {
		header, err := archive.Next()
		if errors.Is(err, io.EOF) {
			return files, nil
		}
		if err != nil {
			return nil, err
		}
		name := path.Clean(header.Name)
		if header.Typeflag != tar.TypeReg || name != gvisorRuntime && path.Dir(name) != gvisorSidecars {
			continue
		}
		file, err := storeGVisorFile(archive, root, name, header.Size)
		if err != nil {
			return nil, err
		}
		files = append(files, file)
	}
}

func storeGVisorFile(archive io.Reader, root *os.Root, name string, size int64) (File, error) {
	if strings.Contains(name, "..") {
		return File{}, fmt.Errorf("the gVisor archive contains unsafe path %q", name)
	}
	if size > maximumArchiveFileBytes {
		return File{}, fmt.Errorf("%s is too large", name)
	}
	if err := extractRegularFile(archive, root, name, size, executableFileMode); err != nil {
		return File{}, err
	}
	identity, err := fileDigest(filepath.Join(root.Name(), filepath.FromSlash(name)), size)
	if err != nil {
		return File{}, fmt.Errorf("hash %s: %w", name, err)
	}
	return File{
		Role: RoleGVisor, Path: name, Version: GVisorVersion, SHA256: identity, Size: size, Mode: executableFileMode,
	}, nil
}

func recordGVisor(directory string, files []File) error {
	encoded, err := json.Marshal(files)
	if err != nil {
		return err
	}
	if err := atomicfile.SyncDirectory(filepath.Join(directory, gvisorSidecars)); err != nil {
		return err
	}
	return atomicfile.WriteFile(filepath.Join(directory, ManifestFileName), encoded, readOnlyFileMode)
}

func verifyGVisor(installed string) error {
	encoded, err := readBounded(filepath.Join(installed, ManifestFileName), manifestReadLimit)
	if err != nil {
		return err
	}
	var files []File
	if err := canonicaljson.DecodeStrict(encoded, &files); err != nil {
		return err
	}
	return verifyDirectory(installed, Manifest{Files: files}, true)
}
