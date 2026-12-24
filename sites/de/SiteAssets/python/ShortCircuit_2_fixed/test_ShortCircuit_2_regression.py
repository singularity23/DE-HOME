"""
Regression tests for ShortCircuit_2.py and ShortCircuit_2_optimized.py, run through
main() against a simulated CYME feeder.

The simulator answers queries with strings, as CYME does, derives every node's
Thevenin impedance from the devices upstream of it, and keeps an undo journal.

Feeder: SRC -breaker- N1 -transformer- N2 -overhead line- N3 -cable- N4 -(1-phase line)- FP

Run with: python -m unittest test_ShortCircuit_2_regression -v
Only one file: set SC_MODULE=ShortCircuit_2 (or ShortCircuit_2_optimized) first.
"""

import contextlib
import glob
import importlib
import io
import math
import os
import re
import sys
import tempfile
import types
import unittest
from types import SimpleNamespace
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

MODULES = [
    name
    for name in os.environ.get(
        "SC_MODULE", "ShortCircuit_2,ShortCircuit_2_optimized"
    ).split(",")
    if name
]
BASE_MVA = 100.0
XFMR, BREAKER, FUSE, REACTOR, CABLE, LINE = 1, 2, 7, 9, 10, 11


class FakeObject:
    """A CYME device or equipment whose changes go to the undo journal."""

    def __init__(self, sim, values=None, fail_on_set=False, **attributes):
        self.sim, self.values, self.fail_on_set = sim, values or {}, fail_on_set
        self.__dict__.update(attributes)

    def GetObjType(self):
        return self.kind

    def GetValue(self, name):
        return self.values.get(name)

    def SetValue(self, value, name):
        if self.fail_on_set:
            raise RuntimeError("equipment is read-only")
        self.sim.journal.append((self, name, self.values.get(name)))
        self.values[name] = value


class FakeCyme:
    def __init__(self):
        self.journal, self.topo, self.runs, self.queries = [], {}, 0, 0
        self.loads = {"INT_1": "500", "LV_1": "1500"}
        self.missing_equipment = set()
        self.source_read_only = False
        self.fail_run = False
        self.single_phase_tail = False
        self.xfmr = {"z1": 5.0, "z0": 5.0, "xr1": 8.0, "xr0": 8.0, "kva": 10000.0}
        self.comments = ""
        self.descriptions = {}
        self.equipment = {}
        self.inputs = {
            "Fault_Point": "FP", "Source_R0": 0.1, "Source_X0": 1.0,
            "Source_R1": 0.2, "Source_X1": 2.0, "Source_RX": 0.9,
            "New_Feeder": "No", "Report_Location": "", "Source_Impedance": "No",
            "Customer_Type": "Residential", "Connection_Type": "3PH Y",
            "Disturbing_Load": "NO", "Customer_Load": 1.5, "Emission_Study": "No",
            "Feeder_Limit": 0.0, "Customer_Name": "A & B Ltd",
            "Service_Address": "1 Main St", "Fault_Location": "Pole #12 & 13",
            "Equipment_ID": "E1", "Protection": "Fuse", "Protection_Type": "",
            "Device_Type": "Fuse", "Device_ID": "E1", "Settings_Text": "",
            "Engineer": "K & T", "Email": "a@b.c", "Phone": "1",
            "Email_Address": "a@b.c", "Phone_Number": "1", "Primary_Form": "Yes",
        }  # fmt: skip
        self.fault_points = ["FP"]

    # ---- network -----------------------------------------------------------
    def build(self):
        self.devices = [
            FakeObject(self, kind=kind, DeviceNumber=number, DeviceType=dtype,
                       EquipmentID=eq, EquipmentType=dtype)
            for kind, number, dtype, eq in [
                ("OverheadLine", "L2", LINE, "1P_LINE"),
                ("Cable", "C1", CABLE, "3P_G16_X"),
                ("OverheadLine", "L1", LINE, "3P_OLD"),
                ("Transformer", "T1", XFMR, "XF"),
                ("Breaker", "B1", BREAKER, "BRK"),
            ]
        ]  # fmt: skip
        x, kv = self.xfmr, 12.47
        zohm = lambda z, xr: (
            z * 10 * kv**2 / x["kva"] / math.sqrt(1 + xr**2),
            xr * z * 10 * kv**2 / x["kva"] / math.sqrt(1 + xr**2),
        )
        r1, x1 = zohm(x["z1"], x["xr1"])
        r0, x0 = zohm(x["z0"], x["xr0"])
        add = lambda a, b: tuple(p + q for p, q in zip(a, b))
        n1 = (0.1, 1.0, 0.05, 0.8)
        n2 = add(n1, (r1, x1, r0, x0))
        n3 = add(n2, (0.3, 0.6, 0.6, 1.8))
        n4 = add(n3, (0.05, 0.04, 0.1, 0.12))
        self.tail = (0.2, 0.25, 0.2, 0.25)
        if self.single_phase_tail:  # CYME reports the loop impedance beyond N4
            loop = ((2 * n4[0] + n4[2]) / 3, (2 * n4[1] + n4[3]) / 3)
            fp = add(loop * 2, self.tail)
        else:
            fp = add(n4, self.tail)
        self.impedance = {"SRC": n1, "N1": n1, "N2": n2, "N3": n3, "N4": n4}
        self.impedance.update({p: fp for p in self.fault_points})
        self.distance = {"SRC": 0, "N1": 0, "N2": 0, "N3": 1000, "N4": 1200}
        self.distance.update({p: 1500 for p in self.fault_points})

    def path(self, start):
        nodes = [start, "N4", "N3", "N2", "N1", "SRC"]
        phases = ["A" if self.single_phase_tail else "ABC"] + ["ABC"] * 5
        return [
            (nodes[i], nodes[i + 1], phases[i], phases[i + 1], [self.devices[i]])
            for i in range(5)
        ]

    # ---- queries -----------------------------------------------------------
    def QueryInfoNode(self, keyword, node):
        self.queries += 1
        key = keyword.strip("$")
        names = ["R1", "X1", "R0", "X0"]
        if key[:2] in names and key[2:] in ("ohm", "pu"):
            value = self.impedance[node][names.index(key[:2])]
            return repr(value if key[2:] == "ohm" else value * BASE_MVA / 12.47**2)
        fixed = {
            "LLLamp": "2040", "LGamp": "1530", "LLamp": "1770", "LLGamp": "1910",
            "LLGT": "1400", "LLLampZ": "800", "LGampZ": "170", "LLampZ": "700",
            "LLGampZ": "750", "LLGTZ": "160", "PrefaultVoltage": "12.47",
            "Latitude": "49.1", "Longitude": "-123.1", "NetworkId": "NET_1",
            "UpstreamSourceNodeID": "SRC", "KVLLBase": "12.47", "PhaseCount": "3",
            "SourceFaultLevel": "High",
        }  # fmt: skip
        if key == "Distance":
            return str(self.distance[node])
        if key == "IsSourceNode":
            return "Yes" if node == "SRC" else "No"
        if key.startswith("Source") and "ohms" in key:
            return "0.5"
        return fixed[key]

    def QueryInfoDevice(self, keyword, number, dtype):
        self.queries += 1
        key = keyword.strip("$")
        if key == "SpotKVAT":
            return self.loads[number]
        if key == "PhaseCount":
            return "1" if number == "L2" and self.single_phase_tail else "3"
        x = self.xfmr
        fixed = {
            "IsMainLine": "Yes", "CableNbParallel": "1", "EqCode": "XF", "EqId": "XF",
            "XfoKVANomTot": repr(x["kva"]), "XfoZ1": repr(x["z1"]),
            "XfoZ0": repr(x["z0"]), "XfoX1R1Ratio": repr(x["xr1"]),
            "XfoX0R0Ratio": repr(x["xr0"]), "XfoKVLL1": "24.94", "XfoKVLL2": "12.47",
            "XfoType": "Three-phase", "XfoVBaseFrom": "24.94", "XfoVBaseTo": "12.47",
            "TccDesc": "Relay A\nCurve U3",
        }  # fmt: skip
        return fixed.get(key, "")

    def eq_value(self, keyword, _eq_id, _eq_type):
        self.queries += 1
        if keyword == "Comments":
            return self.comments
        return {"NominalKVLL": "12.47", "DesiredKVLL": "12.6",
                "NominalRating": "400"}.get(keyword, "0.1")  # fmt: skip

    def get_equipment(self, eq_id, eq_type):
        if eq_id in self.missing_equipment:
            return None
        if eq_id not in self.equipment:
            read_only = self.source_read_only and eq_id == "NET_1"
            self.equipment[eq_id] = FakeObject(self, fail_on_set=read_only)
        return self.equipment[eq_id]

    def undo(self, count):
        for _ in range(count):
            obj, name, old = self.journal.pop()
            obj.values[name] = old

    # ---- module ------------------------------------------------------------
    def module(self):
        sim = self

        class Iterator:
            def __init__(self, start, *_):
                self.rows, self.row = iter(sim.path(start)), None

            def Next(self):
                self.row = next(self.rows, None)
                return self.row is not None

            def GetFromNode(self):
                return SimpleNamespace(ID=self.row[0])

            def GetNode(self):
                return SimpleNamespace(ID=self.row[1])

            def GetFromPhase(self):
                return self.row[2]

            def GetPhase(self):
                return self.row[3]

            def GetDevices(self):
                return self.row[4]

        class ShortCircuit:
            def GetValue(self, path):
                return {"AnalysisNetworks.SelectedNetworks": "1",
                        "ParametersConfigurations.Count": "1"}.get(path, "cfg")  # fmt: skip

            def SetValue(self, value, path):
                pass

            def Run(self):
                sim.runs += 1
                if sim.fail_run:
                    raise RuntimeError("simulation failed")

        def set_topo(value, name, _source):
            sim.topo[name] = value

        cympy = types.ModuleType("cympy")
        cympy.enums = SimpleNamespace(
            IterationOption=SimpleNamespace(Upstream=1),
            IterationRestriction=SimpleNamespace(StopOnOpen=2),
            NodeType=SimpleNamespace(Loop=3),
            EquipmentType=SimpleNamespace(
                Substation=100, OverheadLine=LINE, Cable=CABLE, SeriesReactor=13,
                Transformer=XFMR),
            DeviceType=SimpleNamespace(Source=200, SeriesReactor=REACTOR, SpotLoad=14),
            InstrumentType=SimpleNamespace(AllInstruments=0),
        )  # fmt: skip
        source = FakeObject(self)
        cympy.study = SimpleNamespace(
            ListNodes=lambda kind=None: (
                [] if kind else [SimpleNamespace(ID=n) for n in sim.impedance]
            ),
            ListNetworks=lambda: ["NET_1"],
            QueryInfoNode=self.QueryInfoNode,
            QueryInfoDevice=self.QueryInfoDevice,
            GetDevice=lambda *_: source,
            GetModificationsCount=lambda: len(self.journal),
            Undo=self.undo,
            ListDevices=lambda kind, _net: (
                [SimpleNamespace(DeviceNumber=n) for n in self.loads]
                if kind == 14
                else []
            ),
            ListInstruments=lambda *_: [],
            SetValueTopo=set_topo,
            NetworkIterator=Iterator,
        )
        cympy.app = SimpleNamespace(
            GetKeyword=lambda _: SimpleNamespace(Unit="m"),
            ActivateRefresh=lambda _: None,
        )
        cympy.env = SimpleNamespace(BasePower_AC_MVA=BASE_MVA)
        cympy.eq = SimpleNamespace(
            GetEquipment=self.get_equipment, GetValue=self.eq_value
        )
        cympy.sim = SimpleNamespace(ShortCircuit=ShortCircuit)
        cympy.GetInputParameter = self.inputs.get
        return cympy


class RegressionCases:
    module_name = ""

    def setUp(self):
        self.sim = FakeCyme()
        self.dir = tempfile.TemporaryDirectory()
        self.addCleanup(self.dir.cleanup)
        self.sim.inputs["Report_Location"] = self.dir.name
        self.urls, self.console, self.error = [], "", None

    def run_main(self):
        self.sim.build()
        with patch.dict(sys.modules, {"cympy": self.sim.module()}):
            sys.modules.pop(self.module_name, None)
            module = importlib.import_module(self.module_name)
            sys.modules.pop(self.module_name, None)
        out = io.StringIO()
        with (
            patch.object(
                module.ChromeBrowser, "open_url", lambda url: self.urls.append(url)
            ),
            patch("time.sleep"),
            contextlib.redirect_stdout(out),
        ):
            try:
                module.main()
            except Exception as error:  # what the script itself prints and ends on
                self.error = error
        self.console = out.getvalue()
        self.reports = []
        for name in sorted(glob.glob(os.path.join(self.dir.name, "*.txt"))):
            with open(name, "rb") as file:
                self.reports.append(file.read().decode("utf-8"))
        return module

    def report(self):
        self.assertIsNone(self.error, f"main() stopped with: {self.error}")
        self.assertTrue(self.reports, f"no report written: {self.console[-300:]}")
        return self.reports[0]

    def row(self, label):
        for line in self.report().splitlines():
            if line.strip().startswith(label):
                return [float(v) for v in line.split()[-10:]]
        self.fail(f"no table row for {label}")

    # ---- transformers ------------------------------------------------------
    def test_transformer_impedance_matches_network(self):
        self.run_main()
        row = self.row("Transformer")
        upstream, downstream = self.sim.impedance["N1"], self.sim.impedance["N2"]
        for value, down, up in zip(row[2:6], downstream, upstream):
            self.assertAlmostEqual(value, down - up, places=3)

    def test_transformer_with_zero_z0_is_reported(self):
        self.sim.xfmr["z0"] = 0.0
        self.run_main()
        self.assertEqual(self.row("Transformer")[4:6], [0.0, 0.0])

    # ---- single-phase ------------------------------------------------------
    def test_single_phase_section_reports_its_own_impedance(self):
        self.sim.single_phase_tail = True
        self.run_main()
        for value, expected in zip(self.row("OverheadLine: 1P")[2:6], self.sim.tail):
            self.assertAlmostEqual(value, expected, places=3)

    # ---- form --------------------------------------------------------------
    def form(self):
        self.report()
        url = next(u for u in self.urls if "orm.html" in u)
        return parse_qs(urlsplit(url).query)

    def test_form_puts_each_fault_current_in_its_own_box(self):
        self.run_main()
        form = self.form()
        self.assertEqual(form["LLL"], ["2000"])
        self.assertEqual(form["LL"], ["1800"])

    def test_form_keeps_special_characters(self):
        self.run_main()
        form = self.form()
        self.assertEqual(form["fault_location"], ["Pole #12 & 13"])
        self.assertEqual(form["engineer"], ["K & T"])

    def test_blank_form_fields_stay_blank(self):
        self.sim.inputs.update(Customer_Name=None, Service_Address=None)
        self.run_main()
        self.assertNotIn("customer_name", self.form())
        self.assertNotIn("Error", self.console)

    # ---- emission study ----------------------------------------------------
    def test_report_written_without_any_load(self):
        self.sim.loads = {}
        self.sim.inputs["Customer_Load"] = 0.0
        self.run_main()
        self.assertIn("FAULT STUDY REPORT", self.report())

    def test_report_written_when_customer_load_is_blank(self):
        self.sim.inputs["Customer_Load"] = None
        self.run_main()
        self.assertIn("FAULT STUDY REPORT", self.report())

    def test_failed_emission_study_keeps_fault_report(self):
        self.sim.inputs.update(Customer_Load=None, Emission_Study="Yes")
        self.run_main()
        self.assertIn("FAULT STUDY REPORT", self.report())
        self.assertIn("Emission study failed", self.console)

    def test_blank_feeder_limit_uses_voltage_default(self):
        self.sim.inputs["Emission_Study"] = "Yes"
        self.run_main()
        self.report()
        url = next(u for u in self.urls if "pqtools" in u)
        self.assertEqual(parse_qs(urlsplit(url).query)["St"], ["6.48"])

    def test_emission_opens_only_the_result_page(self):
        self.sim.inputs.update(Emission_Study="Yes", Primary_Form="No")
        self.run_main()
        self.report()
        self.assertEqual(len(self.urls), 1)

    # ---- network changes ---------------------------------------------------
    def test_source_falls_back_when_equipment_is_read_only(self):
        self.sim.inputs["Source_Impedance"] = "Yes"
        self.sim.source_read_only = True
        self.run_main()
        self.assertEqual(self.sim.topo.get("SecondLevelX1"), 2.0)

    def new_feeder_changes(self):
        self.sim.inputs["New_Feeder"] = "Yes"
        changes = {}
        undo = self.sim.undo

        def record(count):
            for obj, name, _ in self.sim.journal:
                changes[obj.DeviceNumber] = obj.values[name]
            undo(count)

        self.sim.undo = record
        self.run_main()
        return changes

    def test_new_feeder_keeps_large_cable_and_sets_main_line(self):
        changes = self.new_feeder_changes()
        self.assertNotIn("C1", changes)
        self.assertEqual(changes.get("L1"), "3P_336.4_ASC")

    def test_network_is_restored_after_failure(self):
        self.sim.inputs["Source_Impedance"] = "Yes"
        self.sim.fail_run = True
        self.run_main()
        self.assertIsNotNone(self.error)
        self.assertEqual(self.sim.journal, [])

    # ---- reports -----------------------------------------------------------
    def test_missing_source_equipment_does_not_cut_report(self):
        self.sim.missing_equipment.add("SRC")
        self.run_main()
        self.assertIn("Source equivalent from database", self.report())
        self.assertNotIn("Error:", self.console)

    def test_two_fault_points_get_two_reports(self):
        self.sim.fault_points = ["FP1", "FP2"]
        self.run_main()
        self.report()
        self.assertEqual(len(self.reports), 2)

    def test_comments_outside_windows_codepage(self):
        self.sim.comments = "Limit \u2264 40 \u03a9"
        real_open = open

        def windows_open(name, mode="r", *args, **kwargs):
            if "b" not in mode:
                kwargs.setdefault("encoding", "cp1252")
            return real_open(name, mode, *args, **kwargs)

        with patch("builtins.open", windows_open):
            self.run_main()
        self.assertIn("\u2264 40 \u03a9", self.report())

    def test_labels_and_line_breaks(self):
        self.run_main()
        report = self.report()
        self.assertNotIn("Negative Sequence Z0", report)
        self.assertRegex(report, r"Relay A\n +Curve U3")

    def test_blank_fault_point_is_rejected(self):
        self.sim.inputs["Fault_Point"] = ""
        self.run_main()
        self.assertIsInstance(self.error, ValueError)
        self.assertEqual(self.sim.runs, 0)

    def test_no_loaded_network_is_reported(self):
        original = FakeCyme.module

        def empty(sim):
            cympy = original(sim)
            cympy.study.ListNetworks = lambda: []
            return cympy

        with patch.object(FakeCyme, "module", empty):
            self.run_main()
        self.assertRegex(str(self.error), "No study is loaded")


for _name in MODULES:
    _class = type(
        "Test_" + re.sub(r"\W", "_", _name),
        (RegressionCases, unittest.TestCase),
        {"module_name": _name},
    )
    globals()[_class.__name__] = _class
del _class

if __name__ == "__main__":
    unittest.main()
