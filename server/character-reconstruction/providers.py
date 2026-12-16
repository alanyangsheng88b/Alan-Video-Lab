"""Closed, local provider registry. Nothing in an HTTP request is an executable."""
from dataclasses import dataclass
from typing import Literal


@dataclass(frozen=True)
class Plan:
    provider: str
    neural_quality: Literal["standard", "high"]
    project_texture: bool = False


# 'high' here is a CPU sampling argument of the *existing* projector experiment.
# It is not V4 high-fidelity animation, and cannot be requested directly.
CPU = Plan("triposr-cpu", "standard")
PROJECTED = Plan("triposr-cpu", "high", project_texture=True)


def _signature(paths):
    """Detect removed/replaced mounts between startup, enqueue and dispatch.

    This is not a digest substitute: the worker checks the pinned SHA at startup
    and the trusted CPU child verifies its actual weights and tree on every run.
    """
    try:
        return tuple((s.st_dev, s.st_ino, s.st_size, s.st_mtime_ns, s.st_ctime_ns)
                     for s in (path.stat() for path in paths))
    except OSError:
        return None


class Registry:
    def __init__(self, cfg):
        self.cpu = (cfg.python, cfg.provider, cfg.weights)
        self.projector = cfg.provider.with_name("fidelity_bake.py")
        self.reset()

    def reset(self):
        self._verified = None
        self._projection = None

    def signature(self):
        return _signature(self.cpu)

    def confirm(self, before_probe):
        if before_probe and before_probe == self.signature():
            self._verified = before_probe

    def enable_projection(self):
        self._projection = _signature([self.projector])

    @property
    def available(self):
        return self._verified is not None and self.signature() == self._verified

    def resolve(self, quality):
        if not self.available:
            return None
        if quality == "standard":
            return CPU
        if quality == "source-preview" and self._projection is not None and (
            self._projection == _signature([self.projector])
        ):
            return PROJECTED
        return None

    def snapshot(self, queue):
        cpu = self.available
        return {"version": 4, "queue": queue, "profiles": {
            "cpu": {"provider": CPU.provider, "available": cpu,
                    "reason": None if cpu else "provider_unavailable",
                    "openiCredits": 0, "remote": False},
            # Account credit and a GPU model name are not a dispatch capability.
            # No remote adapter, no cloud credential and no GPU fallback here.
            "high": {"provider": None, "available": False,
                     "reason": "gpu_authorization_cost_cap_and_hard_stop_unverified"},
            "ultra": {"provider": None, "available": False,
                      "reason": "no_verified_rigged_gaussian_pipeline"},
        }}
