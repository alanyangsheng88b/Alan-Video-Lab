"""Linux subprocess guard; replaces itself and inherits no shared API secret."""
import os
import resource
import sys

os.umask(0o077)
seconds = int(os.environ["ALAN_CHILD_SECONDS"])
resource.setrlimit(resource.RLIMIT_CPU, (seconds * 4, seconds * 4 + 5))
resource.setrlimit(resource.RLIMIT_FSIZE, (64 * 1024**2,) * 2)
resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
os.execv(sys.argv[1], sys.argv[1:])
