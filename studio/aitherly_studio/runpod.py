"""Rented RunPod machines for heavy work. `machine()` creates one, waits for SSH, yields it, and ALWAYS deletes it on
the way out (normal exit, error or Ctrl-C), logging the minutes it ran to the ledger. The API key goes only in the
Authorization header, never in a URL or a log line."""
from __future__ import annotations

import json
import subprocess
import time
from contextlib import contextmanager
from dataclasses import dataclass
from pathlib import Path
from typing import Callable, Iterator, Literal

import requests

from .config import Config
from .ledger import Ledger

API = "https://api.runpod.io/graphql"
IMAGE = "runpod/pytorch:2.4.0-py3.11-cuda12.4.1-devel-ubuntu22.04"
PODS = {"cpu": ["cpu3c-16-32"],
        "gpu": ["NVIDIA RTX A5000", "NVIDIA GeForce RTX 4090", "NVIDIA RTX A6000", "NVIDIA RTX PRO 6000 Blackwell Server Edition"]}
SSH_WAIT_S = 6 * 60


class NoCapacity(RuntimeError):
    pass


@dataclass
class Pod:
    id: str
    host: str
    port: int
    cost_per_hr: float
    ssh_key: Path = Path("~/.ssh/aitherly_runpod").expanduser()


def _gql_for(cfg: Config) -> Callable[[str], dict]:
    def gql(query: str) -> dict:
        r = requests.post(API, headers={"Authorization": f"Bearer {cfg.runpod_key}", "Content-Type": "application/json"},
                          data=json.dumps({"query": query}), timeout=60)
        return r.json()
    return gql


def _deploy(gql, kind: str, name: str, pub: str) -> str:
    env = f'env: [{{key: "PUBLIC_KEY", value: "{pub}"}}]'
    last = ""
    for cloud in ("COMMUNITY", "SECURE") if kind == "gpu" else ("SECURE",):
        for t in PODS[kind]:
            if kind == "gpu":
                q = (f'mutation {{ podFindAndDeployOnDemand(input: {{ name: "{name}", cloudType: {cloud}, gpuCount: 1, gpuTypeId: "{t}", '
                     f'imageName: "{IMAGE}", containerDiskInGb: 80, volumeInGb: 0, minVcpuCount: 8, minMemoryInGb: 30, '
                     f'supportPublicIp: true, startSsh: true, ports: "22/tcp", {env} }}) {{ id }} }}')
                key = "podFindAndDeployOnDemand"
            else:
                q = (f'mutation {{ deployCpuPod(input: {{ name: "{name}", imageName: "{IMAGE}", instanceId: "{t}", cloudType: {cloud}, '
                     f'startSsh: true, supportPublicIp: true, containerDiskInGb: 40, ports: "22/tcp", {env} }}) {{ id }} }}')
                key = "deployCpuPod"
            res = gql(q)
            pod = ((res or {}).get("data") or {}).get(key)
            if pod and pod.get("id"):
                return pod["id"]
            last = str((res or {}).get("errors"))[:200]
    raise NoCapacity(f"no {kind} machine available: {last}")


def _address(gql, pod_id: str) -> tuple[str, int, float] | None:
    res = gql(f'query {{ pod(input: {{podId: "{pod_id}"}}) {{ costPerHr runtime {{ ports {{ ip isIpPublic privatePort publicPort }} }} }} }}')
    pod = ((res or {}).get("data") or {}).get("pod") or {}
    for p in ((pod.get("runtime") or {}).get("ports") or []):
        if p.get("privatePort") == 22 and p.get("isIpPublic"):
            return p["ip"], int(p["publicPort"]), float(pod.get("costPerHr") or 0.0)
    return None


def _ssh_args(pod: Pod) -> list[str]:
    return ["-i", str(pod.ssh_key), "-o", "StrictHostKeyChecking=no", "-o", "UserKnownHostsFile=/dev/null", "-o", "LogLevel=ERROR",
            "-o", "ConnectTimeout=15"]


def _probe(pod: Pod) -> bool:
    r = subprocess.run(["ssh", *_ssh_args(pod), "-p", str(pod.port), f"root@{pod.host}", "true"], capture_output=True, timeout=60)
    return r.returncode == 0


@contextmanager
def machine(cfg: Config, ledger: Ledger, *, kind: Literal["cpu", "gpu"], stage: str, name: str, gql=None, clock=time,
            probe: Callable[[Pod], bool] = _probe) -> Iterator[Pod]:
    cfg.require("runpod_key")
    gql = gql or _gql_for(cfg)
    pub_path = Path(str(cfg.ssh_key) + ".pub")
    pub = pub_path.read_text().strip() if pub_path.exists() else ""
    pod_id = _deploy(gql, kind, name, pub)
    start = clock.time()
    cost_hr = 0.0
    try:
        pod = None
        while clock.time() - start < SSH_WAIT_S:
            addr = _address(gql, pod_id)
            if addr:
                pod = Pod(pod_id, addr[0], addr[1], addr[2], cfg.ssh_key)
                cost_hr = addr[2]
                if probe(pod):
                    break
            clock.sleep(10)
        else:
            raise TimeoutError(f"machine {pod_id} had no SSH after {SSH_WAIT_S // 60} minutes")
        yield pod
    finally:
        gql(f'mutation {{ podTerminate(input: {{podId: "{pod_id}"}}) }}')
        minutes = max(0.0, (clock.time() - start) / 60)
        ledger.record(stage, "pod_minutes", minutes * cost_hr / 60, pod=pod_id, machine=kind, minutes=round(minutes, 2))


def ssh(pod: Pod, cmd: str, *, timeout: int = 3600) -> str:
    r = subprocess.run(["ssh", *_ssh_args(pod), "-p", str(pod.port), f"root@{pod.host}", cmd], capture_output=True, text=True, timeout=timeout)
    if r.returncode != 0:
        raise RuntimeError(f"remote command failed ({r.returncode}): {r.stderr[-800:]}")
    return r.stdout


def put(pod: Pod, local: Path, remote: str) -> None:
    subprocess.run(["scp", *_ssh_args(pod), "-r", "-P", str(pod.port), str(local), f"root@{pod.host}:{remote}"], check=True, capture_output=True)


def get(pod: Pod, remote: str, local: Path) -> None:
    Path(local).parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(["scp", *_ssh_args(pod), "-P", str(pod.port), f"root@{pod.host}:{remote}", str(local)], check=True, capture_output=True)
