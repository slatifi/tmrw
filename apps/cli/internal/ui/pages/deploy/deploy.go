package deploy

import (
	"os"
	"strings"

	"charm.land/bubbles/v2/filepicker"
	"charm.land/bubbles/v2/help"
	"charm.land/bubbles/v2/key"
	"charm.land/bubbles/v2/spinner"
	tea "charm.land/bubbletea/v2"
	"charm.land/lipgloss/v2"
	"github.com/slatifi/tmrw/apps/cli/internal/config"
	"github.com/slatifi/tmrw/apps/cli/internal/ui/components/common"
)

type DeployErrorMsg struct {
	Err error
}
type DeploySuccessMsg struct{ Path string }

type Model struct {
	config       *config.Config
	filepicker   filepicker.Model
	spinner      spinner.Model
	selectedFile string
	loading      bool
	err          string
	help         help.Model
	viewportW    int
	viewportH    int
}

func New(cfg *config.Config) Model {
	fp := filepicker.New()
	fp.AllowedTypes = []string{".zip"}
	fp.CurrentDirectory, _ = os.UserHomeDir()

	s := spinner.New()
	s.Spinner = spinner.Dot
	s.Style = common.FocusedFieldStyle

	return Model{
		config:       cfg,
		filepicker:   fp,
		selectedFile: "",
		err:          "",
		loading:      false,
		spinner:      s,
		help:         help.New(),
	}
}

func (m Model) Init() tea.Cmd {
	return tea.Batch(m.filepicker.Init(), m.spinner.Tick)
}

func (m Model) Update(msg tea.Msg) (tea.Model, tea.Cmd) {
	switch msg := msg.(type) {
	case tea.WindowSizeMsg:
		m.viewportW = msg.Width
		m.viewportH = msg.Height

		contentWidth, _ := common.ShellBodySize(msg.Width, msg.Height, common.ScreenStyle, "")
		m.help.SetWidth(contentWidth)
		footer := m.help.View(keys)

		_, contentHeight := common.ShellBodySize(msg.Width, msg.Height, common.ScreenStyle, footer)
		m.filepicker.SetHeight(max(contentHeight-lipgloss.Height(m.staticBody()), 0))
		return m, nil
	case tea.KeyPressMsg:
		if key.Matches(msg, keys.Back) {
			m.loading = false
			m.selectedFile = ""
			m.err = ""
			return m, func() tea.Msg { return common.NavigateBackMsg{} }
		}
	case DeployErrorMsg:
		m.loading = false
		if msg.Err != nil {
			m.err = "Failed to deploy BPMN file: " + msg.Err.Error()
		}
		m.selectedFile = ""
		return m, nil
	case DeploySuccessMsg:
		m.loading = false
		m.err = ""
		m.selectedFile = ""
		return m, nil
	}

	if m.loading {
		var cmd tea.Cmd
		m.spinner, cmd = m.spinner.Update(msg)
		return m, cmd
	}

	var cmd tea.Cmd
	m.filepicker, cmd = m.filepicker.Update(msg)

	if didSelect, file := m.filepicker.DidSelectFile(msg); didSelect {
		m.selectedFile = file
	}

	if didSelect, path := m.filepicker.DidSelectDisabledFile(msg); didSelect {
		m.err = "Selected file is not a valid BPMN zip file: " + path
		m.selectedFile = ""
		return m, nil
	}

	if m.selectedFile != "" {
		m.loading = true
		m.err = ""

		deployCmd := func() tea.Msg {
			client, err := m.config.NewCamundaClient()
			if err != nil {
				return DeployErrorMsg{Err: err}
			}
			err = client.CreateDeployment(m.selectedFile)
			if err != nil {
				return DeployErrorMsg{Err: err}
			}
			return DeploySuccessMsg{Path: m.selectedFile}
		}

		return m, tea.Batch(cmd, deployCmd, m.spinner.Tick)
	}

	return m, cmd
}

func (m Model) View() tea.View {
	var body strings.Builder
	body.WriteString(m.staticBody())
	if m.loading {
		body.WriteString(m.spinner.View() + " Deploying " + m.selectedFile + " to Camunda...")
	} else {
		body.WriteString(m.filepicker.View())
	}

	helpText := m.help.View(keys)

	return common.RenderShell(common.ShellOptions{
		Style:          common.ScreenStyle,
		ViewportWidth:  m.viewportW,
		ViewportHeight: m.viewportH,
		Body:           body.String(),
		Footer:         helpText,
	})
}

func (m Model) staticBody() string {
	var body strings.Builder

	if m.err != "" {
		body.WriteString(common.ErrorStyle.Render(m.err))
		body.WriteString("\n\n")
	}

	body.WriteString(common.TitleStyle.Render("Deploy BPMN") + "\n\n")
	body.WriteString("Select a BPMN zip file to deploy to Camunda:\n\n")

	return body.String()
}
