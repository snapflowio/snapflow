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

package microvm

import "time"

type VolumeAttachment struct {
	ID           string                `json:"id"`
	SizeGiB      int64                 `json:"sizeGiB"`
	Filesystem   string                `json:"filesystem"`
	MountPath    string                `json:"mountPath"`
	Subpath      string                `json:"subpath,omitempty"`
	ReadOnly     bool                  `json:"readOnly,omitempty"`
	Generation   uint64                `json:"generation"`
	FencingToken string                `json:"fencingToken"`
	Restore      *RestoreVolumeRequest `json:"restore,omitempty"`
}

type EnsureVolumeRequest struct {
	ID         string
	SizeGiB    int64
	Filesystem string
}

type Volume struct {
	ID         string            `json:"id"`
	SizeGiB    int64             `json:"sizeGiB"`
	Filesystem string            `json:"filesystem"`
	Generation uint64            `json:"generation"`
	Attachment *VolumeAttachment `json:"attachment,omitempty"`
	CreatedAt  time.Time         `json:"createdAt"`
}

type VolumeBackupObject struct {
	ArtifactID  string        `json:"artifactId"`
	DownloadURL string        `json:"downloadUrl"`
	DataKey     string        `json:"dataKey"`
	RenewedURL  func() string `json:"-"`
}

func (object VolumeBackupObject) CurrentURL() string {
	if object.RenewedURL != nil {
		return object.RenewedURL()
	}
	return object.DownloadURL
}

type VolumeBackupStats struct {
	VolumeSizeBytes       int64    `json:"volumeSizeBytes"`
	PackSizeBytes         int64    `json:"packSizeBytes"`
	ManifestSizeBytes     int64    `json:"manifestSizeBytes"`
	ChangedBytes          int64    `json:"changedBytes"`
	HostMounted           bool     `json:"hostMounted"`
	ReferencedArtifactIDs []string `json:"referencedArtifactIds"`
}

type ObjectUploadCredential struct {
	AccessKeyID     string    `json:"accessKeyId"`
	SecretAccessKey string    `json:"secretAccessKey"`
	SessionToken    string    `json:"sessionToken"`
	ExpiresAt       time.Time `json:"expiresAt"`
}

type ObjectUpload struct {
	Endpoint    string `json:"endpoint"`
	Region      string `json:"region"`
	Bucket      string `json:"bucket"`
	Key         string `json:"key"`
	ContentType string `json:"contentType,omitempty"`
	ObjectUploadCredential
	RenewedCredential func() ObjectUploadCredential `json:"-"`
}

func (upload ObjectUpload) CurrentCredential() ObjectUploadCredential {
	if upload.RenewedCredential != nil {
		return upload.RenewedCredential()
	}
	return upload.ObjectUploadCredential
}

type VolumeBackupItem struct {
	VolumeID                 string              `json:"volumeId"`
	ArtifactID               string              `json:"artifactId"`
	PackUpload               ObjectUpload        `json:"packUpload"`
	ManifestUploadURL        string              `json:"manifestUploadUrl"`
	RenewedManifestUploadURL func() string       `json:"-"`
	DataKey                  string              `json:"dataKey"`
	AttachmentGeneration     uint64              `json:"attachmentGeneration"`
	FencingToken             string              `json:"fencingToken"`
	BackupGeneration         uint64              `json:"backupGeneration"`
	Base                     *VolumeBackupObject `json:"base,omitempty"`
}

func (item VolumeBackupItem) CurrentManifestUploadURL() string {
	if item.RenewedManifestUploadURL != nil {
		return item.RenewedManifestUploadURL()
	}
	return item.ManifestUploadURL
}

type VolumeBackupRequest struct {
	Items []VolumeBackupItem `json:"items"`
}

type VolumeBackupResult struct {
	VolumeID         string `json:"volumeId"`
	ArtifactID       string `json:"artifactId"`
	BackupGeneration uint64 `json:"backupGeneration"`
	VolumeBackupStats
}

type RestoreVolumeRequest struct {
	Manifest                VolumeBackupObject   `json:"manifest"`
	Packs                   []VolumeBackupObject `json:"packs"`
	ExpectedVolumeSizeBytes int64                `json:"expectedVolumeSizeBytes"`
	InstanceID              string               `json:"instanceId,omitempty"`
	Generation              uint64               `json:"generation,omitempty"`
	FencingToken            string               `json:"fencingToken,omitempty"`
}
