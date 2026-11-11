import argparse
import csv
import json
from collections import defaultdict
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import matplotlib.pyplot as plt
from matplotlib.ticker import FuncFormatter
import numpy as np

def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="create benchmark visualisations"
    )
    parser.add_argument(
        "--current-csv",
        default="benchmark-results/benchmark-summary.csv",
        help="benchmark summary CSV path",
    )
    parser.add_argument(
        "--out-dir",
        default="benchmark-results/plots",
        help="output dir for plots",
    )
    parser.add_argument(
        "--error-bars",
        choices=["none", "minmax", "percentile"],
        default="none",
        help="error bar type",
    )
    return parser.parse_args()


@dataclass(frozen=True)
class BenchmarkRow:
    suite: str
    scenario: str
    sweep_param: str
    sweep_value: float
    params: dict[str, Any]
    metrics: dict[str, Any]
    avg_ms: float
    min_ms: float
    max_ms: float
    p50_ms: float
    p95_ms: float


@dataclass(frozen=True)
class AggregatedRow:
    suite: str
    sweep_param: str
    sweep_value: float
    params: dict[str, Any]
    metrics: dict[str, Any]
    avg_ms: float
    min_ms: float
    max_ms: float
    p50_ms: float
    p95_ms: float
    runs: int


@dataclass(frozen=True)
class TrendFit:
    model: str
    r2: float


def resolve_api_path(raw_path: str) -> Path:
    path = Path(raw_path)
    if path.is_absolute():
        return path
    return Path(__file__).resolve().parent.parent / path


def extract_json_object(raw: str) -> dict[str, Any]:
    text = (raw or "").strip()
    start = text.find("{")
    if start < 0:
        return {}

    depth = 0
    in_string = False
    escaped = False
    for index, char in enumerate(text[start:], start=start):
        if in_string:
            if escaped:
                escaped = False
            elif char == "\\":
                escaped = True
            elif char == '"':
                in_string = False
            continue

        if char == '"':
            in_string = True
        elif char == "{":
            depth += 1
        elif char == "}":
            depth -= 1
            if depth == 0:
                return json.loads(text[start : index + 1])

    return {}


def parse_float(value: str, default: float = 0.0) -> float:
    try:
        return float(value)
    except (TypeError, ValueError):
        return default


def stable_json(value: dict[str, Any]) -> str:
    return json.dumps(value, sort_keys=True, separators=(",", ":"))


def average(values: list[float]) -> float:
    if not values:
        return 0.0
    return sum(values) / len(values)


def ms_to_seconds(value: float) -> float:
    return value / 1000.0


def format_seconds(value: float, _pos: str) -> str:
    return f"{value:g}"


def metric_value(row: AggregatedRow, key: str, default: float = 0.0) -> float:
    value = row.metrics.get(key)
    if isinstance(value, (int, float)):
        return float(value)
    return default


def read_rows(csv_path: Path) -> list[BenchmarkRow]:
    rows: list[BenchmarkRow] = []
    with csv_path.open("r", encoding="utf-8", newline="") as handle:
        reader = csv.DictReader(handle)
        for raw_row in reader:
            rows.append(
                BenchmarkRow(
                    suite=(raw_row.get("suite") or "").strip(),
                    scenario=(raw_row.get("scenario") or "").strip(),
                    sweep_param=(raw_row.get("sweepParam") or "").strip(),
                    sweep_value=parse_float(raw_row.get("sweepValue", "0")),
                    params=extract_json_object(raw_row.get("paramsJson", "")),
                    metrics=extract_json_object(raw_row.get("metricsJson", "")),
                    avg_ms=parse_float(raw_row.get("avgMs", "0")),
                    min_ms=parse_float(raw_row.get("minMs", "0")),
                    max_ms=parse_float(raw_row.get("maxMs", "0")),
                    p50_ms=parse_float(raw_row.get("p50Ms", "0")),
                    p95_ms=parse_float(raw_row.get("p95Ms", "0")),
                )
            )
    return rows


def aggregate_rows(rows: list[BenchmarkRow]) -> list[AggregatedRow]:
    grouped: dict[tuple[str, str, str], list[BenchmarkRow]] = defaultdict(list)
    for row in rows:
        grouped[(row.suite, row.sweep_param, stable_json(row.params))].append(row)

    aggregated: list[AggregatedRow] = []
    for group_rows in grouped.values():
        reference = group_rows[0]
        metric_keys = sorted({key for row in group_rows for key in row.metrics})
        metrics: dict[str, Any] = {}
        for key in metric_keys:
            values = [row.metrics.get(key) for row in group_rows if row.metrics.get(key) is not None]
            if not values:
                continue
            if all(isinstance(value, (int, float)) for value in values):
                metrics[key] = average([float(value) for value in values if value is not None])
            else:
                metrics[key] = values[-1]

        aggregated.append(
            AggregatedRow(
                suite=reference.suite,
                sweep_param=reference.sweep_param,
                sweep_value=reference.sweep_value,
                params=reference.params,
                metrics=metrics,
                avg_ms=average([row.avg_ms for row in group_rows]),
                min_ms=average([row.min_ms for row in group_rows]),
                max_ms=average([row.max_ms for row in group_rows]),
                p50_ms=average([row.p50_ms for row in group_rows]),
                p95_ms=average([row.p95_ms for row in group_rows]),
                runs=len(group_rows),
            )
        )

    return sorted(aggregated, key=lambda row: (row.suite, row.sweep_param, row.sweep_value))


def filter_rows(
    rows: list[AggregatedRow],
    suite: str,
    sweep_param: str,
    require: dict[str, Any] | None = None,
) -> list[AggregatedRow]:
    filtered = [row for row in rows if row.suite == suite and row.sweep_param == sweep_param]
    if require:
        filtered = [
            row
            for row in filtered
            if all(row.params.get(key) == value or row.metrics.get(key) == value for key, value in require.items())
        ]
    return sorted(filtered, key=lambda row: row.sweep_value)


def runtime_error_bounds(row: AggregatedRow, mode: str) -> tuple[float, float]:
    avg = ms_to_seconds(row.avg_ms)
    if mode == "minmax":
        return max(avg - ms_to_seconds(row.min_ms), 0.0), max(ms_to_seconds(row.max_ms) - avg, 0.0)
    if mode == "percentile":
        return max(avg - ms_to_seconds(row.p50_ms), 0.0), max(ms_to_seconds(row.p95_ms) - avg, 0.0)
    return 0.0, 0.0


def plot_series(ax, rows: list[AggregatedRow], label: str,  y_getter, color: str, linestyle: str = "-") -> None:
    if not rows:
        return
    ax.plot(
        [row.sweep_value for row in rows],
        [y_getter(row) for row in rows],
        marker="o",
        linewidth=2,
        markersize=5,
        label=label,
        color=color,
        linestyle=linestyle,
    )


def plot_runtime_series(
    ax,
    rows: list[AggregatedRow],
    label: str,
    error_bars: str,
    color: str,
    linestyle: str = "-",
) -> None:
    if not rows:
        return

    x_values = [row.sweep_value for row in rows]
    y_values = [ms_to_seconds(row.avg_ms) for row in rows]
    if error_bars == "none":
        ax.plot(
            x_values,
            y_values,
            marker="o",
            linewidth=2,
            markersize=5,
            label=label,
            color=color,
            linestyle=linestyle,
        )
        return

    lower_errors: list[float] = []
    upper_errors: list[float] = []
    for row in rows:
        lower, upper = runtime_error_bounds(row, error_bars)
        lower_errors.append(lower)
        upper_errors.append(upper)

    ax.errorbar(
        x_values,
        y_values,
        yerr=[lower_errors, upper_errors],
        marker="o",
        linewidth=2,
        markersize=5,
        capsize=4,
        label=label,
        color=color,
        linestyle=linestyle,
    )


def configure_runtime_axis(ax, func_formatter, label: str) -> None:
    ax.set_ylabel(label)
    ax.set_ylim(bottom=0)
    ax.yaxis.set_major_formatter(func_formatter(format_seconds))


def configure_metric_axis(ax, label: str) -> None:
    ax.set_ylabel(label)
    ax.set_ylim(bottom=0)


def interaction_recommendation_rows(rows: list[AggregatedRow]) -> list[AggregatedRow]:
    return filter_rows(
        rows,
        suite="interaction",
        sweep_param="recommendationCount",
        require={"targetInteractions": 10, "workload": "repetition"},
    )


def interaction_target_rows(rows: list[AggregatedRow]) -> list[AggregatedRow]:
    return filter_rows(
        rows,
        suite="interaction",
        sweep_param="targetInteractions",
        require={"workload": "repetition", "snomedMode": "equivalent"},
    )


def interaction_subsumption_rows(rows: list[AggregatedRow]) -> list[AggregatedRow]:
    return filter_rows(
        rows,
        suite="interaction",
        sweep_param="targetInteractions",
        require={"workload": "subsumption", "snomedMode": "sqlite-nocache"},
    )


def interaction_filler_rows(rows: list[AggregatedRow]) -> list[AggregatedRow]:
    return filter_rows(
        rows,
        suite="interaction",
        sweep_param="fillerNodesPerTransition",
        require={"recommendationCount": 10, "targetInteractions": 20, "workload": "repetition"},
    )


def workflow_count_rows(rows: list[AggregatedRow]) -> list[AggregatedRow]:
    return filter_rows(
        rows,
        suite="workflow",
        sweep_param="workflowCount",
        require={
            "decisionDepth": 2,
            "branchFactor": 2,
            "segmentLength": 5,
            "conditionsPerEdge": 2,
            "compatibilityMode": "compatible",
        },
    )


def workflow_depth_rows(rows: list[AggregatedRow]) -> list[AggregatedRow]:
    return filter_rows(
        rows,
        suite="workflow",
        sweep_param="decisionDepth",
        require={
            "workflowCount": 2,
            "branchFactor": 3,
            "segmentLength": 5,
            "conditionsPerEdge": 2,
            "compatibilityMode": "compatible",
        },
    )


def workflow_branch_rows(rows: list[AggregatedRow]) -> list[AggregatedRow]:
    return filter_rows(
        rows,
        suite="workflow",
        sweep_param="branchFactor",
        require={
            "workflowCount": 2,
            "decisionDepth": 2,
            "segmentLength": 5,
            "conditionsPerEdge": 2,
            "compatibilityMode": "compatible",
        },
    )


def path_length_rows(rows: list[AggregatedRow]) -> list[AggregatedRow]:
    return filter_rows(
        rows,
        suite="path",
        sweep_param="pathLength",
        require={"conditionsPerEdge": 2, "compatible": True},
    )


def path_conditions_rows(rows: list[AggregatedRow]) -> list[AggregatedRow]:
    return filter_rows(
        rows,
        suite="path",
        sweep_param="conditionsPerEdge",
        require={"pathLength": 8, "compatible": False},
    )


def save_interaction_overview(rows: list[AggregatedRow], out_dir: Path, error_bars: str) -> None:
    figure, axes = plt.subplots(3, 1, figsize=(11, 14), constrained_layout=True)

    ax = axes[0]
    plot_runtime_series(
        ax,
        interaction_recommendation_rows(rows),
        "Recommendation count",
        error_bars=error_bars,
        color="#1f77b4",
    )
    ax.set_title("Interaction scaling by recommendation count")
    ax.set_xlabel("Recommendations")
    configure_runtime_axis(ax, FuncFormatter, "Average runtime (s)")

    ax = axes[1]
    plot_runtime_series(
        ax,
        interaction_target_rows(rows),
        "Equivalent workload",
        error_bars=error_bars,
        color="#1f77b4",
    )
    plot_runtime_series(
        ax,
        interaction_subsumption_rows(rows),
        "Subsumption workload",
        error_bars=error_bars,
        color="#2ca02c",
    )
    ax.set_title("Interaction scaling by target interactions")
    ax.set_xlabel("Target interactions")
    configure_runtime_axis(ax, FuncFormatter, "Average runtime (s)")
    ax.legend()

    filler_rows = interaction_filler_rows(rows)
    ax = axes[2]
    plot_runtime_series(
        ax,
        filler_rows,
        "Average runtime",
        error_bars=error_bars,
        color="#1f77b4",
    )
    ax.set_title("Workflow-size overhead inside interaction benchmarks")
    ax.set_xlabel("Filler nodes per transition")
    configure_runtime_axis(ax, FuncFormatter, "Average runtime (s)")

    secondary = ax.twinx()
    plot_series(
        secondary,
        filler_rows,
        "Workflow nodes",
        y_getter=lambda row: metric_value(row, "workflowNodeCount"),
        color="#d62728",
    )
    configure_metric_axis(secondary, "Workflow nodes")

    handles, labels = ax.get_legend_handles_labels()
    handles2, labels2 = secondary.get_legend_handles_labels()
    ax.legend(handles + handles2, labels + labels2, loc="upper left")

    figure.suptitle("Interaction Benchmarks", fontsize=16)
    figure.savefig(out_dir / "interaction-overview.png", dpi=600)
    plt.close(figure)


def save_workflow_overview(rows: list[AggregatedRow], out_dir: Path, error_bars: str) -> None:
    figure, axes = plt.subplots(3, 1, figsize=(11, 14), constrained_layout=True)

    workflow_rows = workflow_count_rows(rows)
    ax = axes[0]
    plot_runtime_series(
        ax,
        workflow_rows,
        "Average runtime",
        error_bars=error_bars,
        color="#1f77b4",
    )
    ax.set_title("Workflow scaling by workflow count")
    ax.set_xlabel("Workflows")
    configure_runtime_axis(ax, FuncFormatter, "Average runtime (s)")
    secondary = ax.twinx()
    plot_series(
        secondary,
        workflow_rows,
        "Co-occurring pairs",
        y_getter=lambda row: metric_value(row, "canCoOccurPairs"),
        color="#d62728",
    )
    configure_metric_axis(secondary, "Co-occurring pairs")
    handles, labels = ax.get_legend_handles_labels()
    handles2, labels2 = secondary.get_legend_handles_labels()
    ax.legend(handles + handles2, labels + labels2, loc="upper left")

    depth_rows = workflow_depth_rows(rows)
    ax = axes[1]
    plot_runtime_series(
        ax,
        depth_rows,
        "Average runtime",
        error_bars=error_bars,
        color="#1f77b4",
    )
    ax.set_title("Workflow scaling by decision depth")
    ax.set_xlabel("Decision depth")
    configure_runtime_axis(ax, FuncFormatter, "Average runtime (s)")
    secondary = ax.twinx()
    plot_series(
        secondary,
        depth_rows,
        "Theoretical paths",
        y_getter=lambda row: metric_value(row, "theoreticalPathCount"),
        color="#9467bd",
    )
    configure_metric_axis(secondary, "Theoretical paths")
    handles, labels = ax.get_legend_handles_labels()
    handles2, labels2 = secondary.get_legend_handles_labels()
    ax.legend(handles + handles2, labels + labels2, loc="upper left")

    branch_rows = workflow_branch_rows(rows)
    ax = axes[2]
    plot_runtime_series(
        ax,
        branch_rows,
        "Average runtime",
        error_bars=error_bars,
        color="#1f77b4",
    )
    ax.set_title("Workflow scaling by branch factor")
    ax.set_xlabel("Branch factor")
    configure_runtime_axis(ax, FuncFormatter, "Average runtime (s)")
    secondary = ax.twinx()
    plot_series(
        secondary,
        branch_rows,
        "Co-occurring pairs",
        y_getter=lambda row: metric_value(row, "canCoOccurPairs"),
        color="#2ca02c",
    )
    configure_metric_axis(secondary, "Co-occurring pairs")
    handles, labels = ax.get_legend_handles_labels()
    handles2, labels2 = secondary.get_legend_handles_labels()
    ax.legend(handles + handles2, labels + labels2, loc="upper left")

    figure.suptitle("Workflow Benchmarks", fontsize=16)
    figure.savefig(out_dir / "workflow-overview.png", dpi=600)
    plt.close(figure)


def save_path_overview(rows: list[AggregatedRow], out_dir: Path, error_bars: str) -> None:
    figure, axes = plt.subplots(2, 1, figsize=(11, 10), constrained_layout=True)

    length_rows = path_length_rows(rows)
    ax = axes[0]
    plot_runtime_series(
        ax,
        length_rows,
        "Total runtime",
        error_bars=error_bars,
        color="#1f77b4",
    )
    plot_series(
        ax,
        length_rows,
        "Compatibility check only",
        y_getter=lambda row: ms_to_seconds(metric_value(row, "compatibilityMs")),
        color="#ff7f0e",
    )
    ax.set_title("Path scaling by path length")
    ax.set_xlabel("Path length")
    configure_runtime_axis(ax, FuncFormatter, "Runtime (s)")
    ax.legend()

    conditions_rows = path_conditions_rows(rows)
    ax = axes[1]
    plot_runtime_series(
        ax,
        conditions_rows,
        "Total runtime",
        error_bars=error_bars,
        color="#1f77b4",
    )
    plot_series(
        ax,
        conditions_rows,
        "Compatibility check only",
        y_getter=lambda row: ms_to_seconds(metric_value(row, "compatibilityMs")),
        color="#ff7f0e",
    )
    ax.set_title("Path scaling by conditions per edge")
    ax.set_xlabel("Conditions per edge")
    configure_runtime_axis(ax, FuncFormatter, "Runtime (s)")
    ax.legend()

    figure.suptitle("Path Benchmarks", fontsize=16)
    figure.savefig(out_dir / "path-overview.png", dpi=600)
    plt.close(figure)


def r2_score(ys: list[float], predictions: list[float]) -> float:
    ys_array = np.asarray(ys, dtype=float)
    predictions_array = np.asarray(predictions, dtype=float)
    mean_y = float(np.mean(ys_array))
    total_variance = float(np.sum((ys_array - mean_y) ** 2))
    residual_variance = float(np.sum((ys_array - predictions_array) ** 2))
    return 1.0 - (residual_variance / total_variance)


def fit_linear(xs: list[float], ys: list[float]) -> TrendFit | None:
    xs_array = np.asarray(xs, dtype=float)
    ys_array = np.asarray(ys, dtype=float)
    if np.allclose(xs_array, xs_array[0]):
        intercept = float(np.mean(ys_array))
        predictions = np.full(xs_array.shape, intercept, dtype=float)
        return TrendFit("linear", r2_score(ys, predictions.tolist()))

    slope, intercept = np.polyfit(xs_array, ys_array, 1)
    predictions = np.polyval([slope, intercept], xs_array)
    return TrendFit("linear", r2_score(ys, predictions.tolist()))


def fit_quadratic(xs: list[float], ys: list[float]) -> TrendFit | None:
    xs_array = np.asarray(xs, dtype=float)
    ys_array = np.asarray(ys, dtype=float)
    try:
        coefficients = np.polyfit(xs_array, ys_array, 2)
    except np.linalg.LinAlgError:
        return None

    predictions = np.polyval(coefficients, xs_array)
    return TrendFit("polynomial (quadratic)", r2_score(ys, predictions.tolist()))


def fit_exponential(xs: list[float], ys: list[float]) -> TrendFit | None:
    xs_array = np.asarray(xs, dtype=float)
    ys_array = np.asarray(ys, dtype=float)
    log_ys = np.log(ys_array)
    slope, intercept = np.polyfit(xs_array, log_ys, 1)
    predictions = np.exp(intercept + slope * xs_array)
    return TrendFit("exponential", r2_score(ys, predictions))


def classify_growth(rows: list[AggregatedRow]) -> tuple[TrendFit | None, list[TrendFit]]:
    xs = [row.sweep_value for row in rows]
    ys = [ms_to_seconds(row.avg_ms) for row in rows]

    fits = [fit for fit in [fit_linear(xs, ys), fit_quadratic(xs, ys), fit_exponential(xs, ys)] if fit]
    if not fits:
        return None, []
    best = max(fits, key=lambda fit: fit.r2)
    return best, sorted(fits, key=lambda fit: fit.r2, reverse=True)


def trend_summary_lines(rows: list[AggregatedRow]) -> list[str]:
    series = [
        ("Interaction recommendation count", interaction_recommendation_rows(rows)),
        ("Interaction target interactions (equivalent)", interaction_target_rows(rows)),
        ("Interaction target interactions (subsumption)", interaction_subsumption_rows(rows)),
        ("Interaction filler nodes", interaction_filler_rows(rows)),
        ("Workflow count", workflow_count_rows(rows)),
        ("Workflow decision depth", workflow_depth_rows(rows)),
        ("Workflow branch factor", workflow_branch_rows(rows)),
        ("Path length", path_length_rows(rows)),
        ("Path conditions per edge", path_conditions_rows(rows)),
    ]

    lines = ["Trend approximations", "These are simple least-squares fits over the plotted average-runtime series."]
    for label, series_rows in series:
        if len(series_rows) < 3:
            lines.append(f"- {label}: insufficient data")
            continue

        best, fits = classify_growth(series_rows)
        if best is None:
            lines.append(f"- {label}: insufficient data")
            continue

        fit_summary = ", ".join(f"{fit.model} R^2={fit.r2:.4f}" for fit in fits)
        lines.append(f"- {label}: best match is {best.model} ({fit_summary})")

    return lines

def write_run_summary(rows: list[AggregatedRow], out_dir: Path) -> None:
    lines = [
        "Benchmark plot inputs",
        f"Aggregated scenarios: {len(rows)}",
        "",
        *trend_summary_lines(rows),
    ]
    (out_dir / "plot-summary.txt").write_text("\n".join(lines) + "\n", encoding="utf-8")


def main() -> None:
    args = parse_args()
    current_csv = resolve_api_path(args.current_csv)
    out_dir = resolve_api_path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    rows = read_rows(current_csv)
    aggregated = aggregate_rows(rows)

    write_run_summary(aggregated, out_dir)
    save_interaction_overview(aggregated, out_dir, args.error_bars)
    save_workflow_overview(aggregated, out_dir, args.error_bars)
    save_path_overview(aggregated, out_dir, args.error_bars)


if __name__ == "__main__":
    main()
