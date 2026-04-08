package camunda

import (
	"archive/zip"
	"bytes"
	"fmt"
	"io"
	"mime/multipart"
)

func (c *Client) CheckStatus() error {
	status, err := c.makeGetRequest("/v2/status", false)

	if err != nil {
		return fmt.Errorf("failed to connect to camunda cluster: %w", err)
	} else if !isSuccessCode(status.StatusCode) {
		return fmt.Errorf("camunda cluster returned non-success status code: %d", status.StatusCode)
	}

	defer status.Body.Close()
	return nil
}

func (c *Client) CheckAuth() error {
	auth, err := c.makeGetRequest("/v2/status", true)

	if err != nil {
		return fmt.Errorf("failed to authenticate with camunda cluster: %w", err)
	} else if !isSuccessCode(auth.StatusCode) {
		return fmt.Errorf("camunda cluster returned non-success status code during authentication: %d", auth.StatusCode)
	}

	defer auth.Body.Close()
	return nil
}

func (c *Client) CreateDeployment(zipPath string) error {
	var body bytes.Buffer
	writer := multipart.NewWriter(&body)
	reader, err := zip.OpenReader(zipPath)

	if err != nil {
		return fmt.Errorf("failed to open zip file: %w", err)
	}

	defer reader.Close()

	for _, file := range reader.File {
		part, err := writer.CreateFormFile("resources", file.Name)
		if err != nil {
			return fmt.Errorf("failed to create form file: %w", err)
		}

		f, err := file.Open()
		if err != nil {
			return fmt.Errorf("failed to open file in zip: %w", err)
		}

		defer f.Close()

		if _, err := io.Copy(part, f); err != nil {
			return fmt.Errorf("failed to copy file data to form: %w", err)
		}
	}

	if err := writer.Close(); err != nil {
		return fmt.Errorf("failed to close multipart writer: %w", err)
	}

	resp, err := c.makePostRequest("/v2/deployments", &body, writer.FormDataContentType())

	if err != nil {
		return fmt.Errorf("failed to create deployment: %w", err)
	} else if !isSuccessCode(resp.StatusCode) {
		return fmt.Errorf("camunda cluster returned non-success status code during deployment: %d", resp.StatusCode)
	}

	defer resp.Body.Close()

	return nil
}

func (c *Client) ResumeGuideline(guidelineID int, patientID string) error {
	err := c.sendMessage(fmt.Sprintf("uncontrolled_guideline_%d", guidelineID), patientID)
	if _, ok := err.(NotFoundError); ok {
		return fmt.Errorf("no paused guideline execution found with guideline %d for patient %s", guidelineID, patientID)
	}
	return err
}

func (c *Client) StopGuideline(guidelineID int, patientID string) error {
	err := c.sendMessage(fmt.Sprintf("end_guideline_%d", guidelineID), patientID)
	if _, ok := err.(NotFoundError); ok {
		return fmt.Errorf("no running guideline execution found with guideline %d for patient %s", guidelineID, patientID)
	}
	return err
}
