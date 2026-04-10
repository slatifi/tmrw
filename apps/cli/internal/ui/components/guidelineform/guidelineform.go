package guidelineform

import (
	"fmt"
	"strconv"
	"strings"

	"charm.land/bubbles/v2/key"
	"charm.land/bubbles/v2/list"
	"charm.land/bubbles/v2/spinner"
	tea "charm.land/bubbletea/v2"
	"github.com/slatifi/tmrw/apps/cli/internal/ui/components/common"
	"github.com/slatifi/tmrw/apps/cli/internal/ui/components/form"
)

type Guideline struct {
	ID   string
	Name string
}

func (g Guideline) Title() string       { return g.Name }
func (g Guideline) Description() string { return "ID: " + g.ID }
func (g Guideline) FilterValue() string { return g.Name }

type Config struct {
	Title              string
	ActionLoadingText  string
	LoadGuidelinesFunc func() ([]Guideline, error)
	SubmitFunc         func(SubmitMsg) error
	SuccessTextFunc    func(SubmitMsg) string
}

type SubmitMsg struct {
	GuidelineID   int
	GuidelineName string
	PatientID     string
}

type SuccessMsg struct{ Text string }
type guidelinesMsg struct{ Guidelines []Guideline }
type errorMsg struct{ Err error }
type resetMsg struct{}
type actionOkMsg struct{ Submit SubmitMsg }
type actionErrMsg struct{ Err error }

type Model struct {
	cfg     Config
	list    list.Model
	spinner spinner.Model
	form    form.Model

	loading  bool
	err      error
	entering bool
	selected Guideline

	viewportWidth  int
	viewportHeight int
}

func New(cfg Config) Model {
	m := Model{cfg: cfg, loading: true}

	m.list = list.New([]list.Item{}, list.NewDefaultDelegate(), 0, 0)
	m.list.Title = cfg.Title
	m.list.AdditionalShortHelpKeys = keys.ShortHelp

	sp := spinner.New()
	sp.Spinner = spinner.Dot
	sp.Style = common.FocusedFieldStyle
	m.spinner = sp

	m.form = m.newPatientForm(Guideline{})

	return m
}

func Reset() tea.Cmd {
	return func() tea.Msg { return resetMsg{} }
}

func (m Model) Init() tea.Cmd {
	return tea.Batch(m.spinner.Tick, m.loadGuidelines())
}

func (m Model) loadGuidelines() tea.Cmd {
	return func() tea.Msg {
		if m.cfg.LoadGuidelinesFunc == nil {
			return errorMsg{Err: fmt.Errorf("guideline loader is not configured")}
		}

		guidelines, err := m.cfg.LoadGuidelinesFunc()
		if err != nil {
			return errorMsg{Err: err}
		}

		return guidelinesMsg{Guidelines: guidelines}
	}
}

func (m Model) newPatientForm(selected Guideline) form.Model {
	description := "Please enter the patient details:"
	if selected.ID != "" || selected.Name != "" {
		description = fmt.Sprintf("Selected guideline: %s (ID: %s)", selected.Name, selected.ID)
	}

	return form.New(form.Config{
		Title:           m.cfg.Title,
		Description:     description,
		CanNavigateBack: false,
		LoadingText:     m.cfg.ActionLoadingText,
		Fields: []form.Field{
			{Key: "patient_id", Label: "Patient ID", Placeholder: "Patient ID"},
		},
	})
}

func (m Model) Update(msg tea.Msg) (tea.Model, tea.Cmd) {
	switch msg := msg.(type) {
	case tea.WindowSizeMsg:
		m.viewportWidth = msg.Width
		m.viewportHeight = msg.Height
		width, height := common.ShellBodySize(msg.Width, msg.Height, common.ScreenStyle, "")
		m.list.SetSize(width, height)

		next, cmd := m.form.Update(msg)
		m.form = next.(form.Model)
		return m, cmd

	case errorMsg:
		m.err = msg.Err
		m.loading = false
		return m, nil

	case guidelinesMsg:
		items := make([]list.Item, len(msg.Guidelines))
		for i, g := range msg.Guidelines {
			items[i] = g
		}
		m.loading = false
		m.err = nil
		return m, m.list.SetItems(items)

	case form.SubmitMsg:
		if !m.entering {
			break
		}

		patientID := strings.TrimSpace(msg.Values["patient_id"])
		if patientID == "" {
			return m, tea.Batch(form.SetLoading(false), form.SetError("Patient ID is required"))
		}

		guidelineID, err := strconv.Atoi(m.selected.ID)
		if err != nil {
			return m, tea.Batch(form.SetLoading(false), form.SetError("Selected guideline ID must be a number"))
		}

		submit := SubmitMsg{
			GuidelineID:   guidelineID,
			GuidelineName: m.selected.Name,
			PatientID:     patientID,
		}

		if m.cfg.SubmitFunc == nil {
			return m, tea.Batch(form.SetLoading(false), form.SetError("submit handler is not configured"))
		}

		return m, tea.Batch(
			form.ClearError(),
			form.SetLoading(true),
			func() tea.Msg {
				if err := m.cfg.SubmitFunc(submit); err != nil {
					return actionErrMsg{Err: err}
				}
				return actionOkMsg{Submit: submit}
			},
		)

	case actionErrMsg:
		return m, tea.Batch(form.SetLoading(false), form.SetError(msg.Err.Error()))

	case actionOkMsg:
		text := "Operation completed successfully"
		if m.cfg.SuccessTextFunc != nil {
			text = m.cfg.SuccessTextFunc(msg.Submit)
		}
		return m, tea.Batch(form.SetLoading(false), Reset(), func() tea.Msg { return SuccessMsg{Text: text} })

	case resetMsg:
		m.entering = false
		m.selected = Guideline{}
		m.err = nil
		m.form = m.newPatientForm(Guideline{})

		next, cmd := m.form.Update(tea.WindowSizeMsg{Width: m.viewportWidth, Height: m.viewportHeight})
		m.form = next.(form.Model)
		return m, cmd

	case tea.KeyPressMsg:
		if m.loading {
			break
		}

		if m.err != nil {
			m.err = nil
			return m, nil
		}

		if m.entering {
			if key.Matches(msg, keys.Back) {
				return m, Reset()
			}
		} else {
			switch {
			case key.Matches(msg, keys.Back):
				return m, func() tea.Msg { return common.NavigateBackMsg{} }

			case key.Matches(msg, keys.Enter):
				selected, ok := m.list.SelectedItem().(Guideline)
				if !ok {
					return m, nil
				}

				m.entering = true
				m.selected = selected
				m.form = m.newPatientForm(selected)

				cmds := []tea.Cmd{m.form.Init()}
				next, cmd := m.form.Update(tea.WindowSizeMsg{Width: m.viewportWidth, Height: m.viewportHeight})
				m.form = next.(form.Model)
				cmds = append(cmds, cmd)

				return m, tea.Batch(cmds...)
			}
		}
	}

	if m.loading {
		var cmd tea.Cmd
		m.spinner, cmd = m.spinner.Update(msg)
		return m, cmd
	}

	if m.entering {
		next, cmd := m.form.Update(msg)
		m.form = next.(form.Model)
		return m, cmd
	}

	var cmd tea.Cmd
	m.list, cmd = m.list.Update(msg)
	return m, cmd
}

func (m Model) View() tea.View {
	if m.entering {
		return m.form.View()
	}

	var body strings.Builder

	switch {
	case m.loading:
		body.WriteString(common.TitleStyle.Render(m.cfg.Title) + "\n\n")
		body.WriteString(m.spinner.View() + " Loading guidelines...")

	case m.err != nil:
		body.WriteString(common.TitleStyle.Render(m.cfg.Title) + "\n\n")
		body.WriteString(common.ErrorStyle.Render("Error: "+m.err.Error()) + "\n\n")
		body.WriteString(common.HelpStyle.Render("Press any key to continue."))

	default:
		body.WriteString(m.list.View())
	}

	return common.RenderShell(common.ShellOptions{
		Style: common.ScreenStyle,
		Body:  body.String(),
	})
}
