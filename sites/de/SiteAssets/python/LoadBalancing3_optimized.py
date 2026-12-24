# """
# Update @ 2025-05-29
# Update @ 2025-06-27: Add function to balance not only the feeder, but the downstream
#                      of point of studies of choices
# Update @ 2025-07-28: Add error handling for LoadAllocation methods between KVA and KWH
# Update @ 2025-11-30: Improve PickSections_2 to use iterative balancing approach
# Update @ 2026-04-02: Code review — fix dict-merge bug in section summary, fix temp
#                      accumulation in PickSections, remove unused variables/params,
#                      harden float DP keys, separate business logic from __repr__.
# Update @ 2026-12-24: Optimized copy of LoadBalancing3.py — far fewer load flow runs and
#                      CYME queries, pruned subset-sum search; fix lost/overshooting
#                      transfers, Method 2 repeat moves, report/DAD query contents, and
#                      always restore the study when a run fails.
# Update @ 2026-12-24: Add Method 3 (PickSections_3), which balances the feeder and all
#                      study points together, and a comparison table of the methods.
# """

from __future__ import annotations

import locale
import os
import traceback
import math
import random
import time
from datetime import datetime
from typing import Any, Dict, List, NamedTuple, Optional, Sequence, Set, Tuple, Union
from cympy import GetInputParameter, app, enums, rm, sim, study

# ---------------------------------------------------------------------------
# Constants
# ---------------------------------------------------------------------------
MULTIPLIER = 1.1
CELL_FORMAT_COLOR = 14_737_632
ALLOCATION_METHODS: Tuple[str, str] = ("KVAMethod", "KWHMethod")
PHASES: Tuple[str, str, str] = ("A", "B", "C")

# Decimal places: passed to the QueryInfo* calls and used to round subset sums
_DECIMALS = 2

# Method 3: neutral current (A) that each branch move must save to be worth making
MIN_GAIN_PER_MOVE = 3.0
# Method 3: random restarts; more restarts search longer for a better plan
SEARCH_RESTARTS = 60

# A query result: a number, text such as "Yes", or None when unavailable
QueryValue = Union[float, str, None]


# ---------------------------------------------------------------------------
# Custom exception
# ---------------------------------------------------------------------------
class LoadBalancingError(Exception):
    """Raised when the load-balancing algorithm cannot proceed."""


# ---------------------------------------------------------------------------
# Pure helper functions
# ---------------------------------------------------------------------------


def combine_dicts(dict1: Dict, dict2: Dict) -> Dict:
    """
    Merge per-phase section dicts from *dict2* into *dict1* for matching keys.

    Returns a new dict; neither input is mutated.  Either argument may be
    empty, in which case the other is returned directly.
    """
    if not dict1:
        return dict2
    if not dict2:
        return dict1

    result = {k: v.copy() for k, v in dict1.items()}
    for key in result:
        if key in dict2:
            result[key].update(dict2[key])
    return result


def query_with_fallback(
    query_func,
    keyword_list: List[str],
    *args,
) -> List[QueryValue]:
    """
    Call *query_func(keyword, *args)* for each keyword and return the results
    as floats where possible.

    Non-numeric, non-empty strings are preserved as-is so callers that expect
    text (e.g. "Yes"/"No") still receive useful values.
    """

    def _try_float(value: Any) -> Optional[float]:
        if value is None:
            return None
        text = str(value).strip()
        if not text:
            return None
        try:
            return locale.atof(text)
        except (ValueError, TypeError):
            pass
        try:
            return float(text)
        except (ValueError, TypeError):
            return None

    results: List[QueryValue] = []
    for key in keyword_list:
        try:
            raw = query_func(key, *args)
        except Exception:
            results.append(None)
            continue

        parsed = _try_float(raw)
        # Preserve non-numeric strings (e.g. "Yes") for callers that need them
        results.append(
            parsed
            if parsed is not None
            else (raw if isinstance(raw, str) and raw.strip() else None)
        )
    return results


def query_devices(
    keyword_list: List[str], dev_number: str, dev_type
) -> List[QueryValue]:
    """Query device attributes via *query_with_fallback*."""
    return query_with_fallback(
        study.QueryInfoDevice, keyword_list, dev_number, dev_type, _DECIMALS
    )


def query_nodes(keyword_list: List[str], node_id: str) -> List[QueryValue]:
    """Query node attributes via *query_with_fallback*."""
    return query_with_fallback(study.QueryInfoNode, keyword_list, node_id, _DECIMALS)


def closest_sum_of_subset(
    nums: List[float],
    target: float,
) -> Tuple[float, List[int]]:
    """
    Return *(closest_sum, indices)* where *indices* is the subset of *nums*
    whose sum is closest to *target*.

    Uses dynamic programming.  Sums are rounded to *_DECIMALS* places to
    prevent hash collisions from floating-point arithmetic.  Values are
    positive, so a sum that already overshoots by more than the best answer
    can never lead to a better one and is dropped.
    """
    valid = [
        (i, n) for i, n in enumerate(nums) if isinstance(n, (int, float)) and n > 0
    ]
    # Smaller elements first keeps the table compact.
    valid.sort(key=lambda x: x[1])

    # rounded_sum -> (element count, last original index, previous entry).
    # Linking to the previous entry avoids copying an index list per sum.
    reachable: Dict[float, Tuple] = {0.0: (0, None, None)}
    best_diff = float("inf")
    best_sum = 0.0

    for orig_idx, num in valid:
        # Iterate over a snapshot so we don't modify the dict mid-loop
        for curr_sum, entry in list(reachable.items()):
            new_sum = round(curr_sum + num, _DECIMALS)
            if new_sum - target > best_diff:
                continue

            count = entry[0] + 1
            existing = reachable.get(new_sum)
            if existing is not None and existing[0] <= count:
                continue  # Already have an equal or shorter path to this sum
            reachable[new_sum] = (count, orig_idx, entry)

            diff = abs(new_sum - target)
            if diff < best_diff:
                best_diff = diff
                best_sum = new_sum

    indices: List[int] = []
    entry = reachable[best_sum]
    while entry[2] is not None:
        indices.append(entry[1])
        entry = entry[2]
    indices.reverse()
    return best_sum, indices


def get_target(dictionary: Dict, target: float) -> List[Tuple]:
    """
    Return key-value pairs from *dictionary* whose values sum closest to
    *abs(target)*.  Used to select sections for phase transfer.
    """
    if not dictionary:
        return []
    nums = list(dictionary.values())
    keys = list(dictionary.keys())
    _, indices = closest_sum_of_subset(nums, abs(target))
    return [(keys[i], nums[i]) for i in indices]


class Branch(NamedTuple):
    """A single-phase branch that can be moved to another phase."""

    load: float
    phase: int  # index into PHASES
    points: Tuple[int, ...]  # indices of the points upstream of the branch


def _neutral_current(loads: Sequence[float]) -> float:
    """Neutral current of three phase currents that are 120 degrees apart."""
    a, b, c = loads
    return math.sqrt(max(a * a + b * b + c * c - a * b - b * c - c * a, 0.0))


def plan_transfers(
    branches: Sequence[Branch],
    point_loads: Sequence[Sequence[float]],
    min_gain: float = MIN_GAIN_PER_MOVE,
    restarts: int = SEARCH_RESTARTS,
) -> List[int]:
    """
    Return the phase index (0, 1 or 2) each branch should be on.

    Minimises the neutral current summed over all points plus *min_gain* amps
    per branch moved, so a move is only kept when it earns at least that much.

    Iterated local search: take the best single move or pair of moves (which
    includes swaps) until none helps, then perturb the best plan at random and
    repeat.  The random generator is seeded, so results are repeatable.
    """
    origin = [branch.phase for branch in branches]
    rng = random.Random(0)

    def apply(loads: List[List[float]], phases: List[int], i: int, to: int) -> None:
        for point in branches[i].points:
            loads[point][phases[i]] -= branches[i].load
            loads[point][to] += branches[i].load
        phases[i] = to

    def descend(loads: List[List[float]], phases: List[int]) -> float:
        """Improve *phases* in place until no move or pair helps; return the cost."""
        while True:
            cost = sum(map(_neutral_current, loads))
            best_change, best_moves = -1e-6, ()
            # One entry per possible move: (branch, new phase, change in penalty)
            moves = [
                (i, to, min_gain * ((to != origin[i]) - (phases[i] != origin[i])))
                for i in range(len(branches))
                for to in range(3)
                if to != phases[i]
            ]
            for index, (i, to, penalty) in enumerate(moves):
                old_i = phases[i]
                apply(loads, phases, i, to)
                currents = [_neutral_current(point) for point in loads]
                partial = sum(currents) - cost + penalty
                if partial < best_change:
                    best_change, best_moves = partial, ((i, to),)
                for j, to_j, penalty_j in moves[index + 1 :]:
                    if j == i:
                        continue
                    change = partial + penalty_j
                    load, old_j = branches[j].load, phases[j]
                    for point in branches[j].points:
                        trial = loads[point][:]
                        trial[old_j] -= load
                        trial[to_j] += load
                        change += _neutral_current(trial) - currents[point]
                    if change < best_change:
                        best_change, best_moves = change, ((i, to), (j, to_j))
                apply(loads, phases, i, old_i)
            if not best_moves:
                moved = sum(new != old for new, old in zip(phases, origin))
                return cost + min_gain * moved
            for i, to in best_moves:
                apply(loads, phases, i, to)

    best_loads, best_phases = [list(loads) for loads in point_loads], origin[:]
    best_cost = descend(best_loads, best_phases)
    for _ in range(restarts if len(branches) > 2 else 0):
        loads, phases = [point[:] for point in best_loads], best_phases[:]
        for i in rng.sample(range(len(branches)), min(4, len(branches))):
            apply(loads, phases, i, rng.randrange(3))
        cost = descend(loads, phases)
        if cost < best_cost - 1e-6:
            best_loads, best_phases, best_cost = loads, phases, cost
    return best_phases


def _log(file, message: str) -> None:
    """Write *message* to *file* and echo it to stdout."""
    print(message)
    file.write(message + "\n")


# ---------------------------------------------------------------------------
# Main class
# ---------------------------------------------------------------------------


class LoadBalancing:
    """Perform three-phase load balancing on a CYME power network."""

    # ------------------------------------------------------------------
    # Initialisation
    # ------------------------------------------------------------------

    def __init__(self) -> None:
        self._initialize_parameters()
        self._initialize_simulation()
        self._initialize_variables()
        self._initialize_study_points()
        self._initialize_documentation()

    def _initialize_parameters(self) -> None:
        """Read and validate input parameters; raise *ValueError* if NetworkID is absent."""

        def _safe(name: str, default: float | str | None = None) -> float | str:
            try:
                value = GetInputParameter(name)
                if isinstance(default, (int, float)):
                    return default if value in (None, "") else float(value)
                return str(value) if value else str(default)
            except (ValueError, TypeError) as exc:
                print(f"Warning: cannot read parameter '{name}': {exc}")
                return default if default is not None else 0.0

        self.network_id: str = _safe("NetworkID", "")
        if not self.network_id:
            raise ValueError("NetworkID is required")

        self.IA = float(_safe("ImaxA", 0.0))
        self.IB = float(_safe("ImaxB", 0.0))
        self.IC = float(_safe("ImaxC", 0.0))
        self.PFA = float(_safe("PFA", 100.0))
        self.PFB = float(_safe("PFB", 100.0))
        self.PFC = float(_safe("PFC", 100.0))
        self.MINIMUM_CURRENT = float(_safe("Min_Current", 5.0))
        self.file_dir: str = str(_safe("Report_Location", "."))

    def _initialize_simulation(self) -> None:
        self.meters: List = []
        # (number, type) of every device already checked for being a meter
        self._checked_devices: Set[Tuple] = set()
        self.main_meter = sim.Meter()
        self.mm_device = None
        self.LA = sim.LoadAllocation()
        self.LA.SetValue(ALLOCATION_METHODS[0], "Method")
        self.LF = sim.LoadFlow()

    def _initialize_variables(self) -> None:
        # Node variables queried after each load-flow run
        self._lf_variables = [
            "IAout",
            "IBout",
            "ICout",
            "IneutralOut",
            "IBal",
            "IUnbalA",
            "IUnbalB",
            "IUnbalC",
            "PFA",
            "PFB",
            "PFC",
        ]
        self._connected_phase = {ph: getattr(enums.Phase, ph) for ph in PHASES}
        self.sections: Dict = {}
        self.counter: int = 0
        self.study_points: List[str] = []
        self.sections_list: List[Dict] = []
        self.new_sections_list: List[Dict] = []
        # (sections moved, feeder load flow) after each balancing method
        self.results: List[Tuple] = []
        self.section_from_nodes: Dict = {}
        # IDs of all single-phase sections downstream of each point
        self.point_section_ids: List[Set[str]] = []

    def _initialize_study_points(self) -> None:
        self.study_points = [
            node.ID for node in study.ListNodes() if node.ID.startswith("STUDY_POINT")
        ]

    def _initialize_documentation(self) -> None:
        self._fmt = "{} ph: {:>8.2f}A, {:>8.2f}% PF, {:>8.2f}% unbalance"
        self.separator = "—" * len(self._fmt.format("A", self.IA, self.PFA, 0))
        self._current_datetime = datetime.now().strftime("%Y%m%d_%H%M%S")
        self._file_name = (
            f"LoadBalancing_{self.network_id}_{self._current_datetime}.txt"
        )
        self._file_path = os.path.join(self.file_dir, self._file_name)

    # ------------------------------------------------------------------
    # Allocation method helper
    # ------------------------------------------------------------------

    def change_allocation_method(self) -> None:
        active = self.LA.GetValue("Method")
        next_method = (
            ALLOCATION_METHODS[1]
            if active == ALLOCATION_METHODS[0]
            else ALLOCATION_METHODS[0]
        )
        self.LA.SetValue(next_method, "Method")

    # kept for API compatibility
    ChangeAllocationMethod = change_allocation_method

    # ------------------------------------------------------------------
    # Section summary (pure representation — no side effects)
    # ------------------------------------------------------------------

    def _build_sections_summary(self) -> Dict:
        """
        Merge all per-study-point section dicts into one combined dict.

        Uses the dicts returned by the pick method (the state after transfer).
        PickSections_2 works on a copy, so *sections_list* still holds the
        state before transfer.
        """
        sections_list = self.new_sections_list or self.sections_list
        if not sections_list:
            raise LoadBalancingError("No solution: sections_list is empty")
        merged = sections_list[0]
        for sections in sections_list[1:]:
            merged = combine_dicts(merged, sections)
        return merged

    def __repr__(self) -> str:
        """Lightweight repr — delegates heavy work to *_build_sections_summary*."""
        sections = self._build_sections_summary()
        lines = [f"Load Balancing has been run {self.counter} time(s)\n"]
        if sections:
            lines.append("Single phase sections after load transfer:\n")
            for phase, secs in sections.items():
                lines.append(f"{self.separator}\n")
                lines.append(f"{phase} Phase:\n")
                for sec, cur in secs.items():
                    if sec != "empty":
                        lines.append(
                            "Section: {:<15}{:3}{:>7.2f}A\n".format(
                                "[" + sec.ID + "]", "-", cur
                            )
                        )
        return "\n//".join(lines)

    def _DADquery(self, picks: Optional[Dict] = None) -> str:
        """Build the DAD query that selects every transferred section."""
        section_ids = [
            section.ID for secs in (picks or {}).values() for section, _ in secs
        ]
        if not section_ids:
            return "//No sections to transfer"

        headers = ["//[Gis] |O/H Primary|", "//[Gis] |U/G Primary|"]
        conditions = "\n//or \n".join(f"|System Id| = {sid}" for sid in section_ids)
        return "\n//plus\n".join(
            f"{header}\n//where \n{conditions}" for header in headers
        )

    # ------------------------------------------------------------------
    # Section discovery
    # ------------------------------------------------------------------

    def get_single_phase_sections(self) -> List[Dict]:
        """
        Collect single-phase sections for each study point and the main network.

        Sections that appear in an earlier (closer to source) study point are
        excluded from subsequent (downstream) dicts to avoid double-counting.
        """
        # Run load flow once before iterating, not once per point.
        self.LF.Run([self.network_id])

        points = self.study_points + [str(self.network_id)]
        all_dicts = [self._get_sections_for_node(point) for point in points]

        self.point_section_ids = [
            {section.ID for phase in PHASES for section in sections[phase]}
            for sections in all_dicts
        ]
        seen_ids: Dict[str, Set] = {phase: set() for phase in PHASES}
        grouped: List[Dict] = []
        for sections in all_dicts:
            grouped.append(
                {
                    phase: {
                        section: current
                        for section, current in sections[phase].items()
                        if section.ID not in seen_ids[phase]
                    }
                    for phase in PHASES
                }
            )
            for phase in PHASES:
                seen_ids[phase].update(section.ID for section in sections[phase])
        return grouped

    # Kept for API compatibility
    def GetSinglePhaseSections(self) -> List[Dict]:
        return self.get_single_phase_sections()

    def _get_sections_for_node(self, node_id: str) -> Dict:
        """
        Iterate downstream from *node_id* and collect single-phase sections
        with sufficient current.  Does **not** run LoadFlow internally.
        """
        dict_sec: Dict = {phase: {} for phase in PHASES}
        dict_node: Dict = {}
        iterator = study.NetworkIterator(node_id, enums.IterationOption.Downstream)
        while iterator.Next():
            devices = list(iterator.GetDevices())
            for device in devices:
                self._register_meter(device)
            if not self._is_valid_section(iterator):
                continue
            phase = iterator.GetPhase()
            phase_name = next(
                (ph for ph in PHASES if phase == self._connected_phase[ph]), None
            )
            if phase_name is None:
                continue
            self._process_section_devices(
                phase_name,
                iterator.GetSection(),
                iterator.GetFromNode(),
                devices,
                dict_sec,
                dict_node,
            )
        self.section_from_nodes = dict_node
        return dict_sec

    def _register_meter(self, device) -> None:
        """Add *device* to *self.meters* if it is a meter; query each device once."""
        key = (device.DeviceNumber, device.DeviceType)
        if key in self._checked_devices:
            return
        self._checked_devices.add(key)
        if study.QueryInfoDevice("IsMeter", *key) == "Yes":
            self.meters.append(device)

    def _collect_meters(self) -> None:
        """Populate *self.meters* with every meter on the network."""
        iterator = study.NetworkIterator(
            self.network_id, enums.IterationOption.Downstream
        )
        while iterator.Next():
            for device in iterator.GetDevices():
                self._register_meter(device)

    # Kept for API compatibility
    def RunCYMEIteration(self, node_id: str) -> Dict:
        self.LF.Run([self.network_id])
        return self._get_sections_for_node(node_id)

    def _is_valid_section(self, iterator) -> bool:
        """True only for sections where the phase transitions from ABC to single-phase."""
        return (
            iterator.GetPhase() != iterator.GetFromPhase()
            and iterator.GetFromPhase() == enums.Phase.ABC
        )

    def _process_section_devices(
        self, phase: str, section, node, devices, dict_sec: Dict, dict_node: Dict
    ) -> None:
        """Add *section* to *dict_sec* if its current exceeds the minimum threshold."""
        for device in devices:
            if device.DeviceType == enums.DeviceType.Transformer:
                continue
            (current,) = query_devices(
                [f"I{phase}out"], device.DeviceNumber, enums.DeviceType.AllDevices
            )
            if isinstance(current, (int, float)) and current > self.MINIMUM_CURRENT:
                dict_sec[phase][section] = float(current)
                dict_node[section] = node

    # ------------------------------------------------------------------
    # Section selection — Method 1 (greedy closest-sum)
    # ------------------------------------------------------------------

    def PickSections(
        self,
        sec_dict: Dict,
        ImaxA: float,
        ImaxB: float,
        ImaxC: float,
        IBal: float,
    ) -> Tuple[Dict, Dict]:
        """
        Select sections to transfer based on per-phase current imbalances.

        When both other phases are heavy, each donates to *ph_high*, so the
        picks for that phase are extended, never overwritten.  Picks that would
        leave the two phases involved no better balanced are skipped.
        """
        Iavg = IBal or (ImaxA + ImaxB + ImaxC) / 3
        Idiff = {k: v - Iavg for k, v in zip("ABC", [ImaxA, ImaxB, ImaxC])}
        if not sec_dict:
            return {}, sec_dict

        ph_high = max(Idiff, key=lambda k: abs(Idiff[k]))
        others = sorted(
            (k for k in Idiff if k != ph_high),
            key=lambda k: abs(Idiff[k]),
            reverse=True,
        )

        sol: Dict = {}
        for key in others:
            value = Idiff[key]
            if math.ceil(value) < 0:
                # *key* phase is light: steal branches from *ph_high*
                source, dest = ph_high, key
            elif math.floor(value) > 0:
                # *key* phase is heavy: donate branches to *ph_high*
                source, dest = key, ph_high
            else:
                continue

            picks = get_target(sec_dict[source], value)
            moved = sum(cur for _, cur in picks)
            before = max(abs(Idiff[source]), abs(Idiff[dest]))
            after = max(abs(Idiff[source] - moved), abs(Idiff[dest] + moved))
            if after >= before:
                continue

            sol.setdefault(dest, []).extend(picks)
            for sec, cur in picks:
                sec_dict[source].pop(sec, None)
                sec_dict[dest][sec] = cur
            Idiff[source] -= moved
            Idiff[dest] += moved

        return sol, sec_dict

    # ------------------------------------------------------------------
    # Section selection — Method 2 (iterative greedy improvement)
    # ------------------------------------------------------------------

    def PickSections_2(
        self,
        sec_dict: Dict,
        ImaxA: float,
        ImaxB: float,
        ImaxC: float,
        IBal: float,
        tolerance: float = 1e-1,
    ) -> Tuple[Dict, Dict]:
        """
        Iteratively find the single branch move that most reduces imbalance
        and repeat until no improvement is found.

        A branch may move more than once before the loop settles.  Only its net
        move is returned, because TransferLoad applies picks phase by phase and
        not in the order they were found.

        The *tolerance* parameter is retained for future use (currently the
        loop stops on any non-improvement).
        """
        phase_names = list(sec_dict.keys())
        phase_branches = {k: dict(v) for k, v in sec_dict.items()}  # shallow copy
        moves: Dict = {}  # branch -> (load, original phase, current phase)

        peak_loads = [ImaxA, ImaxB, ImaxC]
        avg_load = IBal or sum(peak_loads) / 3
        current_balance = max(abs(load - avg_load) for load in peak_loads)

        while True:
            best_move = None
            best_balance = current_balance

            for i, phase in enumerate(phase_names):
                # The third phase does not change: if it is already as bad as
                # the current balance, no move from i to j can help.
                targets = [
                    (j, abs(peak_loads[3 - i - j] - avg_load))
                    for j in range(len(phase_names))
                    if j != i
                ]
                targets = [t for t in targets if t[1] < current_balance]
                if not targets:
                    continue
                for branch, load in phase_branches[phase].items():
                    from_diff = abs(peak_loads[i] - load - avg_load)
                    for j, unchanged in targets:
                        new_balance = max(
                            from_diff, abs(peak_loads[j] + load - avg_load), unchanged
                        )
                        if new_balance < best_balance:
                            best_balance = new_balance
                            best_move = (branch, load, i, j)

            if best_move is None:
                break

            branch, load, from_i, to_j = best_move
            from_phase, to_phase = phase_names[from_i], phase_names[to_j]
            phase_branches[from_phase].pop(branch)
            phase_branches[to_phase][branch] = load
            peak_loads[from_i] -= load
            peak_loads[to_j] += load
            _, origin, _ = moves.pop(branch, (load, from_phase, from_phase))
            if origin != to_phase:
                moves[branch] = (load, origin, to_phase)
            current_balance = best_balance

        picks: Dict = {k: [] for k in phase_names}
        for branch, (load, _, to_phase) in moves.items():
            picks[to_phase].append((branch, load))
        return picks, phase_branches

    # ------------------------------------------------------------------
    # Section selection — Method 3 (joint search over all points)
    # ------------------------------------------------------------------

    def PickSections_3(
        self, sections_list: List[Dict], point_loads: List[List[float]]
    ) -> Tuple[Dict, List[Dict]]:
        """
        Select sections for all study points and the feeder in one search.

        Methods 1 and 2 finish one point before looking at the next, so a
        choice at a study point can leave the feeder with no good moves.
        Returns the picks per phase and the section dicts after transfer.
        """
        sections = [
            (section, current, phase, index)
            for index, by_phase in enumerate(sections_list)
            for phase in PHASES
            for section, current in by_phase[phase].items()
        ]
        branches = [
            Branch(
                current,
                PHASES.index(phase),
                tuple(
                    point
                    for point, ids in enumerate(self.point_section_ids)
                    if section.ID in ids
                ),
            )
            for section, current, phase, _ in sections
        ]
        picks: Dict = {phase: [] for phase in PHASES}
        after: List[Dict] = [{phase: {} for phase in PHASES} for _ in sections_list]
        plan = plan_transfers(branches, point_loads)
        for (section, current, phase, index), new_index in zip(sections, plan):
            new_phase = PHASES[new_index]
            after[index][new_phase][section] = current
            if new_phase != phase:
                picks[new_phase].append((section, current))
        return picks, after

    # ------------------------------------------------------------------
    # Load transfer
    # ------------------------------------------------------------------

    def TransferLoad(self, file, dict_sect: Dict) -> List:
        """
        Apply the selected phase transfers to the network model.
        Returns report rows for the custom report.
        """
        device_list: List[Tuple] = []
        report_rows: List = []

        for idx, (phase, sections) in enumerate(dict_sect.items()):
            for section, current in sections:
                if section == "empty":
                    continue
                old_phase = section.GetValue("Phase")
                for device in section.ListDevices():
                    if device.DeviceType in {
                        enums.DeviceType.Fuse,
                        enums.DeviceType.Recloser,
                        enums.DeviceType.Switch,
                    }:
                        device.SetValue(self._connected_phase[phase], "ClosedPhase")
                        device_list.append(
                            (phase, device.DeviceNumber, device.DeviceType)
                        )
                section.SetValue(phase, "Phase")
                report_rows.append(
                    [
                        rm.SectionCell(section.ID),
                        rm.FloatCell(current, 2),
                        rm.StringCell(old_phase),
                        rm.StringCell(phase),
                    ]
                )
                _log(
                    file,
                    f"{idx + 1}: Change {'[' + section.ID + ']':<12} {current:>5.2f}A"
                    f"  from {old_phase:>2} ph to {phase:>2} ph",
                )

        self._update_devices(device_list)
        return report_rows

    def _update_devices(self, device_list: List[Tuple]) -> None:
        """Ensure ClosedPhase is set correctly for all affected devices."""
        for ph, dev_num, dev_type in device_list:
            target_phase = self._connected_phase[ph]
            if study.GetValueDevice("ClosedPhase", dev_num, dev_type) != target_phase:
                study.SetValueDevice(target_phase, "ClosedPhase", dev_num, dev_type)

    # ------------------------------------------------------------------
    # Demand / meter helpers
    # ------------------------------------------------------------------

    def SetFeederDemand(self) -> None:
        """
        Attach the feeders demand meter, updating it if the measured demand
        exceeds the currently imported value.
        """
        try:
            self.mm_device = study.GetDevice(self.network_id, enums.DeviceType.Breaker)
        except Exception as exc:
            raise LoadBalancingError(
                f"No Breaker found for network '{self.network_id}': {exc}"
            ) from exc
        try:
            self.main_meter = study.GetMeter(self.network_id, enums.DeviceType.Breaker)
        except Exception as exc:
            raise LoadBalancingError(
                f"No Meter found for network '{self.network_id}': {exc}"
            ) from exc

        IA_imp = self.main_meter.DemandA.Value1
        IB_imp = self.main_meter.DemandB.Value1
        IC_imp = self.main_meter.DemandC.Value1

        if MULTIPLIER * (self.IA + self.IB + self.IC) > (IA_imp + IB_imp + IC_imp):
            self.UpdateMeter(
                self.mm_device,
                self.main_meter,
                self.IA,
                self.IB,
                self.IC,
                self.PFA,
                self.PFB,
                self.PFC,
            )

    def UpdateMeter(self, device, meter, IA, IB, IC, PFA, PFB, PFC) -> None:
        """Overwrite meter demand with new phase currents and power factors."""
        meter.LoadValueType = enums.LoadValueType.AMP_PF
        meter.DemandA = sim.LoadValue(IA, PFA)
        meter.DemandB = sim.LoadValue(IB, PFB)
        meter.DemandC = sim.LoadValue(IC, PFC)
        study.AddMeter(device.DeviceNumber, device.DeviceType, meter, True)

    # ------------------------------------------------------------------
    # Reporting
    # ------------------------------------------------------------------

    def MakeReport(self, IA, IB, IC, IA_out, IB_out, IC_out, rm_rows) -> None:
        """Build and display the pre/post balancing summary report."""
        report = rm.CustomReport(
            f"SummaryReport_{self.network_id}_{self._current_datetime}",
            ["NetworkID", "Phase", "Before (A)", "After (A)"],
        )
        cf = rm.CellFormat()
        cf.BackColor = CELL_FORMAT_COLOR
        cf.Bold = True

        header_rows = [
            [
                rm.NetworkCell(self.network_id),
                rm.StringCell("A"),
                rm.FloatCell(IA, 2),
                rm.FloatCell(IA_out, 2),
            ],
            [
                rm.StringCell(""),
                rm.StringCell("B"),
                rm.FloatCell(IB, 2),
                rm.FloatCell(IB_out, 2),
            ],
            [
                rm.StringCell(""),
                rm.StringCell("C"),
                rm.FloatCell(IC, 2),
                rm.FloatCell(IC_out, 2),
            ],
            [
                rm.StringCell("SectionID", cf),
                rm.StringCell("Load (A)", cf),
                rm.StringCell("Before", cf),
                rm.StringCell("After", cf),
            ],
        ]
        for row in header_rows + rm_rows:
            report.AddRow(row)
        report.Show()

    # ------------------------------------------------------------------
    # Load-flow helpers
    # ------------------------------------------------------------------

    def GetLoadFlow(self, node_dev: str):
        """
        Run load flow and return (IA, IB, IC, IN, IBal, PFA, PFB, PFC, Iunb).
        IN is recomputed from the phase currents for accuracy.
        """
        self.LF.Run([self.network_id])
        return self._read_load_flow(node_dev)

    def _read_load_flow(self, node_dev: str):
        """Read the *GetLoadFlow* values from the latest load flow, without a new run."""
        raw = query_nodes(self._lf_variables, node_dev)

        def _safe_float(x) -> float:
            return float(x) if isinstance(x, (int, float)) else 0.0

        IA, IB, IC, _IN, IBal, IunbA, IunbB, IunbC, PFA, PFB, PFC = (
            _safe_float(v) for v in raw
        )
        IN = math.sqrt(max(IA**2 + IB**2 + IC**2 - IA * IB - IB * IC - IC * IA, 0.0))
        return IA, IB, IC, IN, IBal, PFA, PFB, PFC, {"A": IunbA, "B": IunbB, "C": IunbC}

    def PrintLoad(self, file, IA, IB, IC, IN, PFA, PFB, PFC, Iunb) -> None:
        """Print per-phase current, power factor, and unbalance to *file*."""
        _log(file, "")
        _log(file, self._fmt.format("A", IA, PFA, Iunb["A"]))
        _log(file, self._fmt.format("B", IB, PFB, Iunb["B"]))
        _log(file, self._fmt.format("C", IC, PFC, Iunb["C"]))
        _log(file, "IN: {:>10.2f}A".format(IN))
        _log(file, "")

    # ------------------------------------------------------------------
    # Balancing iteration
    # ------------------------------------------------------------------

    def _transfer_point_by_point(self, file, points, picks_method) -> Tuple[List, Dict]:
        """Pick and transfer one point at a time; return report rows and all picks."""
        rows: List = []
        all_picks: Dict = {phase: [] for phase in PHASES}
        # get_single_phase_sections just ran the load flow; it only needs to
        # run again after a transfer has changed the network.
        for point, sections in zip(points, self.sections_list):
            _IA, _IB, _IC, _IN, _IBal, _PFA, _PFB, _PFC, _Iunb = self._read_load_flow(
                point
            )
            picks, sections = picks_method(sections, _IA, _IB, _IC, _IBal)
            self.new_sections_list.append(sections)
            for phase, secs in picks.items():
                all_picks[phase].extend(secs)
            new_rows = self.TransferLoad(file, picks)
            if new_rows:
                rows += new_rows
                self.LF.Run([self.network_id])
        return rows, all_picks

    def _transfer_jointly(self, file, points) -> Tuple[List, Dict]:
        """Pick for all points at once, then transfer; return report rows and picks."""
        point_loads = [list(self._read_load_flow(point)[:3]) for point in points]
        picks, self.new_sections_list = self.PickSections_3(
            self.sections_list, point_loads
        )
        rows = self.TransferLoad(file, picks)
        if rows:
            self.LF.Run([self.network_id])
        return rows, picks

    def _RunBalancingIteration(self, file, IA, IB, IC, IBal, picks_method) -> None:
        """
        Execute one complete balancing pass using *picks_method*, log results,
        update meters, then undo all changes.
        """
        pre_num = study.GetModificationsCount()
        self.new_sections_list = []
        self.sections_list = self.get_single_phase_sections()

        if not self.sections_list:
            raise RuntimeError("No single-phase branches found")

        _log(file, f"Single Phase Sections: {picks_method.__name__}\n")
        _log(file, f"{self.separator}\n")

        points = self.study_points + [str(self.network_id)]
        if picks_method == self.PickSections_3:
            rows, all_picks = self._transfer_jointly(file, points)
        else:
            rows, all_picks = self._transfer_point_by_point(file, points, picks_method)

        # Read every result before UpdateMeter edits the study below.
        meter_flows = [
            self._read_load_flow(
                study.QueryInfoDevice(
                    "FromNodeId", meter.DeviceNumber, meter.DeviceType
                )
            )
            for meter in self.meters
        ]
        point_flows = [self._read_load_flow(point) for point in self.study_points]
        self.results.append((len(rows), self._read_load_flow(self.network_id)))

        _log(file, f"{self.separator}")
        _log(file, f"\nFeeder: {self.network_id}, after balancing:")

        for meter, flow in zip(self.meters, meter_flows):
            _log(file, f"\n@ Meter: {meter.DeviceNumber}")
            _IA, _IB, _IC, _IN, _IBal, _PFA, _PFB, _PFC, _Iunb = flow
            self.PrintLoad(file, _IA, _IB, _IC, _IN, _PFA, _PFB, _PFC, _Iunb)
            self.UpdateMeter(
                meter,
                study.GetMeter(meter.DeviceNumber, meter.DeviceType),
                _IA,
                _IB,
                _IC,
                _PFA,
                _PFB,
                _PFC,
            )
            if meter.DeviceNumber == self.network_id:
                self.MakeReport(IA, IB, IC, _IA, _IB, _IC, rows)

        for study_point, flow in zip(self.study_points, point_flows):
            _log(file, f"\n@ {study_point}")
            _IA, _IB, _IC, _IN, _IBal, _PFA, _PFB, _PFC, _Iunb = flow
            self.PrintLoad(file, _IA, _IB, _IC, _IN, _PFA, _PFB, _PFC, _Iunb)

        self.LA.Run([self.network_id])

        for t in repr(self).split("//"):
            _log(file, t.strip())
        _log(file, self.separator)

        modifications = study.ListModifications()
        _log(file, "\nModifications made during the balancing process:")
        for idx, mod in enumerate(modifications, start=1):
            _log(file, f"{idx}: {mod}")
        _log(file, self.separator)

        _log(file, "DAD Query:\n")
        for q in self._DADquery(all_picks).split("//"):
            _log(file, q.strip())
        self._undo_to(pre_num)

    @staticmethod
    def _undo_to(modification_count: int) -> None:
        """Undo every study modification made after *modification_count*."""
        excess = study.GetModificationsCount() - modification_count
        if excess > 0:
            study.Undo(excess)

    def _print_comparison(self, file, before: Sequence[float]) -> None:
        """Print the feeder currents before balancing and after each method."""
        row = "{:<10}{:>6}{:>10.2f}{:>10.2f}{:>10.2f}{:>10.2f}"
        _log(file, f"Feeder: {self.network_id}, comparison of methods (A):")
        _log(
            file,
            "{:<10}{:>6}{:>10}{:>10}{:>10}{:>10}".format(
                "Method", "Moves", "A ph", "B ph", "C ph", "IN"
            ),
        )
        _log(file, row.format("Before", 0, *before))
        for number, (moves, flow) in enumerate(self.results, start=1):
            _log(file, row.format(f"#{number}", moves, *flow[:4]))
        _log(file, self.separator)

    # ------------------------------------------------------------------
    # Entry point
    # ------------------------------------------------------------------

    def Run(self) -> None:
        """
        Orchestrate the full load-balancing workflow:
        1. Validate network and set feeder demand.
        2. Run load allocation (with automatic method fallback).
        3. Log pre-balancing state.
        4. Run Method 1 (greedy closest-sum), Method 2 (iterative greedy) and
           Method 3 (joint search over all points), then compare them.
        5. Undo all changes so the study is left in its original state.
        """
        with open(self._file_path, "w") as file:
            if self.network_id not in study.ListNetworks():
                raise RuntimeError(
                    f"Feeder '{self.network_id}' not found in the study."
                )

            _log(file, self.separator)
            _log(file, f"Feeder: {self.network_id}, before balancing:")
            original_count = study.GetModificationsCount()

            try:
                self.SetFeederDemand()

                # Try both allocation methods; raise if both fail
                allocation_errors: List[str] = []
                for _ in range(2):
                    try:
                        self.LA.Run([self.network_id])
                        break
                    except Exception as exc:
                        allocation_errors.append(str(exc))
                        _log(
                            file,
                            f"LoadAllocation ({self.LA.GetValue('Method')}) failed: {exc}. Switching method.",
                        )
                        self.change_allocation_method()
                else:
                    _log(file, f"Both allocation methods failed: {allocation_errors}")
                    raise RuntimeError("LoadAllocation failed for both methods.")

                # ---- Pre-balancing snapshot ----
                _log(file, "\n@ MAIN_METER:")
                IA, IB, IC, IN, IBal, PFA, PFB, PFC, Iunb = self.GetLoadFlow(
                    self.network_id
                )
                self.PrintLoad(file, IA, IB, IC, IN, PFA, PFB, PFC, Iunb)

                self._collect_meters()

                for meter in self.meters:
                    if meter.DeviceNumber == self.network_id:
                        continue
                    _log(file, f"\n@ Meter: {meter.DeviceNumber}")
                    try:
                        from_node = study.QueryInfoDevice(
                            "FromNodeId", meter.DeviceNumber, meter.DeviceType
                        )
                        _IA, _IB, _IC, _IN, _IBal, _PFA, _PFB, _PFC, _Iunb = (
                            self._read_load_flow(from_node)
                        )
                    except Exception as exc:
                        _log(file, f"Error reading meter '{meter.DeviceNumber}': {exc}")
                        continue
                    self.PrintLoad(file, _IA, _IB, _IC, _IN, _PFA, _PFB, _PFC, _Iunb)

                # Sort study points by ascending IBal (lightest loaded first)
                def _ibal_key(node_id: str) -> float:
                    (ibal,) = query_nodes(["IBal"], node_id)
                    return ibal if isinstance(ibal, (int, float)) else float("inf")

                self.study_points.sort(key=_ibal_key)

                for sp in self.study_points:
                    _log(file, f"\n@ {sp}")
                    try:
                        _IA, _IB, _IC, _IN, _IBal, _PFA, _PFB, _PFC, _Iunb = (
                            self._read_load_flow(sp)
                        )
                    except Exception as exc:
                        _log(file, f"Error reading study point '{sp}': {exc}")
                        continue
                    self.PrintLoad(file, _IA, _IB, _IC, _IN, _PFA, _PFB, _PFC, _Iunb)

                # ---- Balancing methods ----
                for method_num, method in enumerate(
                    [self.PickSections, self.PickSections_2, self.PickSections_3],
                    start=1,
                ):
                    self.counter += 1
                    _log(file, self.separator)
                    _log(file, f"Load Balancing Method #{method_num}:\n")
                    self._RunBalancingIteration(file, IA, IB, IC, IBal, method)
                    _log(file, self.separator)
                self._print_comparison(file, (IA, IB, IC, IN))
            finally:
                # Restore the study to its original state, also after an error
                self._undo_to(original_count)


# ---------------------------------------------------------------------------
# Script entry point
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    start = time.time()
    locale.setlocale(locale.LC_NUMERIC, "")
    app.ActivateRefresh(False)
    try:
        lb = LoadBalancing()
        lb.Run()
        del lb
    except Exception:
        traceback.print_exc()
    finally:
        app.ActivateRefresh(True)
    print(f"Execution Time: {time.time() - start:.2f}s")
