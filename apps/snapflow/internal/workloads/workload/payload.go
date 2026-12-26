// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package workload

import (
	"errors"
	"fmt"

	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const InvalidRequestErrorCode = "INVALID_REQUEST_BODY"

type invalidPayloadError struct {
	err error
}

func (e *invalidPayloadError) Error() string {
	return fmt.Sprintf("invalid job payload: %v", e.err)
}

func (e *invalidPayloadError) Unwrap() error {
	return e.err
}

func (e *invalidPayloadError) ErrorCode() string {
	return InvalidRequestErrorCode
}

func RequirePayload[Payload any](payload *Payload, name string) (*Payload, error) {
	if payload == nil {
		return nil, &invalidPayloadError{err: fmt.Errorf("the job carries no %s payload", name)}
	}
	return payload, nil
}

func ValidatePayload(payload *apiclient.JobPayload) error {
	var errs []error
	if build := payload.BuildImage; build != nil {
		if build.PushToInternalRegistry && build.Registry == nil {
			errs = append(errs, errors.New("buildImage.registry is required when pushing to the internal registry"))
		}
	}
	if compose := payload.PrepareCompose; compose != nil {
		errs = append(errs, validateComposeSource(compose))
	}
	if restore := payload.RestoreVolume; restore != nil {
		errs = append(errs, requireUnique("restoreVolume.backup.packs", restore.Backup.Packs, func(pack *apiclient.VolumeBackupObject) string {
			return pack.ArtifactId.String()
		}))
	}
	if err := errors.Join(errs...); err != nil {
		return &invalidPayloadError{err: err}
	}
	return nil
}

func validateComposeSource(compose *apiclient.PrepareComposePayload) error {
	sources := 0
	for _, present := range []bool{compose.Git != nil, len(compose.Contexts) > 0, compose.ComposeFile != nil} {
		if present {
			sources++
		}
	}
	if sources != 1 {
		return errors.New("prepareCompose must carry exactly one of a repository, source archives or the content of the Compose file")
	}
	return nil
}
