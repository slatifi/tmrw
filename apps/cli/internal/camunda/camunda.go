package camunda

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"mime/multipart"
	"sort"
)

const GUIDELINE_ID_PREFIX = "guideline_"

type GuidelineDefinition struct {
	Id   string `json:"processDefinitionId"`
	Name string `json:"name"`
}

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
	err := c.sendMessage(fmt.Sprintf("uncontrolled_%s%d", GUIDELINE_ID_PREFIX, guidelineID), patientID)
	if _, ok := err.(NotFoundError); ok {
		return fmt.Errorf("no paused guideline execution found with guideline %d for patient %s", guidelineID, patientID)
	}
	return err
}

func (c *Client) StopGuideline(guidelineID int, patientID string) error {
	err := c.sendMessage(fmt.Sprintf("end_%s%d", GUIDELINE_ID_PREFIX, guidelineID), patientID)
	if _, ok := err.(NotFoundError); ok {
		return fmt.Errorf("no running guideline execution found with guideline %d for patient %s", guidelineID, patientID)
	}
	return err
}

func (c *Client) GetGuidelines() ([]GuidelineDefinition, error) {
	reqBody := struct {
		Filter struct {
			ProcessDefinitionId struct {
				Like string `json:"$like"`
			} `json:"processDefinitionId"`
			IsLatestVersion bool `json:"isLatestVersion"`
		} `json:"filter"`
	}{}

	reqBody.Filter.ProcessDefinitionId.Like = GUIDELINE_ID_PREFIX + "*"
	reqBody.Filter.IsLatestVersion = true

	var body bytes.Buffer
	if err := json.NewEncoder(&body).Encode(reqBody); err != nil {
		return nil, fmt.Errorf("failed to encode request body: %w", err)
	}

	resp, err := c.makePostRequest("/v2/process-definitions/search", &body, "application/json")
	if err != nil {
		return nil, fmt.Errorf("failed to list guideline definitions: %w", err)
	} else if !isSuccessCode(resp.StatusCode) {
		return nil, fmt.Errorf("camunda cluster returned non-success status code during listing guideline definitions: %d", resp.StatusCode)
	}

	defer resp.Body.Close()

	var wrapped struct {
		Items []GuidelineDefinition `json:"items"`
	}

	if err := json.NewDecoder(resp.Body).Decode(&wrapped); err != nil {
		return nil, fmt.Errorf("failed to decode response body: %w", err)
	}

	for i := range wrapped.Items {
		wrapped.Items[i].Id = wrapped.Items[i].Id[len(GUIDELINE_ID_PREFIX):]
	}

	sort.Slice(wrapped.Items, func(i, j int) bool {
		return wrapped.Items[i].Name < wrapped.Items[j].Name
	})

	return wrapped.Items, nil
}

func (c *Client) StartGuideline(guidelineID int, patientID string) error {
	reqBody := struct {
		ProcessDefinitionId string `json:"processDefinitionId"`
		Variables           struct {
			PatientId string `json:"patientId"`
		} `json:"variables"`
	}{}
	reqBody.ProcessDefinitionId = GUIDELINE_ID_PREFIX + fmt.Sprint(guidelineID)
	reqBody.Variables.PatientId = patientID

	var body bytes.Buffer
	if err := json.NewEncoder(&body).Encode(reqBody); err != nil {
		return fmt.Errorf("failed to encode request body: %w", err)
	}

	resp, err := c.makePostRequest("/v2/process-instances", &body, "application/json")

	if err != nil {
		return fmt.Errorf("failed to start guideline execution: %w", err)
	} else if !isSuccessCode(resp.StatusCode) {
		return fmt.Errorf("camunda cluster returned non-success status code during starting guideline execution: %d", resp.StatusCode)
	}

	defer resp.Body.Close()

	return nil
}
