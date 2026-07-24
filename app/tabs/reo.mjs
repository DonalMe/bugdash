import * as BugList from "buglist";
import * as REO from "buglists/reo";
import * as Global from "global";
import * as Tooltips from "tooltips";
import { _, __, cloneTemplate } from "util";

/* global tippy */

const g = {
    // teams applied to the lists (mirrors REO's state); drives the button badge
    appliedTeams: new Set(),
    // the popover DOM node (persists whether tippy has it attached or not)
    $popover: undefined,
};

// unique team names from the loaded Bugzilla components, sorted alphabetically
// with the "(none)" bucket last
function allTeams() {
    const teams = new Set();
    for (const c of Global.allComponents()) {
        teams.add(c.team || "(none)");
    }
    return [...teams].sort((a, b) => {
        if (a === "(none)") return 1;
        if (b === "(none)") return -1;
        return a.localeCompare(b);
    });
}

function checkedTeams() {
    return new Set([...__(g.$popover, "input:checked")].map(($cb) => $cb.value));
}

function sameSet(a, b) {
    return a.size === b.size && [...a].every((x) => b.has(x));
}

function updateButtonStates() {
    const checked = checkedTeams();
    _(g.$popover, "#reo-teams-apply").disabled = sameSet(checked, g.appliedTeams);
    _(g.$popover, "#reo-teams-clear").disabled =
        checked.size === 0 && g.appliedTeams.size === 0;
}

function updateButton() {
    const $label = _("#reo-teams-label");
    $label.textContent =
        g.appliedTeams.size > 0 ? `Teams (${g.appliedTeams.size})` : "Teams";
    // hover shows which teams are applied (or the filter's purpose when none).
    // Attached to the label span, not the button, so it doesn't clobber the
    // button's click-popover tippy instance.
    Tooltips.set(
        $label,
        g.appliedTeams.size > 0
            ? [...g.appliedTeams].sort().join("\n")
            : "Filter all lists by team",
    );
}

function applyTeams() {
    g.appliedTeams = checkedTeams();
    REO.setTeams(g.appliedTeams);
    for (const $buglist of __("#reo-content .buglist-container")) {
        BugList.updateQuery($buglist.id);
    }
    saveTeamsToURL();
    updateButton();
    updateButtonStates();
}

function saveTeamsToURL() {
    const url = new URL(window.location.href);
    url.searchParams.delete("reoteam");
    for (const team of g.appliedTeams) {
        url.searchParams.append("reoteam", team);
    }
    if (url.href.length < 2048) {
        window.history.replaceState(undefined, undefined, url.href);
    }
}

// restore the applied teams from the URL, ignoring any that no longer exist
function loadTeamsFromURL() {
    const known = new Set(allTeams());
    const teams = new URLSearchParams(window.location.search)
        .getAll("reoteam")
        .filter((team) => known.has(team));
    g.appliedTeams = new Set(teams);
    for (const $cb of __(g.$popover, "input")) {
        $cb.checked = g.appliedTeams.has($cb.value);
    }
    REO.setTeams(g.appliedTeams);
    updateButton();
    updateButtonStates();
}

function buildPopover() {
    g.$popover = cloneTemplate(_("#reo-teams-popover-template")).firstElementChild;

    // one row per team
    const $list = _(g.$popover, "#reo-teams-list");
    for (const team of allTeams()) {
        const $row = cloneTemplate(_("#reo-teams-row-template")).firstElementChild;
        _($row, "input").value = team;
        _($row, ".reo-teams-name").textContent = team;
        $list.append($row);
    }

    _(g.$popover, "#reo-teams-list").addEventListener("change", updateButtonStates);
    _(g.$popover, "#reo-teams-search").addEventListener("input", (event) => {
        const query = event.target.value.trim().toLowerCase();
        for (const $row of __(g.$popover, ".reo-teams-row")) {
            const name = _($row, ".reo-teams-name").textContent.toLowerCase();
            $row.classList.toggle("hidden", query !== "" && !name.includes(query));
        }
    });
    _(g.$popover, "#reo-teams-apply").addEventListener("click", () => {
        applyTeams();
        g.tip.hide();
    });
    _(g.$popover, "#reo-teams-clear").addEventListener("click", () => {
        for (const $cb of __(g.$popover, "input:checked")) {
            $cb.checked = false;
        }
        applyTeams();
        g.tip.hide();
    });
}

export function initUI() {
    const $content = _("#reo-content");

    // team filter (added before the version groups)
    $content.append(cloneTemplate(_("#reo-teams-template")).firstElementChild);
    buildPopover();
    g.tip = tippy(_("#reo-teams-button"), {
        trigger: "click",
        interactive: true,
        arrow: false,
        placement: "bottom-start",
        appendTo: () => document.body,
        content: g.$popover,
        onShow() {
            // reflect the applied state whenever the popover opens
            for (const $cb of __(g.$popover, "input")) {
                $cb.checked = g.appliedTeams.has($cb.value);
            }
            updateButtonStates();
        },
        onShown() {
            // let the user start typing to filter teams immediately
            _(g.$popover, "#reo-teams-search").focus();
        },
    });

    // restore any teams persisted in the URL (before the lists first fetch)
    loadTeamsFromURL();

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
