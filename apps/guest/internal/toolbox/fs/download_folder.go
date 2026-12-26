// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package fs

import (
	"archive/zip"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"log/slog"
	"mime"
	"net/http"
	"os"
	"path/filepath"

	"github.com/labstack/echo/v5"
	"golang.org/x/sys/unix"
)

const (
	archiveMaximumGiB   = 10
	archiveMaximumBytes = archiveMaximumGiB << 30
	archiveExtension    = ".zip"
	archiveContentType  = "application/zip"
	archiveRootName     = "root"
)

var errArchiveTooLarge = fmt.Errorf("the folder is larger than the %d GiB download limit", archiveMaximumGiB)

// @Summary		Download a folder
// @Description	Download a folder as a zip file. Symbolic links are kept as links and never followed; sockets, devices and kernel file systems are left out. Folders over 10 GiB are refused. A HEAD request runs the same checks without sending the files.
// @Tags			File system
// @Produce		application/zip
// @Param			path		query	string	true	"Folder path to download"
// @Param			container	query	string	false	"Container to work in; required when several containers are running"
// @Success		200			{file}	binary
// @Router			/files/archive [get]
// @id				DownloadFolder
func DownloadFolder(c *echo.Context) (returnErr error) {
	requestedPath := c.QueryParam("path")
	if requestedPath == "" {
		return badRequest("path is required")
	}
	path, err := filepath.Abs(requestedPath)
	if err != nil {
		return badRequest(fmt.Sprintf("invalid path: %v", err))
	}
	info, err := os.Stat(path)
	if err != nil {
		return pathError(err)
	}
	if !info.IsDir() {
		return badRequest(path + " is not a folder; download it as a file")
	}
	root, err := os.OpenRoot(path)
	if err != nil {
		return pathError(err)
	}
	defer func() {
		returnErr = errors.Join(returnErr, root.Close())
	}()
	if err := measureFolder(root); err != nil {
		if errors.Is(err, errArchiveTooLarge) {
			return echo.NewHTTPError(http.StatusRequestEntityTooLarge, err.Error())
		}
		return pathError(err)
	}

	name := filepath.Base(path)
	if path == string(filepath.Separator) {
		name = archiveRootName
	}
	header := c.Response().Header()
	header.Set(echo.HeaderContentType, archiveContentType)
	header.Set(echo.HeaderContentDisposition, mime.FormatMediaType("attachment", map[string]string{"filename": name + archiveExtension}))
	header.Set(echo.HeaderCacheControl, "no-store")
	if c.Request().Method == http.MethodHead {
		return c.NoContent(http.StatusOK)
	}
	if err := writeArchive(c.Response(), root, name); err != nil {
		slog.WarnContext(c.Request().Context(), "Folder download stopped", "error", err)
		panic(http.ErrAbortHandler)
	}
	return nil
}

func measureFolder(root *os.Root) error {
	var total int64
	return walkArchived(root, func(_ string, info fs.FileInfo) error {
		if info.Mode().IsRegular() {
			total += info.Size()
		}
		if total > archiveMaximumBytes {
			return errArchiveTooLarge
		}
		return nil
	})
}

func writeArchive(destination io.Writer, root *os.Root, name string) error {
	archive := zip.NewWriter(destination)
	remaining := int64(archiveMaximumBytes)
	err := walkArchived(root, func(path string, info fs.FileInfo) error {
		written, err := writeArchiveEntry(archive, root, name, path, info, remaining)
		remaining -= written
		return err
	})
	if err != nil {
		return err
	}
	return archive.Close()
}

func walkArchived(root *os.Root, visit func(path string, info fs.FileInfo) error) error {
	return fs.WalkDir(root.FS(), ".", func(path string, entry fs.DirEntry, walkErr error) error {
		if walkErr != nil {
			return ignoreRemoved(walkErr)
		}
		info, err := entry.Info()
		if err != nil {
			return ignoreRemoved(err)
		}
		switch info.Mode().Type() {
		case 0, fs.ModeSymlink:
			return visit(path, info)
		case fs.ModeDir:
			kernel, err := isKernelFilesystem(root, path)
			if err != nil {
				return ignoreRemoved(err)
			}
			if kernel {
				return fs.SkipDir
			}
			return visit(path, info)
		default:
			return nil
		}
	})
}

func ignoreRemoved(err error) error {
	if errors.Is(err, fs.ErrNotExist) {
		return nil
	}
	return err
}

func isKernelFilesystem(root *os.Root, path string) (kernel bool, returnErr error) {
	directory, err := root.Open(path)
	if err != nil {
		return false, err
	}
	defer func() {
		returnErr = errors.Join(returnErr, directory.Close())
	}()
	var stat unix.Statfs_t
	if err := unix.Fstatfs(int(directory.Fd()), &stat); err != nil {
		return false, fmt.Errorf("read the file system of %q: %w", path, err)
	}
	switch stat.Type {
	case unix.PROC_SUPER_MAGIC, unix.SYSFS_MAGIC, unix.CGROUP_SUPER_MAGIC, unix.CGROUP2_SUPER_MAGIC,
		unix.DEVPTS_SUPER_MAGIC, unix.DEBUGFS_MAGIC, unix.TRACEFS_MAGIC, unix.SECURITYFS_MAGIC, unix.BPF_FS_MAGIC:
		return true, nil
	default:
		return false, nil
	}
}

func writeArchiveEntry(archive *zip.Writer, root *os.Root, name, path string, info fs.FileInfo, remaining int64) (int64, error) {
	header, err := zip.FileInfoHeader(info)
	if err != nil {
		return 0, fmt.Errorf("describe %q: %w", path, err)
	}
	header.Name = filepath.ToSlash(filepath.Join(name, path))
	switch {
	case info.IsDir():
		header.Name += "/"
		_, err := archive.CreateHeader(header)
		return 0, err
	case info.Mode().Type() == fs.ModeSymlink:
		return 0, writeArchiveLink(archive, root, path, header)
	default:
		header.Method = zip.Deflate
		return writeArchiveFile(archive, root, path, header, remaining)
	}
}

func writeArchiveLink(archive *zip.Writer, root *os.Root, path string, header *zip.FileHeader) error {
	target, err := root.Readlink(path)
	if err != nil {
		return ignoreRemoved(err)
	}
	entry, err := archive.CreateHeader(header)
	if err != nil {
		return err
	}
	_, err = io.WriteString(entry, target)
	return err
}

func writeArchiveFile(archive *zip.Writer, root *os.Root, path string, header *zip.FileHeader, remaining int64) (written int64, returnErr error) {
	file, err := root.OpenFile(path, os.O_RDONLY|unix.O_NOFOLLOW|unix.O_NONBLOCK, 0)
	if err != nil {
		return 0, ignoreRemoved(err)
	}
	defer func() {
		returnErr = errors.Join(returnErr, file.Close())
	}()
	entry, err := archive.CreateHeader(header)
	if err != nil {
		return 0, err
	}
	written, err = io.Copy(entry, io.LimitReader(file, remaining+1))
	if err != nil {
		return written, fmt.Errorf("read %q: %w", path, err)
	}
	if written > remaining {
		return written, errArchiveTooLarge
	}
	return written, nil
}
