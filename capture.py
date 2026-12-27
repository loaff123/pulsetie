"""Measure one Linux pipe. Keep only elapsed microseconds and event ordinals."""
import json
import random
import subprocess
import sys
import time


def child():
    start = time.monotonic_ns()
    print('ready', flush=True)
    for token in sys.stdin:
        b = (time.monotonic_ns()-start)//1000
        print(int(token), b, flush=True)


def capture():
    rng = random.Random(37019)
    proc = subprocess.Popen([sys.executable, '-B', __file__, 'child'],
                            stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
    assert proc.stdout.readline().strip() == 'ready'
    time.sleep(0.035)
    now = lambda: time.clock_gettime_ns(time.CLOCK_MONOTONIC_RAW)
    zero = now()
    raw = []
    for i in range(100):
        time.sleep(rng.uniform(.012, .055))
        a = (now()-zero)//1000
        print(i, file=proc.stdin, flush=True)
        label, b = map(int, proc.stdout.readline().split())
        assert i == label
        raw.append([a,b])
    proc.stdin.close()
    assert proc.wait(timeout=5) == 0
    # Deliberately hide different observations on each side after capture.
    left = [i for i in range(100) if i % 13 != 1 and i != 50]
    right = [i for i in range(100) if i % 11 != 2 and i != 50]
    data = dict(a=[raw[i][0] for i in left], b=[raw[i][1] for i in right],
                ppm=500, tol=250, offset=[-100000,100000], query=raw[50][0])
    print(json.dumps(dict(input=data, elapsed=raw, left=left, right=right, holdout=50)))


if __name__ == '__main__':
    if sys.argv[1:] == ['child']:
        child()
    else:
        capture()
