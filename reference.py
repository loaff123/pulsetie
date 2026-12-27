"""Check the PulseTie solver against exhaustive geometry on small inputs.

Run python3 -B reference.py from this directory. Only the comparison step
uses Node. The reference calculation uses Python's standard library.
"""

import json
import random
import subprocess
from fractions import Fraction
from itertools import combinations, product
from pathlib import Path

DAY = 86_400_000_000
MILLION = 1_000_000
SEED = 1931


def vertices(case):
    """Intersect every pair of boundary lines u * drift + v * offset = w."""
    low, high = case["offset"]
    ppm = case["ppm"]
    tol = case["tol"]
    lines = {(MILLION, 0, -ppm), (MILLION, 0, ppm), (0, 1, low), (0, 1, high)}
    for x, y in product(case["a"], case["b"]):
        lines.add((x, 1, y - x - tol))
        lines.add((x, 1, y - x + tol))

    for (u, v, w), (s, t, r) in combinations(sorted(lines), 2):
        det = u * t - v * s
        if not det:
            continue
        drift = Fraction(w * t - v * r, det)
        offset = Fraction(u * r - w * s, det)
        if abs(drift) * MILLION <= ppm and low <= offset <= high:
            yield drift, offset


def endpoints(interval):
    return [f"{x.numerator}/{x.denominator}" for x in interval]


def reference(case):
    """Return the maximum score, all optimal patterns and their projections.

    The box and the match strips for any optimal pattern intersect in a
    compact convex polygon, possibly a segment or point. Every point of
    that polygon has exactly this pattern, since another match would beat
    the optimum. Its vertices occur among the intersections above. A linear
    projection takes its extrema there and covers everything in between.
    """
    best = -1
    projections = {}
    candidates = set()
    for drift, offset in set(vertices(case)):
        times = [x * (1 + drift) + offset for x in case["a"]]
        pairs = tuple(
            (i, j) for i, t in enumerate(times) for j, y in enumerate(case["b"])
            if abs(t - y) <= case["tol"]
        )
        candidates.update(pairs)
        if len(pairs) > best:
            best = len(pairs)
            projections.clear()
        if len(pairs) == best:
            q = case["query"] * (1 + drift) + offset
            projections.setdefault(pairs, []).append(q)

    intervals = {p: (min(q), max(q)) for p, q in projections.items()}
    union = []
    for lo, hi in sorted(intervals.values()):
        if union and lo <= union[-1][1]:
            union[-1][1] = max(union[-1][1], hi)
        else:
            union.append([lo, hi])

    common = set.intersection(*(set(p) for p in intervals))
    return {
        "score": best,
        "candidates": len(candidates),
        "patterns": [
            {"pairs": list(map(list, p)), "range": endpoints(intervals[p])}
            for p in sorted(intervals)
        ],
        "forced": list(map(list, sorted(common))),
        "ranges": list(map(endpoints, union)),
    }


def problem(a, b, offset, ppm, tol, query):
    return dict(a=a, b=b, offset=offset, ppm=ppm, tol=tol, query=query)


def examples():
    # Collapsed boxes, no matches, both extreme shifts and a periodic alias.
    yield problem([0], [0], [0, 0], 0, 0, 0)
    yield problem([3], [100], [-2, 2], 17, 1, 1)
    yield problem([DAY], [0], [-DAY, -DAY], 0, 0, DAY)
    yield problem([0], [DAY], [DAY, DAY], 0, 0, 0)
    yield problem([0, 10, 20], [0, 10, 20, 30], [-10, 10], 0, 1, 7)
    # Only one corner is feasible. The residual there equals the tolerance.
    yield problem([1000], [1016], [-4, 4], 10_000, 2, 1)
    yield problem([1000], [984], [-4, 4], 10_000, 2, 1)
    # A shared vertex of multiple exact strips, then a very narrow interval.
    yield problem([0, 333, 666], [1, 335, 669], [0, 2], 5000, 0, 1)
    yield problem([1, DAY - 1], [0, DAY], [-DAY, DAY], 1, 1, DAY - 2)
    # Distinct pairings can project onto touching or overlapping intervals.
    yield problem([1000], [990, 1010], [-20, 20], 10_000, 0, 0)
    yield problem([1000], [990, 1010], [-20, 20], 10_000, 1, 0)
    yield problem([0, 1000], [0, 997, 1003], [0, 0], 4000, 1, 321)
    yield problem([0, DAY], [0, DAY], [-DAY, DAY], 10_000, MILLION, DAY)


def random_cases():
    rng = random.Random(SEED)
    for k in range(512):
        n, m = rng.randint(1, 5), rng.randint(1, 5)
        ppm = rng.choice([0, 1, 10_000, rng.randint(2, 9999)])
        tol = rng.choice([0, 1, rng.randint(2, 30)])
        gap = 2 * tol * MILLION // (MILLION - ppm) + 1
        shift = rng.randint(-300, 300)
        radius = rng.choice([0, 1, 50, 500])
        offset = [shift - radius, shift + radius]
        origin = rng.choice([500, 10_000, DAY - 10_000])
        query = rng.choice([0, DAY, origin, rng.randrange(DAY)])
        if k % 4 == 0:
            # Periodic signals with unequal lengths and phase ambiguity.
            step = rng.randint(gap, gap + 100)
            a = [origin + i * step for i in range(n)]
            b = [origin + shift + j * step for j in range(m)]
        elif k % 4 == 1:
            # Independent timestamps across the whole day.
            a = sorted(rng.sample(range(DAY), n))
            b = sorted(rng.sample(range(DAY), m))
            offset = [-DAY, DAY]
        elif k % 4 == 2:
            # A translated sequence with noise and occasional missing pulses.
            a = [origin + 200 * i + rng.randint(0, 20) for i in range(n)]
            b = [x + shift + rng.randint(-tol, tol) for x in rng.sample(a, min(m, n))]
            b.sort()
        else:
            # Near the spacing limit, with independent short irregular gaps.
            def train(start, count):
                times = [start]
                for _ in range(count - 1):
                    times.append(times[-1] + gap + rng.randint(0, 5))
                return times

            a = train(origin, n)
            b = train(origin + shift, m)
        yield problem(a, b, offset, ppm, tol, query)


def comparable(result):
    patterns = [
        {"pairs": sorted(p["pairs"]), "range": p["range"]}
        for p in result["patterns"]
    ]
    return {
        "score": result["score"],
        "candidates": result["candidates"],
        "patterns": sorted(patterns, key=lambda p: p["pairs"]),
        "forced": sorted(result["forced"]),
        "ranges": result["ranges"],
    }


def check_witnesses(case, result):
    """Each returned clock must attain its endpoint and exactly its pairing."""
    low, high = case["offset"]
    for pattern in result["patterns"]:
        if len(pattern["witnesses"]) != 2:
            return False
        for endpoint, clock in zip(pattern["range"], pattern["witnesses"]):
            ppm = Fraction(clock["ppm"])
            offset = Fraction(clock["offset"])
            if abs(ppm) > case["ppm"] or not low <= offset <= high:
                return False
            rate = 1 + ppm / MILLION
            if case["query"] * rate + offset != Fraction(endpoint):
                return False
            matches = [
                [i, j] for i, x in enumerate(case["a"]) for j, y in enumerate(case["b"])
                if abs(x * rate + offset - y) <= case["tol"]
            ]
            if matches != sorted(pattern["pairs"]):
                return False
    return True


def main():
    fixed = list(examples())
    cases = fixed + list(random_cases())
    batch = subprocess.run(
        ["node", "batch.mjs"], cwd=Path(__file__).resolve().parent,
        input=json.dumps(cases), text=True, stdout=subprocess.PIPE, check=True,
    )
    results = json.loads(batch.stdout)
    if len(results) != len(cases):
        raise SystemExit(f"Expected {len(cases)} results, received {len(results)}")
    summary = dict(seed=SEED, fixed=len(fixed), random=len(cases) - len(fixed),
                   passed=0, witnesses=0, no_matches=0, multiple_patterns=0, disjoint_ranges=0)
    for index, (case, result) in enumerate(zip(cases, results)):
        expected = reference(case)
        try:
            valid = comparable(result) == expected and check_witnesses(case, result)
        except (KeyError, TypeError, ValueError, ZeroDivisionError):
            valid = False
        if not valid:
            print(json.dumps(dict(index=index, case=case, expected=expected, actual=result)))
            raise SystemExit(1)
        summary["passed"] += 1
        summary["witnesses"] += 2 * len(expected["patterns"])
        summary["no_matches"] += expected["score"] == 0
        summary["multiple_patterns"] += len(expected["patterns"]) > 1
        summary["disjoint_ranges"] += len(expected["ranges"]) > 1
    print(json.dumps(summary))


if __name__ == "__main__":
    main()
