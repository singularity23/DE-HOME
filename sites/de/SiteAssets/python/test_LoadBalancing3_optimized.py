"""
Test suite for LoadBalancing3_optimized.py, run against a simulated CYME feeder.

The simulator recomputes currents only when LoadFlow.Run is called, returns stale
values otherwise, and keeps an undo journal, so missing load flow runs and missing
undos both show up as failures.

Run with: python -m unittest test_LoadBalancing3_optimized -v
"""

import contextlib
import importlib
import io
import itertools
import os
import random
import sys
import tempfile
import types
import unittest
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

MODULE_NAME = os.environ.get("LB_MODULE", "LoadBalancing3_optimized")
NETWORK = "FEEDER"
FUSE, SWITCH, BREAKER, TRANSFORMER = 6, 4, 3, 32


class FakeSection:
    def __init__(self, sim, section_id, node, phase, load):
        self.sim, self.ID, self.node = sim, section_id, node
        self.phase, self.load = phase, load
        self.device = FakeDevice(sim, f"D_{section_id}", FUSE)

    def GetValue(self, _name):
        return self.phase

    def SetValue(self, value, _name):
        self.sim.change(self, "phase", value)

    def ListDevices(self):
        return [self.device]


class FakeDevice:
    def __init__(self, sim, number, device_type):
        self.sim, self.DeviceNumber, self.DeviceType = sim, number, device_type
        self.closed_phase = None

    def SetValue(self, value, _name):
        self.sim.change(self, "closed_phase", value)


class FakeIterator:
    def __init__(self, rows):
        self.rows, self.row = iter(rows), None

    def Next(self):
        self.row = next(self.rows, None)
        return self.row is not None

    def GetSection(self):
        return self.row[0]

    def GetFromNode(self):
        return self.row[0]

    def GetPhase(self):
        return self.row[1]

    def GetFromPhase(self):
        return "ABC"

    def GetDevices(self):
        return self.row[2]


class CymeSimulator:
    """A feeder with one study point; branches hang off the feeder or the point."""

    def __init__(self, feeder, point):
        self.lf_runs = self.device_queries = 0
        self.journal = []
        self.flow = {}
        self.fail_on_add_meter = False
        self.sections = [
            FakeSection(self, f"{node}_{phase}{i}", node, phase, load)
            for node, loads in ((NETWORK, feeder), ("STUDY_POINT1", point))
            for phase in "ABC"
            for i, load in enumerate(loads[phase])
        ]
        self.breaker = FakeDevice(self, NETWORK, BREAKER)

    def change(self, target, name, value):
        self.journal.append((target, name, getattr(target, name)))
        setattr(target, name, value)

    def state(self):
        return [(s.ID, s.phase, s.device.closed_phase) for s in self.sections]

    def downstream(self, node):
        return [s for s in self.sections if node == NETWORK or s.node == node]

    def run_load_flow(self, _networks):
        self.lf_runs += 1
        for node in (NETWORK, "STUDY_POINT1"):
            self.flow[node] = {
                ph: sum(s.load for s in self.downstream(node) if s.phase == ph)
                for ph in "ABC"
            }
        self.flow["devices"] = {
            s.device.DeviceNumber: {
                ph: s.load if s.phase == ph else 0.0 for ph in "ABC"
            }
            for s in self.sections
        }

    def query_node(self, keyword, node, _digits):
        flow = self.flow[node]
        if keyword in ("IAout", "IBout", "ICout"):
            return flow[keyword[1]]
        return sum(flow.values()) / 3 if keyword == "IBal" else 0.0

    def query_device(self, keyword, number, *_args):
        self.device_queries += 1
        if keyword == "IsMeter":
            return "Yes" if number == NETWORK else "No"
        if keyword == "FromNodeId":
            return NETWORK
        return self.flow["devices"][number][keyword[1]]

    def iterate(self, node, _option):
        rows = [(s, s.phase, [s.device]) for s in self.downstream(node)]
        if node == NETWORK:
            rows.insert(0, (None, "ABC", [self.breaker]))
        return FakeIterator(rows)

    def add_meter(self, *_args):
        if self.fail_on_add_meter and any(s.phase != s.ID[-2] for s in self.sections):
            raise RuntimeError("AddMeter failed")
        self.journal.append(None)

    def undo(self, count):
        for _ in range(count):
            entry = self.journal.pop()
            if entry:
                setattr(*entry)


def install(sim, report_dir):
    """Register a fake cympy backed by *sim* and return a fresh module under test."""
    parameters = {"NetworkID": NETWORK, "ImaxA": 1e6, "Report_Location": report_dir}
    demand = SimpleNamespace(Value1=1.0)
    meter = lambda *_: SimpleNamespace(DemandA=demand, DemandB=demand, DemandC=demand)
    report = SimpleNamespace(AddRow=lambda row: None, Show=lambda: None)

    cympy = types.ModuleType("cympy")
    cympy.GetInputParameter = parameters.get
    cympy.app = SimpleNamespace(ActivateRefresh=lambda on: None)
    cympy.enums = SimpleNamespace(
        Phase=SimpleNamespace(A="A", B="B", C="C", ABC="ABC"),
        IterationOption=SimpleNamespace(Downstream=0),
        LoadValueType=SimpleNamespace(AMP_PF=1),
        DeviceType=SimpleNamespace(
            AllDevices=0,
            Fuse=FUSE,
            Recloser=5,
            Switch=SWITCH,
            Breaker=BREAKER,
            Transformer=TRANSFORMER,
        ),
    )
    cympy.sim = SimpleNamespace(
        Meter=meter,
        LoadValue=lambda *args: args,
        LoadFlow=lambda: SimpleNamespace(Run=sim.run_load_flow),
        LoadAllocation=lambda: SimpleNamespace(
            Run=lambda networks: None,
            SetValue=lambda value, name: None,
            GetValue=lambda name: "KVAMethod",
        ),
    )
    cympy.rm = SimpleNamespace(
        CustomReport=lambda *args: report,
        CellFormat=SimpleNamespace,
        **{
            name: lambda *args: args
            for name in ("SectionCell", "FloatCell", "StringCell", "NetworkCell")
        },
    )
    cympy.study = SimpleNamespace(
        ListNodes=lambda: [SimpleNamespace(ID="STUDY_POINT1")],
        ListNetworks=lambda: [NETWORK],
        NetworkIterator=sim.iterate,
        QueryInfoDevice=sim.query_device,
        QueryInfoNode=sim.query_node,
        GetDevice=lambda *args: sim.breaker,
        GetMeter=meter,
        AddMeter=sim.add_meter,
        GetValueDevice=lambda name, number, kind: next(
            s.device.closed_phase
            for s in sim.sections
            if s.device.DeviceNumber == number
        ),
        SetValueDevice=lambda *args: None,
        GetModificationsCount=lambda: len(sim.journal),
        ListModifications=lambda: [],
        Undo=sim.undo,
    )
    with patch.dict(sys.modules, {"cympy": cympy}):
        sys.modules.pop(MODULE_NAME, None)
        return importlib.import_module(MODULE_NAME)


FEEDER = {"A": [40.0, 22.0, 9.0], "B": [12.0], "C": [15.0]}
POINT = {"A": [30.0, 11.0], "B": [8.0], "C": [7.0]}


class LoadBalancingTestCase(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = folder.name
        self.sim = CymeSimulator(FEEDER, POINT)
        self.module = install(self.sim, self.folder)
        self.balancer = self.module.LoadBalancing()

    def run_balancer(self):
        with contextlib.redirect_stdout(io.StringIO()):
            self.balancer.Run()
        (name,) = os.listdir(self.folder)
        with open(os.path.join(self.folder, name)) as file:
            return file.read()


class TestClosestSum(LoadBalancingTestCase):
    def test_matches_brute_force(self):
        rng = random.Random(3)
        for _ in range(200):
            nums = [round(rng.uniform(5, 60), 2) for _ in range(rng.randint(1, 9))]
            target = round(rng.uniform(0, 150), 2)
            total, indices = self.module.closest_sum_of_subset(nums, target)
            best = min(
                abs(sum(c) - target)
                for r in range(1, len(nums) + 1)
                for c in itertools.combinations(nums, r)
            )
            self.assertAlmostEqual(abs(total - target), best, places=6)
            self.assertAlmostEqual(sum(nums[i] for i in indices), total, places=6)
            self.assertEqual(len(set(indices)), len(indices))

    def test_empty_input(self):
        self.assertEqual(self.module.closest_sum_of_subset([], 5.0), (0.0, []))

    def test_ignores_invalid_values(self):
        nums = ["x", 5.0, None, 10.0, -3.0]
        self.assertEqual(self.module.closest_sum_of_subset(nums, 15.0), (15.0, [1, 3]))


class TestPickSections(LoadBalancingTestCase):
    def test_both_heavy_phases_donate(self):
        sections = {"A": {}, "B": {"b1": 30.0}, "C": {"c1": 30.0}}
        picks, after = self.balancer.PickSections(sections, 10, 100, 100, 70)
        self.assertCountEqual(picks["A"], [("b1", 30.0), ("c1", 30.0)])
        self.assertEqual(set(after["A"]), {"b1", "c1"})

    def test_method_1_skips_a_pick_that_worsens_balance(self):
        sections = {"A": {"a1": 100.0}, "B": {}, "C": {}}
        picks, after = self.balancer.PickSections(sections, 120, 105, 105, 110)
        self.assertEqual(picks, {})
        self.assertEqual(after["A"], {"a1": 100.0})

    def test_method_1_accepts_a_useful_overshoot(self):
        sections = {"A": {"a1": 45.0}, "B": {}, "C": {}}
        picks, _ = self.balancer.PickSections(sections, 140, 80, 80, 100)
        self.assertEqual(picks, {"B": [("a1", 45.0)]})

    def test_method_2_picks_reproduce_its_final_phases(self):
        rng = random.Random(1)
        for _ in range(5000):
            sections = {
                p: {f"{p}{i}": round(rng.uniform(5, 60), 2) for i in range(6)}
                for p in "ABC"
            }
            peaks = [rng.uniform(200, 400) for _ in range(3)]
            picks, after = self.balancer.PickSections_2(sections, *peaks, 0)
            applied = {b: p for p, branches in sections.items() for b in branches}
            for phase, moves in picks.items():
                for branch, _ in moves:
                    self.assertNotEqual(applied[branch], phase)
                    applied[branch] = phase
            expected = {b: p for p, branches in after.items() for b in branches}
            self.assertEqual(applied, expected)


class TestPlanTransfers(LoadBalancingTestCase):
    def cost(self, branches, loads, plan, min_gain):
        loads = [list(point) for point in loads]
        for branch, phase in zip(branches, plan):
            for point in branch.points:
                loads[point][branch.phase] -= branch.load
                loads[point][phase] += branch.load
        moved = sum(b.phase != p for b, p in zip(branches, plan))
        neutral = sum(self.module._neutral_current(point) for point in loads)
        return neutral + min_gain * moved

    def test_finds_the_optimum_on_small_feeders(self):
        rng = random.Random(7)
        for _ in range(15):
            branches = [
                self.module.Branch(
                    round(rng.uniform(5, 50), 2),
                    rng.randrange(3),
                    rng.choice([(0,), (0, 1)]),
                )
                for _ in range(7)
            ]
            loads = [[rng.uniform(150, 300) for _ in range(3)] for _ in range(2)]
            plan = self.module.plan_transfers(branches, loads, 3.0)
            best = min(
                self.cost(branches, loads, option, 3.0)
                for option in itertools.product(range(3), repeat=len(branches))
            )
            self.assertAlmostEqual(
                self.cost(branches, loads, plan, 3.0), best, places=5
            )

    def test_result_is_repeatable_and_inputs_are_unchanged(self):
        branches = [self.module.Branch(10.0 + i, 0, (0,)) for i in range(9)]
        loads = [[200.0, 60.0, 50.0]]
        first = self.module.plan_transfers(branches, loads)
        self.assertEqual(first, self.module.plan_transfers(branches, loads))
        self.assertEqual(loads, [[200.0, 60.0, 50.0]])

    def test_skips_moves_that_gain_too_little(self):
        branches = [self.module.Branch(1.0, 0, (0,))]
        loads = [[102.0, 100.0, 100.0]]
        self.assertEqual(self.module.plan_transfers(branches, loads, 3.0), [0])
        self.assertEqual(self.module.plan_transfers(branches, loads, 0.0), [1])

    def test_no_branches(self):
        self.assertEqual(self.module.plan_transfers([], [[1.0, 2.0, 3.0]]), [])


class TestRun(LoadBalancingTestCase):
    def test_study_is_restored(self):
        before = self.sim.state()
        self.run_balancer()
        self.assertEqual(self.sim.state(), before)
        self.assertEqual(self.sim.journal, [])

    def test_study_is_restored_after_an_error(self):
        before = self.sim.state()
        self.sim.fail_on_add_meter = True
        with self.assertRaisesRegex(RuntimeError, "AddMeter failed"):
            self.run_balancer()
        self.assertEqual(self.sim.state(), before)
        self.assertEqual(self.sim.journal, [])

    def test_dad_query_lists_study_point_and_feeder_transfers(self):
        text = self.run_balancer()
        for method in text.split("Load Balancing Method #")[1:]:
            changes, query = method.split("DAD Query:")
            changed = {
                line.split("[")[1].split("]")[0]
                for line in changes.splitlines()
                if ": Change [" in line
            }
            self.assertTrue(any(s.startswith("STUDY_POINT1") for s in changed))
            for section_id in changed:
                self.assertIn(f"|System Id| = {section_id}\n", query)

    def test_method_2_summary_shows_phases_after_transfer(self):
        text = self.run_balancer().split("Load Balancing Method #")[2]
        summary = text.split("sections after load transfer:")[1]
        summary = summary.split("Modifications made")[0]
        phase_of, phase = {}, None
        for line in summary.splitlines():
            if line.endswith(" Phase:"):
                phase = line[0]
            elif line.startswith("Section: ["):
                phase_of[line.split("[")[1].split("]")[0]] = phase
        changes = [l for l in text.splitlines() if ": Change [" in l]
        self.assertTrue(changes)
        for line in changes:
            section_id = line.split("[")[1].split("]")[0]
            self.assertEqual(phase_of[section_id], line.split(" to ")[1].split()[0])

    def test_comparison_matches_each_method_and_method_3_wins(self):
        text = self.run_balancer()
        table = text.split("comparison of methods (A):")[1].splitlines()
        rows = {l.split()[0]: l.split()[1:] for l in table if l.startswith("#")}
        self.assertEqual(list(rows), ["#1", "#2", "#3"])
        for number, method in enumerate(
            text.split("Load Balancing Method #")[1:], start=1
        ):
            self.assertEqual(int(rows[f"#{number}"][0]), method.count(": Change ["))
            # The feeder meter is the first reading after balancing
            neutral = method.split("IN:")[1].split("A")[0].strip()
            self.assertEqual(rows[f"#{number}"][4], neutral)
        neutrals = [float(row[4]) for row in rows.values()]
        self.assertEqual(min(neutrals), neutrals[2])

    def test_zero_minimum_current_is_kept(self):
        with patch.object(self.module, "GetInputParameter") as get:
            get.side_effect = {"NetworkID": NETWORK, "Min_Current": 0}.get
            self.assertEqual(self.module.LoadBalancing().MINIMUM_CURRENT, 0.0)


if __name__ == "__main__":
    unittest.main()
