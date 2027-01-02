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
	"strings"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/images/imageref"
	"github.com/snapflowio/microvm-go/internal/images/ociregistry"
)

type Status string

const (
	StatusResolved Status = "resolved"
	StatusReady    Status = "ready"
)

type Source string

const (
	SourceOCI          Source = "oci"
	SourceDiskArtifact Source = "disk-artifact"
)

type Record struct {
	Reference    string            `json:"reference"`
	Repository   string            `json:"repository"`
	Digest       string            `json:"digest"`
	Platform     string            `json:"platform"`
	Status       Status            `json:"status"`
	Source       Source            `json:"source"`
	Error        string            `json:"error,omitempty"`
	Entrypoint   []string          `json:"entrypoint,omitempty"`
	Cmd          []string          `json:"cmd,omitempty"`
	User         string            `json:"user,omitempty"`
	Env          map[string]string `json:"env,omitempty"`
	Labels       map[string]string `json:"labels,omitempty"`
	WorkingDir   string            `json:"workingDir,omitempty"`
	StopSignal   string            `json:"stopSignal,omitempty"`
	SizeBytes    int64             `json:"sizeBytes"`
	Entitlements []string          `json:"entitlements,omitempty"`
	CreatedAt    time.Time         `json:"createdAt"`
	UpdatedAt    time.Time         `json:"updatedAt"`
}

func (r Record) DigestReference() string {
	return r.Repository + imageref.DigestSeparator + r.Digest
}

func (r Record) Info() microvm.ImageInfo {
	return microvm.ImageInfo{
		Reference:  r.Reference,
		Repository: r.Repository,
		Digest:     r.Digest,
		Platform:   r.Platform,
		Entrypoint: append([]string(nil), r.Entrypoint...),
		Command:    append([]string(nil), r.Cmd...),
		SizeBytes:  r.SizeBytes,
	}
}

func (r Record) ConfigDriveImage() guestconfig.Image {
	return guestconfig.Image{Entrypoint: r.Entrypoint, Cmd: r.Cmd, User: r.User, WorkingDir: r.WorkingDir, Env: r.Env, StopSignal: r.StopSignal}
}

func (r Record) DigestHex() string {
	return digestHex(r.Digest)
}

func recordFromMetadata(metadata ociregistry.Metadata, status Status, sizeBytes int64) Record {
	now := time.Now().UTC()
	return Record{
		Reference:  metadata.Reference,
		Repository: metadata.Repository,
		Digest:     metadata.Digest,
		Platform:   metadata.Platform.String(),
		Status:     status,
		Source:     SourceOCI,
		Entrypoint: metadata.Entrypoint,
		Cmd:        metadata.Cmd,
		User:       metadata.User,
		Env:        metadata.Env,
		Labels:     metadata.Labels,
		WorkingDir: metadata.WorkingDir,
		StopSignal: metadata.StopSignal,
		SizeBytes:  sizeBytes,
		CreatedAt:  now,
		UpdatedAt:  now,
	}
}

func digestHex(digest string) string {
	if _, hex, found := strings.Cut(digest, ":"); found {
		return hex
	}
	return digest
}
