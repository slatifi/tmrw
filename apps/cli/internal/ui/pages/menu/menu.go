package menu

import (
	"strings"
	"time"

	"charm.land/bubbles/v2/list"
	tea "charm.land/bubbletea/v2"
	"github.com/slatifi/tmrw/apps/cli/internal/ui/components/common"
)

type SuccessMsg interface {
	String() string
}

type ShowSuccessMsg struct{ Text string }
type DeployNavigateMsg struct{}
type StartNavigateMsg struct{}
type ResumeNavigateMsg struct{}
type StopNavigateMsg struct{}
type ConfigNavigateMsg struct{}

type action int

const (
	actionDeploy action = iota
	actionStart
	actionResume
	actionStop
	actionConfig
)

type item struct {
	action action
	title  string
	desc   string
}

func (i item) Title() string       { return i.title }
func (i item) Description() string { return i.desc }
func (i item) FilterValue() string { return i.title }

type Model struct {
	list    list.Model
	success string
}

func SetSuccessMessage(text string) tea.Cmd {
	return func() tea.Msg {
		return ShowSuccessMsg{Text: text}
	}
}

func New() Model {
	m := Model{}
	items := []list.Item{
		item{action: actionDeploy, title: "Deploy", desc: "Deploy a TMRW BPMN zip file to Camunda"},
		item{action: actionStart, title: "Start", desc: "Start a new guideline execution"},
		item{action: actionResume, title: "Resume", desc: "Resume a paused guideline execution"},
		item{action: actionStop, title: "Stop", desc: "Stop a running guideline execution"},
		item{action: actionConfig, title: "Config", desc: "View and edit configuration"},
	}

	m.list = list.New(items, list.NewDefaultDelegate(), 0, 0)
	m.list.Title = "Main Menu"
	return m
}

func (m Model) Init() tea.Cmd {
	return nil
}

func (m Model) Update(msg tea.Msg) (tea.Model, tea.Cmd) {
	switch msg := msg.(type) {
	case tea.KeyPressMsg:
		if msg.String() == "enter" {
			switch m.list.SelectedItem().(item).action {
			case actionDeploy:
				return m, func() tea.Msg { return DeployNavigateMsg{} }

			case actionConfig:
				return m, func() tea.Msg { return ConfigNavigateMsg{} }

			case actionStart:
				return m, func() tea.Msg { return StartNavigateMsg{} }

			case actionResume:
				return m, func() tea.Msg { return ResumeNavigateMsg{} }

			case actionStop:
				return m, func() tea.Msg { return StopNavigateMsg{} }
			}
		}
	case tea.WindowSizeMsg:
		width, height := common.ShellBodySize(msg.Width, msg.Height, common.ScreenStyle, "")
		m.list.SetSize(width, height)
		return m, nil
	case ShowSuccessMsg:
		m.success = msg.Text

		if msg.Text != "" {
			return m, tea.Tick(time.Second*3, func(_ time.Time) tea.Msg {
				return ShowSuccessMsg{Text: ""}
			})
		}
		return m, nil
	}

	var cmd tea.Cmd
	m.list, cmd = m.list.Update(msg)
	return m, cmd
}

func (m Model) View() tea.View {
	var body strings.Builder

	if m.success != "" {
		body.WriteString(common.SuccessStyle.Render(m.success) + "\n\n")
	}
	body.WriteString(m.list.View())

	return common.RenderShell(common.ShellOptions{
		Style: common.ScreenStyle,
		Body:  body.String(),
	})
}
