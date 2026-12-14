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

	gogit "github.com/go-git/go-git/v5"
	"github.com/go-git/go-git/v5/plumbing"
	"github.com/go-git/go-git/v5/plumbing/transport"
	"github.com/snapflowio/common-go/pkg/httperror"
	"github.com/snapflowio/guest/internal/gitrepo"
)

const (
	internalServerErrorCode = "INTERNAL_SERVER_ERROR"
	outOfMemoryErrorCode    = "SANDBOX_OUT_OF_MEMORY"
)

type errorClass struct {
	causes []error
	wrap   func(error) error
}

func errorClasses() []errorClass {
	return []errorClass{
		{
			causes: []error{transport.ErrAuthenticationRequired, transport.ErrInvalidAuthMethod},
			wrap:   httperror.NewUnauthorized,
		},
		{
			causes: []error{transport.ErrAuthorizationFailed},
			wrap:   httperror.NewForbidden,
		},
		{
			causes: []error{
				transport.ErrRepositoryNotFound, transport.ErrEmptyRemoteRepository, gogit.ErrRepositoryNotExists,
				gogit.ErrBranchNotFound, gogit.ErrRemoteNotFound, gogit.ErrTagNotFound,
				plumbing.ErrReferenceNotFound, plumbing.ErrObjectNotFound,
			},
			wrap: httperror.NewNotFound,
		},
		{
			causes: []error{
				gogit.ErrNonFastForwardUpdate, gogit.ErrWorktreeNotClean, gogit.ErrUnstagedChanges,
				gogit.ErrRepositoryAlreadyExists, gogit.ErrBranchExists, gogit.ErrFastForwardMergeNotPossible,
			},
			wrap: httperror.NewConflict,
		},
		{
			causes: []error{gitrepo.ErrOutOfMemory},
			wrap:   newOutOfMemoryError,
		},
	}
}

func newOutOfMemoryError(err error) error {
	return httperror.New(http.StatusInsufficientStorage, err.Error(), outOfMemoryErrorCode)
}

func classifyGitError(err error) error {
	for _, class := range errorClasses() {
		for _, cause := range class.causes {
			if errors.Is(err, cause) {
				return class.wrap(err)
			}
		}
	}
	return httperror.New(http.StatusInternalServerError, err.Error(), internalServerErrorCode)
}
