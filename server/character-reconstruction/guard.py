"""Linux subprocess guard; replaces itself and inherits no shared API secret."""
import ctypes
import os
import resource
import signal
import sys

# A killed supervisor must not leave a child running on abandoned source
# files. Linux clears this on fork: this binds the trusted provider itself
# (which uses threads), not arbitrary providers spawning grandchildren.
parent = int(os.environ.pop("ALAN_WORKER_PID"))
prctl = ctypes.CDLL(None, use_errno=True).prctl
if prctl(1, signal.SIGKILL, 0, 0, 0) != 0 or os.getppid() != parent:
    raise SystemExit(125)
os.umask(0o077)
seconds = int(os.environ["ALAN_CHILD_SECONDS"])
resource.setrlimit(resource.RLIMIT_CPU, (seconds * 4, seconds * 4 + 5))
resource.setrlimit(resource.RLIMIT_FSIZE, (64 * 1024**2,) * 2)
resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
os.execv(sys.argv[1], sys.argv[1:])
