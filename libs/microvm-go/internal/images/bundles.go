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

package images

import (
	"context"
	"errors"
	"fmt"
	"os"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/images/imageref"
)

type BundleDisk struct {
	Bundle guest.Bundle
	Record Record
	Path   string
}

func (s *Store) SelectBundles(capabilities []guest.Feature) ([]guest.Bundle, error) {
	return guest.SelectBundles(cloneBundles(s.bundles), capabilities)
}

func (s *Store) PrepareBundles(ctx context.Context, platform string, capabilities []guest.Feature) ([]microvm.PreparedBundle, error) {
	disks, err := s.ResolveBundles(ctx, capabilities, platform)
	if err != nil {
		return nil, err
	}
	prepared := make([]microvm.PreparedBundle, 0, len(disks))
	records := make([]Record, 0, len(disks))
	for _, disk := range disks {
		prepared = append(prepared, microvm.PreparedBundle{
			Name: disk.Bundle.Name, Reference: disk.Record.DigestReference(),
			Digest: disk.Record.Digest, Platform: disk.Record.Platform, SizeBytes: disk.Record.SizeBytes,
			Capabilities: append([]guest.Feature(nil), disk.Bundle.Capabilities...),
		})
		records = append(records, disk.Record)
	}
	pinned, err := s.pinnedDigests(platform)
	if err != nil {
		return nil, err
	}
	if err := s.releaseStaleBundles(ctx, append(records, pinned...)); err != nil {
		s.logger.WarnContext(ctx, "could not release stale platform bundles", "error", err)
	}
	return prepared, nil
}

func (s *Store) PrepareGuest(ctx context.Context, platform string, bundles []guest.Bundle, capabilities []guest.Feature, report func(microvm.BundleDownload)) error {
	selected, err := guest.SelectBundles(cloneBundles(bundles), capabilities)
	if err != nil {
		return BundleSelectionError(err)
	}
	for index, bundle := range selected {
		if _, err := s.fetchBundle(ctx, bundle, platform, func(downloadedBytes, totalBytes int64) {
			report(microvm.BundleDownload{
				Number: index + 1, Count: len(selected), DownloadedBytes: downloadedBytes, TotalBytes: totalBytes,
			})
		}); err != nil {
			return err
		}
	}
	return nil
}

func (s *Store) ResolveBundles(ctx context.Context, capabilities []guest.Feature, platform string) ([]BundleDisk, error) {
	bundles, err := s.SelectBundles(capabilities)
	if err != nil {
		return nil, BundleSelectionError(err)
	}
	disks := make([]BundleDisk, 0, len(bundles))
	for _, bundle := range bundles {
		record, err := s.ResolveBundle(ctx, bundle, platform)
		if err != nil {
			return nil, err
		}
		path := s.paths.ImageDisk(record.Repository, record.DigestHex())
		if err := validateBundleRecord(bundle, platform, record, path); err != nil {
			return nil, err
		}
		disks = append(disks, BundleDisk{Bundle: bundle, Record: record, Path: path})
	}
	return disks, nil
}

func (s *Store) VerifyBundle(ctx context.Context, persisted guest.Bundle, platform, diskPath, digest string) error {
	record, err := s.ResolveBundle(ctx, persisted, platform)
	if err != nil {
		return err
	}
	if err := validateBundleRecord(persisted, platform, record, diskPath); err != nil {
		return err
	}
	if record.Digest != digest {
		return microvm.WithCause(
			microvm.CodePlatformBundleDigestMismatch,
			imageref.OperationPrepareBundle,
			fmt.Sprintf("platform bundle %q no longer matches persisted identity", persisted.Name),
			fmt.Errorf("persisted digest %s, resolved digest %s", digest, record.Digest),
		)
	}
	return nil
}

func (s *Store) pinnedDigests(platform string) ([]Record, error) {
	records := make([]Record, 0, len(s.pinned))
	for _, image := range s.pinned {
		if record, err := s.cachedReady(image, platform); err == nil {
			records = append(records, record)
			continue
		}
		reference, err := imageref.ParseReference(image)
		if err != nil {
			return nil, fmt.Errorf("parse pinned image %s: %w", image, err)
		}
		records = append(records, Record{Repository: reference.Repository(), Digest: reference.Digest()})
	}
	return records, nil
}

func (s *Store) ResolveBundle(ctx context.Context, bundle guest.Bundle, platform string) (Record, error) {
	return s.fetchBundle(ctx, bundle, platform, unreportedDownload)
}

func (s *Store) fetchBundle(ctx context.Context, bundle guest.Bundle, platform string, report downloadReport) (Record, error) {
	record, err := s.ensureDiskArtifact(ctx, bundle.Image, cloneRegistry(s.bundleRegistry), platform, report)
	if err != nil {
		return Record{}, microvm.WithCause(
			microvm.CodePlatformBundleFetchFailed,
			imageref.OperationPrepareBundle,
			fmt.Sprintf("platform bundle %q could not be resolved", bundle.Name),
			err,
		)
	}
	return record, nil
}

func (s *Store) releaseStaleBundles(ctx context.Context, current []Record) error {
	keep := make(map[string]map[string]bool)
	for _, record := range current {
		if keep[record.Repository] == nil {
			keep[record.Repository] = make(map[string]bool)
		}
		keep[record.Repository][record.Digest] = true
	}
	protected, err := s.protected.ProtectedImageDirs()
	if err != nil {
		return fmt.Errorf("find platform bundles held by runtimes: %w", err)
	}
	for repository, digests := range keep {
		released, err := s.releaseUnkept(ctx, repository, digests, protected)
		if err != nil {
			return fmt.Errorf("release stale platform bundles of %s: %w", repository, err)
		}
		if released > 0 {
			s.logger.InfoContext(ctx, "stale platform bundles released", "repository", repository, "released", released)
		}
	}
	return nil
}

func BundleContractError(cause error) error {
	return microvm.WithCause(
		microvm.CodePlatformBundleMountFailed,
		imageref.OperationPrepareBundle,
		"sandbox platform bundle mount contract is invalid",
		cause,
	)
}

func BundleSelectionError(err error) error {
	switch {
	case errors.Is(err, guest.ErrMutableBundleReference):
		return microvm.WithCause(
			microvm.CodePlatformBundleMutable,
			imageref.OperationPrepareBundle,
			"platform bundle must use an immutable digest reference",
			err,
		)
	case errors.Is(err, guest.ErrBundleNotConfigured):
		return microvm.WithCause(
			microvm.CodePlatformBundleNotConfigured,
			imageref.OperationPrepareBundle,
			"requested guest capabilities are not configured on this machine",
			err,
		)
	default:
		return microvm.WithCause(
			microvm.CodePlatformBundleNotConfigured,
			imageref.OperationPrepareBundle,
			"platform bundle configuration is invalid",
			err,
		)
	}
}

func validateBundleRecord(bundle guest.Bundle, requestedPlatform string, record Record, diskPath string) error {
	reference, err := imageref.ParseReference(bundle.Image)
	if err != nil {
		return microvm.WithCause(
			microvm.CodePlatformBundleFetchFailed,
			imageref.OperationPrepareBundle,
			fmt.Sprintf("platform bundle %q has an invalid OCI reference", bundle.Name),
			err,
		)
	}
	if reference.IsDigest() && reference.Digest() != record.Digest {
		return microvm.WithCause(
			microvm.CodePlatformBundleDigestMismatch,
			imageref.OperationPrepareBundle,
			fmt.Sprintf("platform bundle %q resolved to an unexpected digest", bundle.Name),
			fmt.Errorf("requested digest %s, resolved digest %s", reference.Digest(), record.Digest),
		)
	}
	requested, err := imageref.ParsePlatform(requestedPlatform)
	if err != nil {
		return microvm.WithCause(
			microvm.CodePlatformBundleUnavailable,
			imageref.OperationPrepareBundle,
			fmt.Sprintf("platform bundle %q was requested for an invalid platform", bundle.Name),
			err,
		)
	}
	resolved, err := imageref.ParsePlatform(record.Platform)
	if err != nil || !requested.Matches(resolved) {
		if err == nil {
			err = fmt.Errorf("requested platform %s, resolved platform %s", requested, resolved)
		}
		return microvm.WithCause(
			microvm.CodePlatformBundleUnavailable,
			imageref.OperationPrepareBundle,
			fmt.Sprintf("platform bundle %q is unavailable for %s", bundle.Name, requested),
			err,
		)
	}
	if record.Status != StatusReady {
		return microvm.WithCause(
			microvm.CodePlatformBundleFetchFailed,
			imageref.OperationPrepareBundle,
			fmt.Sprintf("platform bundle %q is not ready", bundle.Name),
			fmt.Errorf("image status is %q", record.Status),
		)
	}
	info, err := os.Stat(diskPath)
	if err != nil {
		return microvm.WithCause(
			microvm.CodePlatformBundleFetchFailed,
			imageref.OperationPrepareBundle,
			fmt.Sprintf("platform bundle %q disk is unavailable", bundle.Name),
			err,
		)
	}
	if !info.Mode().IsRegular() {
		return microvm.WithCause(
			microvm.CodePlatformBundleFetchFailed,
			imageref.OperationPrepareBundle,
			fmt.Sprintf("platform bundle %q disk is invalid", bundle.Name),
			fmt.Errorf("prepared disk %s is not a regular file", diskPath),
		)
	}
	return nil
}

func cloneBundles(bundles []guest.Bundle) []guest.Bundle {
	cloned := make([]guest.Bundle, len(bundles))
	for index := range bundles {
		cloned[index] = bundles[index]
		cloned[index].Capabilities = append([]guest.Feature(nil), bundles[index].Capabilities...)
		cloned[index].Components = append([]guest.Manifest(nil), bundles[index].Components...)
	}
	return cloned
}

func cloneRegistry(registry *microvm.Registry) *microvm.Registry {
	if registry == nil {
		return nil
	}
	cloned := *registry
	if registry.Project != nil {
		project := *registry.Project
		cloned.Project = &project
	}
	return &cloned
}
