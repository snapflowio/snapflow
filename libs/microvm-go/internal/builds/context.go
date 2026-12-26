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
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"net/http"
	"net/url"
	"os"
	"path"
	"strings"
	"syscall"

	"github.com/docker/go-units"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/transfer"
	"github.com/snapflowio/tunnel-go/reconnect"
)

const (
	maxContextRedirects     = 3
	contextParentDirMode    = 0o755
	gzipMagic               = "\x1f\x8b"
	dockerfileName          = "Dockerfile"
	archiveRootEntry        = "."
	operationPrepareContext = "prepare build context"
)

func invalidContextf(format string, args ...any) error {
	return microvm.Errorf(microvm.CodeInvalidBuildContext, operationPrepareContext, format, args...)
}

func contextEntryError(err error) error {
	if errors.Is(err, microvm.ErrInvalidBuildContext) {
		return err
	}
	var pathErr *fs.PathError
	if !errors.As(err, &pathErr) {
		return err
	}
	var errno syscall.Errno
	if errors.As(pathErr.Err, &errno) && !archiveShapedErrno(errno) {
		return err
	}
	return &microvm.Error{Code: microvm.CodeInvalidBuildContext, Op: operationPrepareContext, Err: err}
}

func archiveShapedErrno(errno syscall.Errno) bool {
	switch errno {
	case syscall.ELOOP, syscall.ENOTDIR, syscall.EEXIST, syscall.EISDIR:
		return true
	default:
		return false
	}
}

func (run buildRun) loadContexts(ctx context.Context) error {
	workspace, config := run.job.workspace, run.config
	expansion := &archiveExpansion{
		archiveLimits: archiveLimits{
			subject: contextSubject, bytes: config.contextBytes(), entries: config.MaxContextEntries, foreignLinks: true,
			namedTops: topDirectories(run.job.namedPaths),
		},
		claim: func(bytes int64) error { return workspace.Claim(ctx, bytes) },
	}
	for _, archive := range run.job.request.Source.Contexts {
		if err := run.loadContext(ctx, archive, expansion); err != nil {
			return sourceFetchError(ctx, err)
		}
	}
	return nil
}

func topDirectories(names []string) []string {
	tops := make([]string, 0, len(names))
	for _, name := range names {
		tops = append(tops, topDirectory(strings.TrimPrefix(path.Clean("/"+strings.TrimSpace(name)), "/")))
	}
	return tops
}

func definedPaths(definition microvm.BuildDefinition) []string {
	return []string{
		definition.Directory, definition.PublishDirectory, definition.ContextPath,
		path.Join(definition.Directory, definition.DockerfilePath),
	}
}

func (run buildRun) loadContext(ctx context.Context, archive microvm.BuildContextArchive, expansion *archiveExpansion) (returnErr error) {
	expectedHash, err := buildContextSHA256(archive.Hash)
	if err != nil {
		return err
	}
	target, err := run.config.Transfers.Parse(archive.DownloadURL)
	if err != nil {
		return fmt.Errorf("build context URL: %w", err)
	}
	downloaded, err := transfer.Retry(ctx, func() (contextArchive, error) {
		return run.downloadContext(ctx, target, expectedHash)
	})
	if err != nil {
		return fmt.Errorf("download build context %s: %w", archive.Hash, err)
	}
	defer func() { returnErr = errors.Join(returnErr, downloaded.remove(run.job.workspace)) }()
	return extractArchive(downloaded.path, run.job.workspace.context, expansion)
}

type contextArchive struct {
	path  string
	bytes int64
}

func (archive contextArchive) remove(workspace buildWorkspace) error {
	if err := fileio.Remove(archive.path, "build context archive"); err != nil {
		return err
	}
	workspace.Refund(archive.bytes)
	return nil
}

func (run buildRun) downloadContext(ctx context.Context, target *url.URL, expectedHash string) (_ contextArchive, returnErr error) {
	response, err := fetchContextArchive(ctx, target, run.config.Transfers)
	if err != nil {
		return contextArchive{}, err
	}
	defer func() {
		returnErr = errors.Join(returnErr, fileio.Close(response.Body, "build context response"))
	}()
	if response.StatusCode < http.StatusOK || response.StatusCode >= http.StatusMultipleChoices {
		return contextArchive{}, transfer.ClassifyStatus(response, fmt.Errorf("object store returned %s", response.Status))
	}
	limitBytes := run.config.MaxContextArchiveMiB * units.MiB
	size := response.ContentLength
	if size < 0 {
		size = limitBytes
	}
	if size > limitBytes {
		return contextArchive{}, reconnect.Permanent(archiveTooLarge(limitBytes))
	}
	workspace := run.job.workspace
	if err := workspace.Claim(ctx, size); err != nil {
		return contextArchive{}, reconnect.Permanent(err)
	}
	archivePath, actualHash, err := storeContextArchive(response.Body, workspace.Path(), limitBytes)
	if err != nil {
		workspace.Refund(size)
		return contextArchive{}, err
	}
	archive := contextArchive{path: archivePath, bytes: size}
	if actualHash != expectedHash {
		mismatch := fmt.Errorf("build context checksum mismatch: expected %s got %s", expectedHash, actualHash)
		return contextArchive{}, reconnect.Permanent(errors.Join(mismatch, archive.remove(workspace)))
	}
	return archive, nil
}

func archiveTooLarge(limitBytes int64) error {
	return invalidContextf("the build context archive exceeds %s", units.BytesSize(float64(limitBytes)))
}

func fetchContextArchive(ctx context.Context, target *url.URL, transfers transfer.Policy) (*http.Response, error) {
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, target.String(), nil)
	if err != nil {
		return nil, reconnect.Permanent(fmt.Errorf("create build context request: %w", err))
	}
	client := &http.Client{
		Transport:     transfers.Transport(target),
		CheckRedirect: sameOriginRedirect,
	}
	return transfer.Send(client, request)
}

func sameOriginRedirect(next *http.Request, via []*http.Request) error {
	if len(via) >= maxContextRedirects {
		return errors.New("too many build context redirects")
	}
	previous := via[len(via)-1].URL
	if !strings.EqualFold(next.URL.Scheme, previous.Scheme) || !strings.EqualFold(next.URL.Host, previous.Host) {
		return errors.New("build context redirect changed origin")
	}
	return nil
}

func storeContextArchive(body io.Reader, directory string, limitBytes int64) (string, string, error) {
	temp, err := os.CreateTemp(directory, ".snapflow-build-context-*.tar")
	if err != nil {
		return "", "", fmt.Errorf("create build context temp file: %w", err)
	}
	hasher := sha256.New()
	written, copyErr := io.Copy(io.MultiWriter(temp, hasher), io.LimitReader(body, limitBytes+1))
	closeErr := temp.Close()
	var storeErr error
	switch {
	case copyErr != nil:
		storeErr = errors.Join(fmt.Errorf("write build context archive: %w", copyErr), closeErr)
	case written > limitBytes:
		storeErr = reconnect.Permanent(errors.Join(archiveTooLarge(limitBytes), closeErr))
	case closeErr != nil:
		storeErr = fmt.Errorf("close build context archive: %w", closeErr)
	}
	if storeErr != nil {
		return "", "", errors.Join(storeErr, os.Remove(temp.Name()))
	}
	return temp.Name(), hex.EncodeToString(hasher.Sum(nil)), nil
}

func buildContextSHA256(value string) (string, error) {
	normalized := strings.TrimPrefix(strings.TrimSpace(strings.ToLower(value)), "sha256:")
	if len(normalized) != sha256.Size*2 {
		return "", errors.New("build context hash must be a SHA-256 digest")
	}
	decoded, err := hex.DecodeString(normalized)
	if err != nil || len(decoded) != sha256.Size {
		return "", errors.New("build context hash must be a SHA-256 digest")
	}
	return normalized, nil
}
