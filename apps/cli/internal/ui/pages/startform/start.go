package startform

import (
	"fmt"
	"strconv"
	"strings"

	"charm.land/bubbles/v2/key"
	"charm.land/bubbles/v2/list"
	"charm.land/bubbles/v2/spinner"
	"charm.land/bubbles/v2/textinput"
	tea "charm.land/bubbletea/v2"
	"github.com/slatifi/tmrw/apps/cli/internal/camunda"
	"github.com/slatifi/tmrw/apps/cli/internal/config"
	"github.com/slatifi/tmrw/apps/cli/internal/ui/components/common"
)

type SuccessMsg struct{ Text string }
type guidelinesMsg struct{ Guidelines []camunda.GuidelineDefinition }
type errorMsg struct{ Err error }
type resetMsg struct{}
type startOkMsg struct {
	GuidelineName string
	PatientID     string
}

type item struct {
	id   string
	name string
}

func (i item) Title() string       { return i.name }
func (i item) Description() string { return "ID: " + i.id }
func (i item) FilterValue() string { return i.name }

type Model struct {
	config  *config.Config
	list    list.Model
	spinner spinner.Model
	input   textinput.Model

	loading  bool
	starting bool
	err      error

	enteringPatient bool
	selected        item
}

func New(config *config.Config) Model {
	m := Model{config: config, loading: true}

	m.list = list.New([]list.Item{}, list.NewDefaultDelegate(), 0, 0)
	m.list.Title = "Start Guideline Execution"
	m.list.AdditionalShortHelpKeys = keys.ShortHelp

	s := spinner.New()
	s.Spinner = spinner.Dot
	s.Style = common.FocusedFieldStyle
	m.spinner = s

	in := textinput.New()
	in.Placeholder = "Patient ID"
	in.CharLimit = 128
	styles := in.Styles()
	styles.Cursor.Color = common.PrimaryColor
	styles.Focused.Prompt = common.FocusedFieldStyle
	styles.Focused.Text = common.FocusedFieldStyle
	styles.Blurred.Prompt = common.BlurredFieldStyle
	styles.Blurred.Text = common.BlurredFieldStyle
	in.SetStyles(styles)
	m.input = in

	return m
}

func (m Model) Load() tea.Cmd {
	return tea.Batch(m.spinner.Tick, func() tea.Msg {
		client, err := m.config.NewCamundaClient()
		if err != nil {
			return errorMsg{Err: err}
		}

		guidelines, err := client.GetGuidelines()
		if err != nil {
			return errorMsg{Err: err}
		}

		return guidelinesMsg{Guidelines: guidelines}
	})
}

func (m Model) Init() tea.Cmd {
	return m.Load()
}

func resetCmd() tea.Cmd {
	return func() tea.Msg { return resetMsg{} }
}

func (m Model) Update(msg tea.Msg) (tea.Model, tea.Cmd) {
	switch msg := msg.(type) {
	case tea.KeyPressMsg:
		if m.enteringPatient {
			if m.starting {
				break
			}

			switch {
			case key.Matches(msg, keys.Back):
				return m, resetCmd()

			case key.Matches(msg, keys.Enter):
				patientID := strings.TrimSpace(m.input.Value())
				if patientID == "" {
					m.err = fmt.Errorf("patient ID is required")
					return m, nil
				}

				guidelineID, err := strconv.Atoi(m.selected.id)
				if err != nil {
					m.err = fmt.Errorf("guideline %q has a non-numeric ID (%s)", m.selected.name, m.selected.id)
					return m, resetCmd()
				}

				m.err = nil
				m.starting = true

				cmd := func() tea.Msg {
					client, err := m.config.NewCamundaClient()
					if err != nil {
						return errorMsg{Err: err}
					}

					if err := client.StartGuideline(guidelineID, patientID); err != nil {
						return errorMsg{Err: err}
					}

					return startOkMsg{GuidelineName: m.selected.name, PatientID: patientID}
				}

				return m, tea.Batch(m.spinner.Tick, cmd)
			}
		} else {
			if m.err != nil {
				m.err = nil
				return m, nil
			}

			switch {
			case key.Matches(msg, keys.Back):
				return m, func() tea.Msg { return common.NavigateBackMsg{} }

			case key.Matches(msg, keys.Enter):
				selected, ok := m.list.SelectedItem().(item)
				if !ok {
					return m, nil
				}

				m.enteringPatient = true
				m.selected = selected
				m.input.SetValue("")
				m.input.Focus()
				m.err = nil

				return m, textinput.Blink
			}
		}

	case tea.WindowSizeMsg:
		width, height := common.ShellBodySize(msg.Width, msg.Height, common.ScreenStyle, "")
		m.list.SetSize(width, height)
		m.input.SetWidth(width)
		return m, nil

	case errorMsg:
		m.err = msg.Err
		m.loading = false
		return m, resetCmd()

	case guidelinesMsg:
		items := make([]list.Item, len(msg.Guidelines))
		for i, g := range msg.Guidelines {
			items[i] = item{id: g.Id, name: g.Name}
		}
		cmd := m.list.SetItems(items)
		m.loading = false
		return m, cmd

	case resetMsg:
		m.enteringPatient = false
		m.starting = false
		m.selected = item{}
		m.input.SetValue("")
		m.input.Blur()
		return m, nil

	case startOkMsg:
		text := fmt.Sprintf("Started guideline %q for patient %s.", msg.GuidelineName, msg.PatientID)
		m.err = nil
		return m, tea.Batch(resetCmd(), func() tea.Msg { return SuccessMsg{Text: text} })
	}

	if m.loading {
		var cmd tea.Cmd
		m.spinner, cmd = m.spinner.Update(msg)
		return m, cmd
	}

	if m.enteringPatient {
		var cmds []tea.Cmd

		var inputCmd tea.Cmd
		m.input, inputCmd = m.input.Update(msg)
		cmds = append(cmds, inputCmd)

		if m.starting {
			var spinCmd tea.Cmd
			m.spinner, spinCmd = m.spinner.Update(msg)
			cmds = append(cmds, spinCmd)
		}

		return m, tea.Batch(cmds...)
	}

	var cmd tea.Cmd
	m.list, cmd = m.list.Update(msg)
	return m, cmd
}

func (m Model) View() tea.View {
	var body strings.Builder

	switch {
	case m.loading:
		body.WriteString(common.TitleStyle.Render("Start Guideline Execution") + "\n\n")
		body.WriteString(m.spinner.View() + " Loading guidelines...")
	case m.err != nil:
		body.WriteString(common.TitleStyle.Render("Start Guideline Execution") + "\n\n")
		body.WriteString(common.ErrorStyle.Render("Error: "+m.err.Error()) + "\n\n")
		body.WriteString(common.HelpStyle.Render("Press any key to go back."))
	case m.enteringPatient:
		body.WriteString(common.TitleStyle.Render("Start Guideline Execution") + "\n\n")
		body.WriteString("Selected guideline: " + m.selected.name + " (ID: " + m.selected.id + ")\n\n")
		body.WriteString("Patient ID:\n")
		body.WriteString(m.input.View() + "\n\n")

		if m.starting {
			body.WriteString(m.spinner.View() + " Starting guideline execution...\n\n")
		} else {
			body.WriteString(common.HelpStyle.Render("Press enter to start, esc to cancel.\n\n"))
		}
	default:
		body.WriteString(m.list.View())
	}

	return common.RenderShell(common.ShellOptions{
		Style: common.ScreenStyle,
		Body:  body.String(),
	})
}
