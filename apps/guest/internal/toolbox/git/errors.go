// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package git

import (
	"errors"
	"net/http"

	"github.com/snapflowio/common-go/pkg/httperror"
	"github.com/snapflowio/guest/internal/gitrepo"
)

const (
	internalServerErrorCode = "INTERNAL_SERVER_ERROR"
	outOfMemoryErrorCode    = "SANDBOX_OUT_OF_MEMORY"
)

func classifyGitError(err error) error {
	switch {
	case errors.Is(err, gitrepo.ErrUnauthorized):
		return httperror.NewUnauthorized(err)
	case errors.Is(err, gitrepo.ErrForbidden):
		return httperror.NewForbidden(err)
	case errors.Is(err, gitrepo.ErrNotFound):
		return httperror.NewNotFound(err)
	case errors.Is(err, gitrepo.ErrConflict):
		return httperror.NewConflict(err)
	case errors.Is(err, gitrepo.ErrInvalidName), errors.Is(err, gitrepo.ErrUnreachable):
		return httperror.NewBadRequest(err)
	case errors.Is(err, gitrepo.ErrOutOfMemory):
		return httperror.New(http.StatusInsufficientStorage, err.Error(), outOfMemoryErrorCode)
	default:
		return httperror.New(http.StatusInternalServerError, err.Error(), internalServerErrorCode)
	}
}
