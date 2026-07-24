import * as BugList from "buglist";
import * as REO from "buglists/reo";
import * as Global from "global";
import { _, __, cloneTemplate } from "util";

const FILTER_DEFS = [
    {
        id: "reo-filter-missing-severity",
        key: "missingSeverity",
        label: "Missing severity",
    },
    { id: "reo-filter-unassigned", key: "unassigned", label: "Unassigned" },
    {
        id: "reo-filter-severity-high",
        key: "severityHigh",
        label: "Severity S2 or higher",
    },
];

const g = {
    // last-applied filter state, used to detect unapplied ("dirty") changes
    appliedState: Object.fromEntries(FILTER_DEFS.map((d) => [d.key, false])),
};

function checkedState() {
    return Object.fromEntries(FILTER_DEFS.map((d) => [d.key, _(`#${d.id}`).checked]));
}

function updateButtonStates() {
    const checked = checkedState();
    const dirty = FILTER_DEFS.some((d) => checked[d.key] !== g.appliedState[d.key]);
    const anyChecked = Object.values(checked).some(Boolean);
    const anyApplied = Object.values(g.appliedState).some(Boolean);
    // Apply is only meaningful when the checkboxes differ from what's applied.
    _("#reo-filter-apply").disabled = !dirty;
    // Clear is only meaningful when there's something to clear.
    _("#reo-filter-clear").disabled = !anyChecked && !anyApplied;
}

function updateActiveIndicator() {
    const active = FILTER_DEFS.filter((d) => g.appliedState[d.key]);

    // persistent summary line above the lists
    const $active = _("#reo-filters-active");
    if (active.length > 0) {
        _("#reo-filters-active-summary").textContent = active
            .map((d) => d.label)
            .join(" OR ");
        $active.classList.remove("hidden");
    } else {
        $active.classList.add("hidden");
    }

    // count badge on the tab, matching the "(N)" convention used elsewhere
    _("[data-tab=reo]").textContent =
        active.length > 0 ? `Regressions (${active.length})` : "Regressions";
}

function applyFilters() {
    g.appliedState = checkedState();
    REO.setFilters(g.appliedState);
    for (const $buglist of __("#reo-content .buglist-container")) {
        BugList.updateQuery($buglist.id);
    }
    updateActiveIndicator();
    updateButtonStates();
}

export function initUI() {
    const $content = _("#reo-content");

    // master filter bar (added before the version groups)
    $content.append(cloneTemplate(_("#reo-filters-template")).firstElementChild);
    for (const def of FILTER_DEFS) {
        _(`#${def.id}`).addEventListener("change", updateButtonStates);
    }
    _("#reo-filter-apply").addEventListener("click", applyFilters);
    _("#reo-filter-clear").addEventListener("click", () => {
        for (const def of FILTER_DEFS) {
            _(`#${def.id}`).checked = false;
        }
        applyFilters();
    });
    updateButtonStates();

    const releases = Global.releaseData();
    const versions = [
        {
            name: "nightly",
            title: "Nightly",
            release: releases.release.version,
            beta: releases.beta.version,
            nightly: releases.nightly.version,
        },
        {
            name: "beta",
            title: "Beta",
            release: releases.release.version - 1,
            beta: releases.beta.version - 1,
            nightly: releases.nightly.version - 1,
        },
        {
            name: "release",
            title: "Release",
            release: releases.release.version - 2,
            beta: releases.beta.version - 2,
            nightly: releases.nightly.version - 2,
        },
    ];

    for (const ver of versions) {
        const $group = BugList.newGroup($content);
        REO.init($group, ver);
    }
}
