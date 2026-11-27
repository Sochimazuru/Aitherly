"""Rented machines are always deleted, whatever happens inside the `with` block, and their minutes are logged."""
import re

import pytest

from aitherly_studio import runpod
from aitherly_studio.ledger import Ledger
from aitherly_studio.runpod import machine
from helpers import cfg


class FakeClock:
    def __init__(self, minutes=0.0):
        self.t, self.minutes = 1000.0, minutes
        self.calls = 0

    def time(self):
        self.calls += 1
        # start and the SSH-wait check read the start time; the reading after the block = start + minutes
        return self.t if self.calls <= 2 else self.t + self.minutes * 60

    def sleep(self, s):
        pass


class FakeGQL:
    def __init__(self, supply_errors=0, ports=(("1.2.3.4", 22022),), cost=0.30):
        self.supply_errors, self.ports, self.cost = supply_errors, list(ports), cost
        self.pod_id, self.terminated, self.gpus_tried, self.cpus_tried = "pod123", [], [], []

    def __call__(self, query):
        if "podFindAndDeployOnDemand" in query or "deployCpuPod" in query:
            m = re.search(r'gpuTypeId: "([^"]+)"', query)
            (self.gpus_tried if m else self.cpus_tried).append(m.group(1) if m else re.search(r'instanceId: "([^"]+)"', query).group(1))
            if self.supply_errors:
                self.supply_errors -= 1
                return {"errors": [{"message": "There are no longer any instances available", "extensions": {"code": "SUPPLY_CONSTRAINT"}}]}
            key = "podFindAndDeployOnDemand" if m else "deployCpuPod"
            return {"data": {key: {"id": self.pod_id}}}
        if "podTerminate" in query:
            self.terminated.append(re.search(r'podId: "([^"]+)"', query).group(1))
            return {"data": {"podTerminate": None}}
        if "pod(input" in query:
            ports = [{"ip": ip, "isIpPublic": True, "privatePort": 22, "publicPort": p} for ip, p in self.ports]
            return {"data": {"pod": {"costPerHr": self.cost, "runtime": {"ports": ports}}}}
        raise AssertionError(query)


def ready(pod):  # ssh probe stand-in
    return True


def run(tmp_path, gql, kind="gpu", clock=None, ledger=None):
    return machine(cfg(STUDIO_RUNPOD_API_KEY="rp-test"), ledger or Ledger(tmp_path, 10, {}), kind=kind, stage="voice",
                   name="t", gql=gql, clock=clock or FakeClock(), probe=ready)


def test_terminates_on_error(tmp_path):
    gql = FakeGQL()
    with pytest.raises(RuntimeError):
        with run(tmp_path, gql):
            raise RuntimeError("boom")
    assert gql.terminated == ["pod123"]


def test_terminates_on_ctrl_c(tmp_path):
    gql = FakeGQL()
    with pytest.raises(KeyboardInterrupt):
        with run(tmp_path, gql):
            raise KeyboardInterrupt
    assert gql.terminated == ["pod123"]


def test_yields_ssh_address(tmp_path):
    with run(tmp_path, FakeGQL(ports=[("9.9.9.9", 4242)])) as pod:
        assert (pod.id, pod.host, pod.port, pod.cost_per_hr) == ("pod123", "9.9.9.9", 4242, 0.30)


def test_tries_next_gpu_on_supply_error(tmp_path):
    gql = FakeGQL(supply_errors=1)
    with run(tmp_path, gql):
        pass
    assert gql.gpus_tried[:2] == runpod.PODS["gpu"][:2]


def test_cpu_uses_cpu_instance(tmp_path):
    gql = FakeGQL()
    with run(tmp_path, gql, kind="cpu"):
        pass
    assert gql.cpus_tried == ["cpu3c-16-32"] and gql.gpus_tried == []


def test_records_pod_minutes(tmp_path):
    led = Ledger(tmp_path, 10, {})
    with run(tmp_path, FakeGQL(cost=0.30), clock=FakeClock(minutes=10), ledger=led):
        pass
    assert led.stage_spent("voice") == pytest.approx(0.05)


def test_no_capacity_anywhere_raises_without_leak(tmp_path):
    gql = FakeGQL(supply_errors=99)
    with pytest.raises(runpod.NoCapacity):
        with run(tmp_path, gql):
            pass
    assert gql.terminated == []


def test_requires_runpod_key(tmp_path):
    from aitherly_studio.config import ConfigError
    with pytest.raises(ConfigError, match="STUDIO_RUNPOD_API_KEY"):
        with machine(cfg(), Ledger(tmp_path, 10, {}), kind="cpu", stage="voice", name="t", probe=ready):
            pass
