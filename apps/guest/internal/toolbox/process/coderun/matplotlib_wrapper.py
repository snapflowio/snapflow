# Copyright (c) 2026 Snapflow. All rights reserved.
#
# Snapflow is licensed under the GNU Affero General Public License v3.0.
# You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
#
# SPDX-License-Identifier: AGPL-3.0

import base64
import datetime
import functools
import hashlib
import io
import itertools
import json
import linecache
import math
import sys
import traceback
import types
import warnings
from importlib.abc import Loader, MetaPathFinder
from importlib.util import find_spec, spec_from_loader

# Global variables to hold imported libraries if needed
np = None
mpl = None
pil_img = None

plt_patched = False
processed_figures = set()
drawn_boxes = {}


def _plain(value):
    if value is None or isinstance(value, (bool, str)):
        return value
    if isinstance(value, dict):
        return {key: _plain(item) for key, item in value.items()}
    if isinstance(value, (list, tuple, set, np.ndarray)):
        return [_plain(item) for item in value]
    if value is np.ma.masked or value != value:  # pylint: disable=comparison-with-itself
        return None
    if isinstance(value, datetime.date):
        return value.isoformat()
    if isinstance(value, np.datetime64):
        return str(value.astype("datetime64[s]"))
    number = float(value)
    return number if math.isfinite(number) else None


def _is_date_axis(axis) -> bool:
    dates = mpl.dates
    return isinstance(axis.get_major_locator(), dates.DateLocator) or isinstance(
        axis.get_major_formatter(), (dates.DateFormatter, dates.AutoDateFormatter, dates.ConciseDateFormatter)
    )


def _axis_values(axis, values) -> list:
    if not _is_date_axis(axis):
        return list(values)
    return [mpl.dates.num2date(value) if np.isfinite(value) else None for value in np.ma.filled(values, np.nan)]


def _is_reference_line(ax, line) -> bool:
    return line.get_transform() != ax.transData


def _extract_line_chart_elements(ax):
    elements = []

    for line in ax.get_lines():
        if _is_reference_line(ax, line):
            continue
        label = line.get_label()
        points = list(zip(line.get_xdata(), line.get_ydata()))

        element = {"label": label, "points": points}
        elements.append(element)

    return elements


def _extract_scatter_chart_elements(ax):
    elements = []

    for collection in ax.collections:
        offsets = np.ma.asarray(collection.get_offsets(), dtype=float)
        points = list(zip(_axis_values(ax.xaxis, offsets[:, 0]), _axis_values(ax.yaxis, offsets[:, 1])))
        element = {"label": collection.get_label(), "points": points}
        elements.append(element)

    return elements


def _category_label(axis, center: float) -> str:
    named = isinstance(
        axis.get_major_formatter(), (mpl.category.StrCategoryFormatter, mpl.ticker.FixedFormatter, mpl.ticker.FuncFormatter)
    )
    ticks = axis.get_ticklocs()
    if named and len(ticks) > 0:
        return axis.get_ticklabels()[int(np.argmin(np.abs(np.asarray(ticks) - center)))].get_text()
    if _is_date_axis(axis):
        return mpl.dates.num2date(center).isoformat()
    return f"{center:g}"


def _extract_bar_chart_elements(ax):
    elements = []
    change_orientation = False

    for container in ax.containers:
        horizontal = container.orientation == "horizontal"
        change_orientation = change_orientation or horizontal
        for bar in container:
            if horizontal:
                label = _category_label(ax.yaxis, bar.get_y() + bar.get_height() / 2)
                value = bar.get_width()
            else:
                label = _category_label(ax.xaxis, bar.get_x() + bar.get_width() / 2)
                value = bar.get_height()
            elements.append({"label": label, "group": container.get_label(), "value": value})

    return elements, change_orientation


def _extract_pie_chart_elements(ax):
    elements = []

    wedges = [patch for patch in ax.patches if isinstance(patch, mpl.patches.Wedge)]
    if len(wedges) == 0:
        return elements

    texts = [text_obj.get_text() for text_obj in ax.texts]

    labels = []
    autopcts = []

    if len(texts) == 2 * len(wedges):
        labels = [texts[i] for i in range(0, 2 * len(wedges), 2)]
        autopcts = [texts[i] for i in range(1, 2 * len(wedges), 2)]
    else:
        labels = texts[: len(wedges)]

    for idx, wedge in enumerate(wedges):
        element = {
            "label": labels[idx],
            "angle": abs(wedge.theta2 - wedge.theta1),
            "radius": wedge.r,
            "autopct": autopcts[idx] if autopcts and len(autopcts) > idx else None,
        }
        elements.append(element)

    return elements


def _record_box_plots():
    draw = mpl.axes.Axes.bxp

    @functools.wraps(draw)
    def record(ax, bxpstats, *args, **kwargs):
        with warnings.catch_warnings():
            warnings.simplefilter("ignore", DeprecationWarning)
            artists = draw(ax, bxpstats, *args, **kwargs)
        drawn_boxes.setdefault(ax, []).append((bxpstats, artists))
        return artists

    mpl.axes.Axes.bxp = record


def _visible_boxes(ax) -> list:
    lines = set(ax.lines)
    return [(stats, artists) for stats, artists in drawn_boxes.get(ax, []) if lines.intersection(artists["whiskers"])]


def _box_label(ax, whisker) -> str:
    x_data = whisker.get_xdata()
    if x_data[0] == x_data[1]:
        return _category_label(ax.xaxis, x_data[0])
    return _category_label(ax.yaxis, whisker.get_ydata()[0])


def _extract_box_chart_elements(ax):
    return [
        {
            "label": _box_label(ax, whisker),
            "min": box["whislo"],
            "first_quartile": box["q1"],
            "median": box["med"],
            "third_quartile": box["q3"],
            "max": box["whishi"],
            "outliers": box.get("fliers", []),
        }
        for stats, artists in _visible_boxes(ax)
        for box, whisker in zip(stats, artists["whiskers"][::2])
    ]


def _save_figure_as_base64(fig, bbox_inches="tight", dpi=100):
    # First save with matplotlib
    png_buffer = io.BytesIO()
    fig.savefig(png_buffer, format="png", bbox_inches=bbox_inches, dpi=dpi)
    png_buffer.seek(0)

    # Open with PIL and apply maximum compression
    with pil_img.open(png_buffer) as img:
        optimized_buffer = io.BytesIO()
        img.save(optimized_buffer, format="png", optimize=True, quality=100, compress_level=9)
        optimized_buffer.seek(0)
        return base64.b64encode(optimized_buffer.getvalue()).decode("utf-8")


def _get_figure_hash(fig):
    png_buffer = io.BytesIO()
    fig.savefig(png_buffer, format="png", dpi=50)
    return hashlib.md5(png_buffer.getvalue()).hexdigest()


def _get_chart_type(ax):
    objects = list(
        filter(
            lambda obj: not isinstance(obj, mpl.text.Text) and not isinstance(obj, mpl.patches.Shadow),
            ax._children,  # pylint: disable=protected-access
        )
    )

    boxes = {
        artist for _, artists in _visible_boxes(ax) for artist in itertools.chain.from_iterable(artists.values())
    }
    if boxes and all(obj in boxes for obj in objects if not isinstance(obj, mpl.lines.Line2D)):
        return "box_and_whisker"

    # Check for Line plots
    if all(isinstance(line, mpl.lines.Line2D) for line in objects):
        return "line"

    objects = [
        obj for obj in objects if not (isinstance(obj, mpl.lines.Line2D) and _is_reference_line(ax, obj))
    ]

    # Check for Scatter plots
    if all(isinstance(path, mpl.collections.PathCollection) for path in objects):
        return "scatter"

    # Check for Bar plots
    if all(isinstance(rect, mpl.patches.Rectangle) for rect in objects):
        return "bar"

    # Check for Pie plots
    if all(isinstance(artist, mpl.patches.Wedge) for artist in objects):
        return "pie"

    return "unknown"


def _is_auto_empty_axis(ax):
    return ax.get_subplotspec() is not None and not ax.has_data()


def _is_colorbar_axis(ax):
    return any(
        # pylint: disable=protected-access
        isinstance(child, mpl.colorbar._ColorbarSpine)
        for child in ax.get_children()
    )


def _filter_out_unwanted_axes(axes):
    return [ax for ax in axes if not _is_auto_empty_axis(ax) and not _is_colorbar_axis(ax)]


def _extract_scale(axis, scale: str, ticks, labels) -> str:
    if _is_date_axis(axis):
        return "datetime"

    # If the scale is not linear, it can't be categorical
    if scale != "linear":
        return scale

    # If all the ticks are integers and are in order from 0 to n-1
    # and the labels aren't corresponding to the ticks, it's categorical
    for i, tick_and_label in enumerate(zip(ticks, labels)):
        tick, label = tick_and_label
        if isinstance(tick, (int, float)) and tick == i and str(i) != label:
            continue
        # Found a tick, which wouldn't be in a categorical scale
        return "linear"

    return "categorical"


def _extract_chart_data(ax):
    data = {}

    data["title"] = ax.get_title()

    data["x_label"] = ax.get_xlabel()
    data["y_label"] = ax.get_ylabel()

    x_tick_labels = [label.get_text() for label in ax.get_xticklabels()]
    data["x_ticks"] = _axis_values(ax.xaxis, ax.get_xticks())
    data["x_tick_labels"] = x_tick_labels
    data["x_scale"] = _extract_scale(ax.xaxis, ax.get_xscale(), ax.get_xticks(), x_tick_labels)

    y_tick_labels = [label.get_text() for label in ax.get_yticklabels()]
    data["y_ticks"] = _axis_values(ax.yaxis, ax.get_yticks())
    data["y_tick_labels"] = y_tick_labels
    data["y_scale"] = _extract_scale(ax.yaxis, ax.get_yscale(), ax.get_yticks(), y_tick_labels)

    chart_type = _get_chart_type(ax)
    elements = []
    change_orientation = False

    if chart_type == "line":
        elements = _extract_line_chart_elements(ax)
    elif chart_type == "scatter":
        elements = _extract_scatter_chart_elements(ax)
    elif chart_type == "bar":
        elements, change_orientation = _extract_bar_chart_elements(ax)
    elif chart_type == "box_and_whisker":
        elements = _extract_box_chart_elements(ax)
    elif chart_type == "pie":
        elements = _extract_pie_chart_elements(ax)

    if change_orientation:
        data["x_label"], data["y_label"] = data["y_label"], data["x_label"]

    data["type"] = chart_type
    data["elements"] = elements

    return data


def _describe_axes(ax):
    try:
        return _plain(_extract_chart_data(ax))
    except Exception:
        return {"type": "unknown", "title": ax.get_title(), "elements": []}


def extract_and_print_figure_metadata(fig):
    """Extract metadata from a matplotlib figure and print as JSON"""
    charts = [_describe_axes(ax) for ax in _filter_out_unwanted_axes(fig.axes)]

    if len(charts) > 1:
        metadata = {
            "title": fig.texts[0].get_text() if fig.texts else None,
            "type": "composite_chart",
            "elements": [],
            "charts": charts,
        }
    else:
        metadata = charts[0] if charts else {"type": "unknown", "elements": []}

    metadata["png"] = _save_figure_as_base64(fig)
    json_output = {"type": "chart", "value": metadata}

    print(f"dtn_artifact_k39fd2:{json.dumps(json_output, allow_nan=False)}")


def _capture_figure(fig):
    try:
        fig_hash = _get_figure_hash(fig)
        if fig_hash not in processed_figures:
            extract_and_print_figure_metadata(fig)
            processed_figures.add(fig_hash)
    except Exception as error:
        print(f"The chart could not be captured: {error}", file=sys.stderr)


class MatplotlibFinder(MetaPathFinder):
    """Custom finder to intercept matplotlib.pyplot imports"""

    def find_spec(self, fullname, path, target=None):  # pylint: disable=unused-argument
        global plt_patched, np, mpl, pil_img  # pylint: disable=global-statement
        if fullname == "matplotlib.pyplot" and not plt_patched:
            plt_patched = True

            # Import numpy and matplotlib once we are sure we need them
            # pylint: disable=import-outside-toplevel
            import matplotlib
            import numpy
            from PIL import Image

            # Store them in global variables for use throughout the module
            np = numpy
            mpl = matplotlib
            pil_img = Image

            original_spec = find_spec(fullname)
            if original_spec is None:
                return None
            return spec_from_loader(
                fullname,
                MatplotlibLoader(original_spec.loader),
                origin=original_spec.origin,
                is_package=original_spec.submodule_search_locations is not None,
            )
        return None


class MatplotlibLoader(Loader):
    """Custom loader to patch the matplotlib.pyplot module"""

    def __init__(self, original_loader):
        self.original_loader = original_loader

    def create_module(self, spec):
        return self.original_loader.create_module(spec)

    def exec_module(self, module):
        self.original_loader.exec_module(module)
        _record_box_plots()
        if hasattr(module, "show"):
            original_show = module.show

            def custom_show(*args, **kwargs):
                for fig_num in module.get_fignums():
                    _capture_figure(module.figure(fig_num))
                result = original_show(*args, **kwargs)
                module.close("all")
                return result

            module.show = custom_show


def setup_user_code_environment(code):
    """Set up the module to run user code in"""
    module = types.ModuleType("__main__")
    module.__file__ = "<target_code>"
    sys.modules["__main__"] = module
    code_lines = code.splitlines()
    linecache.cache["<target_code>"] = (len(code), None, code_lines, "<target_code>")
    return module


def run_user_code(code):
    """Run the user code with the matplotlib interceptor installed"""
    # Install matplotlib interceptor
    sys.meta_path.insert(0, MatplotlibFinder())

    # Set up clean environment for user code
    module = setup_user_code_environment(code)

    # Compile and run the code
    compiled = compile(code, "<target_code>", "exec")

    # Execute in the module's namespace
    exec(compiled, module.__dict__)  # pylint: disable=exec-used


if __name__ == "__main__":
    try:
        # Get the encoded user code
        user_code = base64.b64decode("{encoded_code}").decode()

        # Run the code
        run_user_code(user_code)
    except Exception:
        # Print only the relevant parts of the traceback
        exc_type, exc_value, exc_tb = sys.exc_info()

        # Filter traceback to only show user code frames
        filtered_tb = []
        tb = exc_tb
        while tb is not None:
            if tb.tb_frame.f_code.co_filename == "<target_code>":
                filtered_tb.append(tb)
            tb = tb.tb_next

        if filtered_tb:
            # Create a new traceback from the filtered frames
            exc_value.__traceback__ = filtered_tb[-1]
            traceback.print_exception(exc_type, exc_value, exc_value.__traceback__)
        else:
            # Fallback if no user code frames found - raise the original exception type
            # with the original message but create a fresh traceback
            raise exc_type(str(exc_value)) from None

        sys.exit(1)
